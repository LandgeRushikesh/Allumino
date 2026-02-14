import 'leaflet/dist/leaflet.css';

import { collection, getDocs } from 'firebase/firestore';
import { Filter, MapPin, Search, Users, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet';
import { AlumniLocation, staticAlumniData } from './alumniLocatorData';

import { db } from '@/config/firebase';
import L from 'leaflet';

// Fix for default marker icons in react-leaflet
// _getIconUrl is a private property that needs to be deleted for icon fix
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface CityGroup {
  city: string;
  state?: string;
  latitude: number;
  longitude: number;
  count: number;
  alumni: AlumniLocation[];
}

// Component to handle map zoom events
function MapZoomHandler({ onZoomChange }: { onZoomChange: (zoom: number) => void }) {
  const map = useMapEvents({
    zoomend: () => {
      onZoomChange(map.getZoom());
    },
  });
  return null;
}

const AlumniLocatorContent = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [alumniLocations, setAlumniLocations] = useState<AlumniLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [mapZoom, setMapZoom] = useState(6);
  const [selectedCity, setSelectedCity] = useState<CityGroup | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>([20.5937, 78.9629]); // India center
  const [selectedDepartment, setSelectedDepartment] = useState<string>('All');

  useEffect(() => {
    fetchAlumniLocations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAlumniLocations = async () => {
    try {
      setLoading(true);
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const locations: AlumniLocation[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        const longitude = data.longitude ? parseFloat(data.longitude) : null;
        const latitude = data.latitude ? parseFloat(data.latitude) : null;

        // Only include alumni with valid coordinates
        if (longitude && latitude && !isNaN(longitude) && !isNaN(latitude)) {
          const address = data.currentAddress || data.address || '';
          const city = extractCityFromAddress(address);
          const state = data.state || extractStateFromAddress(address);

          locations.push({
            prnOrStudentId: data.prnOrStudentId || doc.id,
            fullName: data.fullName || '',
            department: data.department || '',
            address: address,
            currentAddress: data.currentAddress || '',
            longitude: longitude,
            latitude: latitude,
            graduationYear: data.graduationYear || '',
            city: city,
            state: state,
            companyName: data.companyName || data.currentCompany || '',
            jobTitle: data.jobTitle || data.currentPosition || '',
            email: data.email || '',
            phoneNumber: data.phoneNumber || '',
          });
        }
      });

      // Combine Firestore data with static data (prioritize Firestore, avoid duplicates)
      const firestorePrnIds = new Set(locations.map(l => l.prnOrStudentId));
      const additionalStaticData = staticAlumniData.filter(
        staticAlum => !firestorePrnIds.has(staticAlum.prnOrStudentId)
      );

      // Use Firestore data if available, otherwise use static data
      const allLocations = locations.length > 0 ? [...locations, ...additionalStaticData] : staticAlumniData;
      setAlumniLocations(allLocations);

      // Update map center based on data if available
      if (allLocations.length > 0) {
        const avgLat = allLocations.reduce((sum, loc) => sum + loc.latitude, 0) / allLocations.length;
        const avgLng = allLocations.reduce((sum, loc) => sum + loc.longitude, 0) / allLocations.length;
        setMapCenter([avgLat, avgLng]);
      }
    } catch (error) {
      console.error('Error fetching alumni locations:', error);
      // Fallback to static data if Firestore fails
      setAlumniLocations(staticAlumniData);
      // Center map on India for static data
      setMapCenter([20.5937, 78.9629]);
    } finally {
      setLoading(false);
    }
  };

  // Extract city from address string
  const extractCityFromAddress = (address: string): string => {
    if (!address) return 'Unknown';
    
    // Common Indian cities to match
    const cities = [
      'Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune',
      'Ahmedabad', 'Jaipur', 'Surat', 'Lucknow', 'Kanpur', 'Nagpur', 'Indore',
      'Thane', 'Bhopal', 'Visakhapatnam', 'Patna', 'Vadodara', 'Ghaziabad',
      'Ludhiana', 'Agra', 'Nashik', 'Faridabad', 'Meerut', 'Rajkot', 'Varanasi',
      'Srinagar', 'Amritsar', 'Chandigarh', 'Jodhpur', 'Raipur', 'Allahabad',
      'Coimbatore', 'Jabalpur', 'Gwalior', 'Vijayawada', 'Madurai', 'Guwahati',
      'Hubli', 'Mangalore', 'Mysore', 'Kochi', 'Thiruvananthapuram', 'Bhubaneswar',
      'Dehradun', 'Shimla', 'Gangtok', 'Imphal', 'Aizawl', 'Kohima', 'Agartala',
      'Panaji', 'Port Blair', 'Daman', 'Diu', 'Silvassa', 'Kavaratti', 'Puducherry',
      'Karaikal', 'Mahe', 'Yanam', 'Lakshadweep', 'Andaman', 'Nicobar'
    ];

    const addressLower = address.toLowerCase();
    for (const city of cities) {
      if (addressLower.includes(city.toLowerCase())) {
        return city;
      }
    }

    // Try to extract from comma-separated address format
    const parts = address.split(',');
    if (parts.length >= 2) {
      return parts[parts.length - 2].trim() || 'Unknown';
    }

    return 'Unknown';
  };

  // Extract state from address string
  const extractStateFromAddress = (address: string): string => {
    if (!address) return '';
    
    const states = [
      'Maharashtra', 'Delhi', 'Karnataka', 'Telangana', 'Tamil Nadu', 'West Bengal',
      'Gujarat', 'Rajasthan', 'Uttar Pradesh', 'Madhya Pradesh', 'Andhra Pradesh',
      'Bihar', 'Punjab', 'Haryana', 'Jharkhand', 'Odisha', 'Assam', 'Chhattisgarh',
      'Himachal Pradesh', 'Uttarakhand', 'Kerala', 'Goa', 'Manipur', 'Meghalaya',
      'Mizoram', 'Nagaland', 'Sikkim', 'Tripura', 'Arunachal Pradesh', 'Jammu and Kashmir',
      'Ladakh', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli',
      'Daman and Diu', 'Lakshadweep', 'Puducherry'
    ];

    const addressLower = address.toLowerCase();
    for (const state of states) {
      if (addressLower.includes(state.toLowerCase())) {
        return state;
      }
    }

    return '';
  };

  // Get unique departments
  const uniqueDepartments = useMemo(() => {
    const departments = new Set<string>();
    alumniLocations.forEach((alumni) => {
      if (alumni.department) {
        departments.add(alumni.department);
      }
    });
    return Array.from(departments).sort();
  }, [alumniLocations]);

  // Filter locations based on department and search
  const filteredLocationsByDepartment = useMemo(() => {
    let filtered = alumniLocations;

    // Filter by department
    if (selectedDepartment !== 'All') {
      filtered = filtered.filter((alumni) => alumni.department === selectedDepartment);
    }

    // Filter by search term
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
    (alumni) =>
          alumni.fullName.toLowerCase().includes(term) ||
          alumni.prnOrStudentId.toLowerCase().includes(term) ||
          alumni.department.toLowerCase().includes(term) ||
          alumni.address.toLowerCase().includes(term) ||
          alumni.city?.toLowerCase().includes(term) ||
          alumni.state?.toLowerCase().includes(term) ||
          alumni.companyName?.toLowerCase().includes(term) ||
          alumni.jobTitle?.toLowerCase().includes(term) ||
          alumni.email?.toLowerCase().includes(term)
      );
    }

    return filtered;
  }, [alumniLocations, selectedDepartment, searchTerm]);

  // Update city groups based on filtered locations
  const filteredCityGroupsByDepartment = useMemo(() => {
    const groups = new Map<string, CityGroup>();

    filteredLocationsByDepartment.forEach((alumni) => {
      const cityKey = `${alumni.city || 'Unknown'}_${alumni.state || ''}`;
      
      if (groups.has(cityKey)) {
        const group = groups.get(cityKey)!;
        group.count++;
        group.alumni.push(alumni);
        // Update average coordinates
        group.latitude = (group.latitude * (group.count - 1) + alumni.latitude) / group.count;
        group.longitude = (group.longitude * (group.count - 1) + alumni.longitude) / group.count;
      } else {
        groups.set(cityKey, {
          city: alumni.city || 'Unknown',
          state: alumni.state,
          latitude: alumni.latitude,
          longitude: alumni.longitude,
          count: 1,
          alumni: [alumni],
        });
      }
    });

    return Array.from(groups.values());
  }, [filteredLocationsByDepartment]);

  // Custom marker icon with count
  const createMarkerIcon = (count: number) => {
    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div class="relative">
          <div class="bg-orange-600 text-white rounded-full w-12 h-12 flex items-center justify-center font-bold text-sm shadow-lg border-2 border-white">
            ${count}
          </div>
          <div class="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-orange-600"></div>
        </div>
      `,
      iconSize: [48, 48],
      iconAnchor: [24, 48],
      popupAnchor: [0, -48],
    });
  };

  const handleMarkerClick = (cityGroup: CityGroup) => {
    setSelectedCity(cityGroup);
    setMapCenter([cityGroup.latitude, cityGroup.longitude]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading alumni locations...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <MapPin className="w-6 h-6 text-orange-600" />
              Alumni Locator
            </h2>
            <p className="text-sm text-gray-600 mt-1">View and track alumni locations across the globe</p>
          </div>
        </div>
      </div>

      {/* Search and Filter */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
              placeholder="Search by name, PRN, company, city..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all"
          />
        </div>

          {/* Department Filter */}
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400 z-10" />
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="w-full pl-10 pr-10 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none bg-white cursor-pointer"
            >
              <option value="All">All Departments</option>
              {uniqueDepartments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            {selectedDepartment !== 'All' && (
              <button
                onClick={() => setSelectedDepartment('All')}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                title="Clear filter"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Active Filters Display */}
        {(selectedDepartment !== 'All' || searchTerm) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-600">Active filters:</span>
            {selectedDepartment !== 'All' && (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-sm font-medium">
                {selectedDepartment}
                <button
                  onClick={() => setSelectedDepartment('All')}
                  className="hover:text-orange-900 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {searchTerm && (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                Search: {searchTerm}
                <button
                  onClick={() => setSearchTerm('')}
                  className="hover:text-blue-900 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <button
              onClick={() => {
                setSelectedDepartment('All');
                setSearchTerm('');
              }}
              className="text-sm text-gray-600 hover:text-orange-600 underline transition-colors"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">
                {selectedDepartment !== 'All' ? 'Filtered Alumni' : 'Total Alumni'}
              </p>
              <p className="text-3xl font-bold text-gray-900">{filteredLocationsByDepartment.length}</p>
              {selectedDepartment !== 'All' && (
                <p className="text-xs text-gray-500 mt-1">
                  of {alumniLocations.length} total
                </p>
              )}
            </div>
            <div className="w-14 h-14 bg-orange-50 rounded-lg flex items-center justify-center">
              <Users className="w-7 h-7 text-orange-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Departments</p>
              <p className="text-3xl font-bold text-gray-900">{uniqueDepartments.length}</p>
              {selectedDepartment !== 'All' && (
                <p className="text-xs text-gray-500 mt-1">1 selected</p>
              )}
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <Filter className="w-7 h-7 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 mb-1">Unique Cities</p>
              <p className="text-3xl font-bold text-gray-900">
                {new Set(filteredCityGroupsByDepartment.map((g) => g.city)).size}
              </p>
              {selectedDepartment !== 'All' && (
                <p className="text-xs text-gray-500 mt-1">in filtered results</p>
              )}
            </div>
            <div className="w-14 h-14 bg-green-50 rounded-lg flex items-center justify-center">
              <MapPin className="w-7 h-7 text-green-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Map and Details Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Map Section */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Alumni Distribution Map</h3>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <ZoomIn className="w-4 h-4" />
                <span>Zoom: {mapZoom.toFixed(1)}x</span>
                <ZoomOut className="w-4 h-4" />
              </div>
            </div>
          </div>
          <div className="h-[600px] relative">
            <MapContainer
              center={mapCenter}
              zoom={mapZoom}
              style={{ height: '100%', width: '100%', zIndex: 1 }}
              scrollWheelZoom={true}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapZoomHandler onZoomChange={setMapZoom} />
              
              {/* Render markers based on zoom level */}
              {mapZoom >= 8 ? (
                // Show individual markers when zoomed in
                filteredLocationsByDepartment.map((alumni) => (
                  <Marker
                    key={alumni.prnOrStudentId}
                    position={[alumni.latitude, alumni.longitude]}
                    icon={createMarkerIcon(1)}
                  >
                    <Popup>
                      <div className="p-2 min-w-[200px]">
                        <p className="font-semibold text-sm mb-1">{alumni.fullName}</p>
                        <p className="text-xs text-gray-600 mb-1">{alumni.department}</p>
                        {alumni.companyName && (
                          <p className="text-xs text-orange-600 font-medium mb-1">{alumni.companyName}</p>
                        )}
                        {alumni.jobTitle && (
                          <p className="text-xs text-gray-500 mb-1">{alumni.jobTitle}</p>
                        )}
                        <p className="text-xs text-gray-500">{alumni.city || 'Unknown'}, {alumni.state || ''}</p>
                      </div>
                    </Popup>
                  </Marker>
                ))
              ) : (
                // Show city group markers when zoomed out
                filteredCityGroupsByDepartment.map((group, index) => (
                  <Marker
                    key={`${group.city}_${index}`}
                    position={[group.latitude, group.longitude]}
                    icon={createMarkerIcon(group.count)}
                    eventHandlers={{
                      click: () => handleMarkerClick(group),
                    }}
                  >
                    <Popup>
                      <div className="p-2">
                        <p className="font-semibold text-sm">{group.city}</p>
                        {group.state && <p className="text-xs text-gray-600">{group.state}</p>}
                        <p className="text-xs text-orange-600 font-semibold">
                          {group.count} {group.count === 1 ? 'Alumni' : 'Alumni'}
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                ))
              )}
            </MapContainer>
          </div>
        </div>

        {/* Details Panel */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-200 bg-gray-50">
            <h3 className="text-lg font-semibold text-gray-900">
              {selectedCity ? `${selectedCity.city} Details` : 'City Details'}
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              {selectedCity
                ? `Click on map markers to view city details`
                : mapZoom >= 8
                ? 'Zoom out to see city groupings'
                : 'Click on map markers to view city details'}
            </p>
          </div>
          <div className="p-4 max-h-[600px] overflow-y-auto">
            {selectedCity ? (
              <div className="space-y-4">
                <div className="p-4 bg-orange-50 rounded-lg border border-orange-200">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-gray-900">{selectedCity.city}</h4>
                    <span className="px-3 py-1 bg-orange-600 text-white rounded-full text-sm font-bold">
                      {selectedCity.count}
                    </span>
                  </div>
                  {selectedCity.state && (
                    <p className="text-sm text-gray-600">{selectedCity.state}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-2">
                    Coordinates: {selectedCity.latitude.toFixed(4)}, {selectedCity.longitude.toFixed(4)}
                  </p>
                </div>

                <div>
                  <h5 className="text-sm font-semibold text-gray-700 mb-3">Alumni in {selectedCity.city}</h5>
                  <div className="space-y-2">
                    {selectedCity.alumni.slice(0, 10).map((alumni) => (
                      <div
                        key={alumni.prnOrStudentId}
                        className="p-3 bg-gray-50 rounded-lg border border-gray-200 hover:bg-gray-100 transition-colors"
                      >
                        <p className="text-sm font-medium text-gray-900">{alumni.fullName}</p>
                        <p className="text-xs text-gray-600">{alumni.department}</p>
                        {alumni.companyName && (
                          <p className="text-xs text-orange-600 font-medium mt-1">{alumni.companyName}</p>
                        )}
                        {alumni.jobTitle && (
                          <p className="text-xs text-gray-500">{alumni.jobTitle}</p>
                        )}
                        <p className="text-xs text-gray-500 mt-1">{alumni.prnOrStudentId}</p>
                        {alumni.graduationYear && (
                          <p className="text-xs text-gray-500">Graduated: {alumni.graduationYear}</p>
                        )}
                        {alumni.email && (
                          <p className="text-xs text-blue-600 mt-1">{alumni.email}</p>
                        )}
                      </div>
                    ))}
                    {selectedCity.alumni.length > 10 && (
                      <p className="text-xs text-gray-500 text-center pt-2">
                        +{selectedCity.alumni.length - 10} more alumni
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <MapPin className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                <p className="text-sm text-gray-600">Select a city marker on the map</p>
                <p className="text-xs text-gray-500 mt-2">
                  {mapZoom >= 8
                    ? 'Zoom out to see city groupings with counts'
                    : 'Click on any marker to view city details'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Alumni Locations Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">All Alumni Locations</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">PRN</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Name</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Department</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Company</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">City</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Address</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Graduation Year</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredLocationsByDepartment.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-sm text-gray-500">
                    {selectedDepartment !== 'All' || searchTerm
                      ? 'No alumni found matching the selected filters'
                      : 'No alumni locations found'}
                  </td>
                </tr>
              ) : (
                filteredLocationsByDepartment.map((alumni) => (
                  <tr key={alumni.prnOrStudentId} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {alumni.prnOrStudentId}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {alumni.fullName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alumni.department}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      <div>
                        {alumni.companyName && (
                          <p className="font-medium text-orange-600">{alumni.companyName}</p>
                        )}
                        {alumni.jobTitle && (
                          <p className="text-xs text-gray-500">{alumni.jobTitle}</p>
                        )}
                        {!alumni.companyName && <span className="text-gray-400">N/A</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alumni.city || 'Unknown'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 max-w-xs">
                      {alumni.address || alumni.currentAddress || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alumni.graduationYear || 'N/A'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AlumniLocatorContent;
