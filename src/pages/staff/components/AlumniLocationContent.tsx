import * as XLSX from 'xlsx';

import { Download, Edit, FileDown, MapPin, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface AlumniLocationData {
  prnOrStudentId: string;
  fullName: string;
  currentAddress?: string;
  longitude?: string;
  latitude?: string;
  updatedAt?: string;
}

interface AlumniLocationContentProps {
  staffDepartment: string;
}

const AlumniLocationContent = ({ staffDepartment: _staffDepartment }: AlumniLocationContentProps) => {
  const [alumniLocations, setAlumniLocations] = useState<AlumniLocationData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingLocation, setEditingLocation] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    currentAddress: '',
    longitude: '',
    latitude: '',
  });

  const fetchAlumniLocations = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const locationsData: AlumniLocationData[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        locationsData.push({
          prnOrStudentId: data.prnOrStudentId || doc.id,
          fullName: data.fullName || '',
          currentAddress: data.currentAddress || '',
          longitude: data.longitude || '',
          latitude: data.latitude || '',
          updatedAt: data.locationUpdatedAt || '',
        });
      });

      setAlumniLocations(locationsData);
    } catch (err) {
      console.error('Error fetching alumni locations:', err);
      setError('Failed to fetch alumni locations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlumniLocations();
  }, [fetchAlumniLocations]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet) as Record<string, unknown>[];

          // Validate and process data
          const errors: string[] = [];
          const successfulPRNs: string[] = [];
          let updatedCount = 0;

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(
              row['PRN/Student ID'] || 
              row['prnOrStudentId'] || 
              row['PRN'] || 
              row['Student ID'] || 
              ''
            ).trim();

            const currentAddress = String(
              row['Current Address'] || 
              row['currentAddress'] || 
              row['Address'] || 
              row['address'] || 
              ''
            ).trim();

            const longitude = String(
              row['Longitude'] || 
              row['longitude'] || 
              row['Lng'] || 
              row['lng'] || 
              ''
            ).trim();

            const latitude = String(
              row['Latitude'] || 
              row['latitude'] || 
              row['Lat'] || 
              row['lat'] || 
              ''
            ).trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            // Validate longitude and latitude if provided
            if (longitude && (isNaN(parseFloat(longitude)) || parseFloat(longitude) < -180 || parseFloat(longitude) > 180)) {
              errors.push(`Row ${i + 2}: Invalid longitude for PRN ${prnOrStudentId}. Longitude must be between -180 and 180.`);
              continue;
            }

            if (latitude && (isNaN(parseFloat(latitude)) || parseFloat(latitude) < -90 || parseFloat(latitude) > 90)) {
              errors.push(`Row ${i + 2}: Invalid latitude for PRN ${prnOrStudentId}. Latitude must be between -90 and 90.`);
              continue;
            }

            try {
              // Find alumni by PRN - check both document ID and prnOrStudentId field
              const allAlumni = await getDocs(collection(db, 'alumni'));
              let foundDocId = null;
              
              allAlumni.forEach((docSnapshot) => {
                const data = docSnapshot.data();
                // Check if document ID matches or prnOrStudentId field matches
                if (docSnapshot.id === prnOrStudentId || data.prnOrStudentId === prnOrStudentId) {
                  foundDocId = docSnapshot.id;
                }
              });

              if (foundDocId) {
                const alumniRef = doc(db, 'alumni', foundDocId);
                await updateDoc(alumniRef, {
                  currentAddress: currentAddress || '',
                  longitude: longitude || '',
                  latitude: latitude || '',
                  locationUpdatedAt: new Date().toISOString(),
                });
                updatedCount++;
                successfulPRNs.push(prnOrStudentId);
              } else {
                errors.push(`Row ${i + 2}: Alumni with PRN ${prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(`Error updating location for ${prnOrStudentId}:`, err);
              errors.push(`Row ${i + 2}: Error updating location for PRN ${prnOrStudentId}`);
            }
          }

          // Build success and error messages
          let successMsg = '';
          let errorMsg = '';

          if (updatedCount > 0) {
            successMsg = `Successfully updated ${updatedCount} alumni location(s).\n`;
            if (successfulPRNs.length > 0) {
              successMsg += `\nUpdated PRNs:\n${successfulPRNs.join(', ')}`;
            }
          }

          if (errors.length > 0) {
            errorMsg = `Failed to process ${errors.length} record(s).\n\n`;
            errorMsg += `Error details:\n${errors.join('\n')}`;
          }

          if (errorMsg) {
            setError(errorMsg);
          }
          if (successMsg) {
            setSuccess(successMsg);
          }

          await fetchAlumniLocations();
        } catch (err) {
          console.error('Error processing file:', err);
          setError('Failed to process file. Please check the format.');
        } finally {
          setUploading(false);
        }
      };

      reader.readAsArrayBuffer(file);
    } catch (err) {
      console.error('Error reading file:', err);
      setError('Failed to read file');
      setUploading(false);
    }

    // Reset input
    event.target.value = '';
  };

  const handleDownloadTemplate = () => {
    try {
      // Create template data with example rows
      const templateData = [
        {
          'PRN/Student ID': 'PRN123456',
          'Current Address': '123 Main Street, City, State, 12345',
          'Longitude': '73.8567',
          'Latitude': '18.5204',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Current Address': '456 Park Avenue, City, State, 67890',
          'Longitude': '72.8777',
          'Latitude': '19.0760',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Alumni Locations');

      // Generate file name
      const fileName = 'alumni_location_template.xlsx';

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('Template downloaded successfully!');
    } catch (err) {
      console.error('Error downloading template:', err);
      setError('Failed to download template');
    }
  };

  const handleExport = () => {
    try {
      // Prepare data for export
      const exportData = alumniLocations.map((location) => ({
        'PRN/Student ID': location.prnOrStudentId,
        'Full Name': location.fullName,
        'Current Address': location.currentAddress || '',
        'Longitude': location.longitude || '',
        'Latitude': location.latitude || '',
        'Last Updated': location.updatedAt || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Alumni Locations');

      // Generate file name with timestamp
      const fileName = `alumni_locations_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEdit = (location: AlumniLocationData) => {
    setEditingLocation(location.prnOrStudentId);
    setEditForm({
      currentAddress: location.currentAddress || '',
      longitude: location.longitude || '',
      latitude: location.latitude || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!editingLocation) return;

    // Validate longitude and latitude
    if (editForm.longitude && (isNaN(parseFloat(editForm.longitude)) || parseFloat(editForm.longitude) < -180 || parseFloat(editForm.longitude) > 180)) {
      setError('Invalid longitude. Longitude must be between -180 and 180.');
      return;
    }

    if (editForm.latitude && (isNaN(parseFloat(editForm.latitude)) || parseFloat(editForm.latitude) < -90 || parseFloat(editForm.latitude) > 90)) {
      setError('Invalid latitude. Latitude must be between -90 and 90.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Find the document ID
      const allAlumni = await getDocs(collection(db, 'alumni'));
      let foundDocId = null;
      allAlumni.forEach((doc) => {
        if (doc.id === editingLocation || doc.data().prnOrStudentId === editingLocation) {
          foundDocId = doc.id;
        }
      });

      if (foundDocId) {
        const alumniRef = doc(db, 'alumni', foundDocId);
        await updateDoc(alumniRef, {
          currentAddress: editForm.currentAddress || '',
          longitude: editForm.longitude || '',
          latitude: editForm.latitude || '',
          locationUpdatedAt: new Date().toISOString(),
        });

        setSuccess('Location updated successfully!');
        setEditingLocation(null);
        setEditForm({
          currentAddress: '',
          longitude: '',
          latitude: '',
        });
        await fetchAlumniLocations();
      } else {
        setError('Alumni record not found');
      }
    } catch (err) {
      console.error('Error updating location:', err);
      setError('Failed to update location');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingLocation(null);
    setEditForm({
      currentAddress: '',
      longitude: '',
      latitude: '',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <MapPin className="w-6 h-6 text-orange-600" />
              Current Location of Alumni
            </h2>
            <p className="text-sm text-gray-600 mt-1">Manage current location data for alumni</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleDownloadTemplate}
              className="inline-flex items-center justify-center px-5 py-2.5 bg-orange-600 text-white font-medium rounded-lg shadow-sm hover:bg-orange-700 hover:shadow-md transform hover:-translate-y-0.5 transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2"
            >
              <FileDown className="w-4 h-4 mr-2" />
              <span>Download Template</span>
            </button>
            <label className="inline-flex items-center justify-center px-5 py-2.5 bg-orange-600 text-white font-medium rounded-lg shadow-sm hover:bg-orange-700 hover:shadow-md transform hover:-translate-y-0.5 transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:transform-none disabled:hover:shadow-sm disabled:hover:bg-orange-600">
              <Upload className="w-4 h-4 mr-2" />
              <span>Upload CSV/Excel</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
            <button
              onClick={handleExport}
              disabled={alumniLocations.length === 0 || loading}
              className="inline-flex items-center justify-center px-5 py-2.5 bg-amber-600 text-white font-medium rounded-lg shadow-sm hover:bg-amber-700 hover:shadow-md transform hover:-translate-y-0.5 transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:transform-none disabled:hover:shadow-sm disabled:hover:bg-amber-600"
            >
              <Download className="w-4 h-4 mr-2" />
              <span>Export Data</span>
            </button>
          </div>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-red-800 whitespace-pre-line">{error}</p>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-green-800 whitespace-pre-line">{success}</p>
            <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Upload Instructions */}
      <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-orange-900 mb-2">File Format Requirements:</h3>
        <ul className="text-sm text-orange-800 space-y-1 list-disc list-inside">
          <li>Click "Download Template" to get a sample Excel file with the correct format</li>
          <li><strong>Required column:</strong> PRN/Student ID</li>
          <li><strong>Optional columns:</strong> Current Address, Longitude, Latitude</li>
          <li><strong>Longitude:</strong> Must be between -180 and 180 (e.g., 73.8567)</li>
          <li><strong>Latitude:</strong> Must be between -90 and 90 (e.g., 18.5204)</li>
          <li>Supported formats: .xlsx, .xls, .csv</li>
          <li>Only alumni records that exist in the system will be updated</li>
        </ul>
      </div>

      {/* Alumni Locations Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Alumni Location Records</h3>
            <span className="text-sm text-gray-600">
              Total: {alumniLocations.length} alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading locations...</p>
          </div>
        ) : alumniLocations.length === 0 ? (
          <div className="p-12 text-center">
            <MapPin className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No alumni location records found</p>
            <p className="text-sm text-gray-500 mt-2">Upload a CSV/Excel file to add location data</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Current Address</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Longitude</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Latitude</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Updated</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {alumniLocations.map((location) => (
                  <tr key={location.prnOrStudentId} className="hover:bg-gray-50">
                    <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {location.prnOrStudentId}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                      {location.fullName}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600 max-w-xs">
                      {editingLocation === location.prnOrStudentId ? (
                        <textarea
                          value={editForm.currentAddress}
                          onChange={(e) => setEditForm({ ...editForm, currentAddress: e.target.value })}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          rows={2}
                        />
                      ) : (
                        <span className={location.currentAddress ? '' : 'text-gray-400'}>
                          {location.currentAddress || '-'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {editingLocation === location.prnOrStudentId ? (
                        <input
                          type="text"
                          value={editForm.longitude}
                          onChange={(e) => setEditForm({ ...editForm, longitude: e.target.value })}
                          className="w-24 px-2 py-1 border border-gray-300 rounded text-sm"
                          placeholder="Longitude"
                        />
                      ) : (
                        <span className={location.longitude ? '' : 'text-gray-400'}>
                          {location.longitude || '-'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {editingLocation === location.prnOrStudentId ? (
                        <input
                          type="text"
                          value={editForm.latitude}
                          onChange={(e) => setEditForm({ ...editForm, latitude: e.target.value })}
                          className="w-24 px-2 py-1 border border-gray-300 rounded text-sm"
                          placeholder="Latitude"
                        />
                      ) : (
                        <span className={location.latitude ? '' : 'text-gray-400'}>
                          {location.latitude || '-'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {location.updatedAt
                        ? new Date(location.updatedAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })
                        : '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                      {editingLocation === location.prnOrStudentId ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={handleSaveEdit}
                            className="text-green-600 hover:text-green-900 font-medium"
                          >
                            Save
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="text-gray-600 hover:text-gray-900 font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleEdit(location)}
                          className="text-orange-600 hover:text-orange-900 flex items-center gap-1"
                        >
                          <Edit className="w-4 h-4" />
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {uploading && (
          <div className="p-6 border-t border-gray-200 bg-orange-50">
            <div className="flex items-center justify-center">
              <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-orange-600 mr-3"></div>
              <span className="text-sm text-orange-800">Uploading and processing file...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AlumniLocationContent;

