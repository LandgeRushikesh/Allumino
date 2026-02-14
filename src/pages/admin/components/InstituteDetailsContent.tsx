import { collection, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { Building2, Edit2, Globe, GraduationCap, Mail, MapPin, Phone, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface Degree {
  name: string;
  duration: string;
}

interface InstituteData {
  id?: string;
  name: string;
  website: string;
  instituteId: string;
  address: string;
  phoneNumber: string;
  email: string;
  description: string;
  degree: Degree | null;
  departments: string[];
  createdAt?: string;
  updatedAt?: string;
}

const InstituteDetailsContent = () => {
  const [instituteData, setInstituteData] = useState<InstituteData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<InstituteData>({
    name: '',
    website: '',
    instituteId: '',
    address: '',
    phoneNumber: '',
    email: '',
    description: '',
    degree: null,
    departments: [],
  });
  const [newDepartment, setNewDepartment] = useState('');

  useEffect(() => {
    fetchInstituteDetails();
  }, []);

  const fetchInstituteDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      const instituteRef = collection(db, 'institute');
      const snapshot = await getDocs(instituteRef);

      if (!snapshot.empty) {
        const doc = snapshot.docs[0];
        const data = doc.data() as InstituteData;
        setInstituteData({ ...data, id: doc.id });
        setFormData({
          name: data.name || '',
          website: data.website || '',
          instituteId: data.instituteId || '',
          address: data.address || '',
          phoneNumber: data.phoneNumber || '',
          email: data.email || '',
          description: data.description || '',
          degree: data.degree || null,
          departments: data.departments || [],
        });
      } else {
        setIsEditing(true);
      }
    } catch (err) {
      console.error('Error fetching institute details:', err);
      setError('Failed to fetch institute details');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof InstituteData, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleDegreeChange = (field: 'name' | 'duration', value: string) => {
    setFormData((prev) => ({
      ...prev,
      degree: {
        ...(prev.degree || { name: '', duration: '' }),
        [field]: value,
      },
    }));
  };

  const handleRemoveDegree = () => {
    setFormData((prev) => ({
      ...prev,
      degree: null,
    }));
  };

  const handleAddDepartment = () => {
    if (!newDepartment.trim()) {
      setError('Please enter a department name');
      return;
    }
    if (formData.departments.includes(newDepartment.trim())) {
      setError('This department already exists');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      departments: [...prev.departments, newDepartment.trim()],
    }));
    setNewDepartment('');
    setError(null);
  };

  const handleRemoveDepartment = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      departments: prev.departments.filter((_, i) => i !== index),
    }));
  };

  const handleSave = async () => {
    // Validation
    if (!formData.name.trim()) {
      setError('Institute name is required');
      return;
    }
    if (!formData.instituteId.trim()) {
      setError('Institute ID is required');
      return;
    }
    if (!formData.website.trim()) {
      setError('Website is required');
      return;
    }
    if (!formData.email.trim()) {
      setError('Email is required');
      return;
    }
    if (!formData.phoneNumber.trim()) {
      setError('Phone number is required');
      return;
    }
    if (!formData.address.trim()) {
      setError('Address is required');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      setError('Please enter a valid email address');
      return;
    }

    // Validate website URL format
    const urlRegex = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/;
    if (!urlRegex.test(formData.website)) {
      setError('Please enter a valid website URL');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      const dataToSave = {
        ...formData,
        updatedAt: new Date().toISOString(),
        createdAt: instituteData?.createdAt || new Date().toISOString(),
      };

      if (instituteData?.id) {
        // Update existing institute
        const docRef = doc(db, 'institute', instituteData.id);
        await updateDoc(docRef, dataToSave);
        setSuccess('Institute details updated successfully');
      } else {
        // Create new institute (only one allowed)
        const instituteRef = collection(db, 'institute');
        const snapshot = await getDocs(instituteRef);
        
        if (!snapshot.empty) {
          setError('An institute already exists. Please edit the existing one.');
          return;
        }

        const docRef = doc(instituteRef);
        await setDoc(docRef, dataToSave);
        setSuccess('Institute details added successfully');
      }

      await fetchInstituteDetails();
      setIsEditing(false);
    } catch (err) {
      console.error('Error saving institute details:', err);
      setError('Failed to save institute details');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (instituteData) {
      setFormData({
        name: instituteData.name || '',
        website: instituteData.website || '',
        instituteId: instituteData.instituteId || '',
        address: instituteData.address || '',
        phoneNumber: instituteData.phoneNumber || '',
        email: instituteData.email || '',
        description: instituteData.description || '',
        degree: instituteData.degree || null,
        departments: instituteData.departments || [],
      });
    } else {
      setFormData({
        name: '',
        website: '',
        instituteId: '',
        address: '',
        phoneNumber: '',
        email: '',
        description: '',
        degree: null,
        departments: [],
      });
    }
    setIsEditing(false);
    setError(null);
    setSuccess(null);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading institute details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-orange-50 flex items-center justify-center">
              <Building2 className="w-6 h-6 text-orange-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Institute Details</h2>
              <p className="text-sm text-gray-600 mt-1">Manage your institute information</p>
            </div>
          </div>
          {!isEditing && instituteData && (
            <button
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
            >
              <Edit2 className="w-4 h-4 mr-2" />
              Edit Details
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-red-800">{error}</p>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-green-800">{success}</p>
            <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Form or View */}
      {isEditing ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-6">
          {/* Basic Information */}
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Basic Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Institute Name <span className="text-orange-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  placeholder="Enter institute name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Institute ID <span className="text-orange-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.instituteId}
                  onChange={(e) => handleInputChange('instituteId', e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  placeholder="Enter institute ID"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Website <span className="text-orange-500">*</span>
                </label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={formData.website}
                    onChange={(e) => handleInputChange('website', e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="https://example.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email <span className="text-orange-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="institute@example.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Phone Number <span className="text-orange-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="tel"
                    value={formData.phoneNumber}
                    onChange={(e) => handleInputChange('phoneNumber', e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="+1234567890"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Address <span className="text-orange-500">*</span>
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                  <textarea
                    value={formData.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="Enter full address"
                    rows={3}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                placeholder="Enter institute description"
                rows={4}
              />
            </div>
          </div>

          {/* Degree Section */}
          <div className="border-t border-gray-200 pt-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Degree Offered</h3>
            
            {/* Degree Input */}
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Degree Name
                  </label>
                  <input
                    type="text"
                    value={formData.degree?.name || ''}
                    onChange={(e) => handleDegreeChange('name', e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    placeholder="e.g., BE, B.Tech"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Duration
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={formData.degree?.duration || ''}
                      onChange={(e) => handleDegreeChange('duration', e.target.value)}
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                      placeholder="e.g., 4 years"
                    />
                    {formData.degree && (formData.degree.name || formData.degree.duration) && (
                      <button
                        onClick={handleRemoveDegree}
                        className="px-3 py-2 text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-lg transition-colors"
                        title="Remove degree"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Departments Section */}
          <div className="border-t border-gray-200 pt-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Departments</h3>
            
            {/* Add Department */}
            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDepartment();
                    }
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  placeholder="e.g., Mechanical Engineering"
                />
                <button
                  onClick={handleAddDepartment}
                  className="inline-flex items-center px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add
                </button>
              </div>
            </div>

            {/* Departments List */}
            {formData.departments.length > 0 ? (
              <div className="space-y-2">
                {formData.departments.map((dept, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="w-5 h-5 text-gray-500" />
                      <p className="font-medium text-gray-900">{dept}</p>
                    </div>
                    <button
                      onClick={() => handleRemoveDepartment(index)}
                      className="text-orange-600 hover:text-orange-700 transition-colors"
                      title="Remove department"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 bg-gray-50 rounded-lg border border-gray-200">
                <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No departments added yet</p>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              onClick={handleCancel}
              className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center px-6 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Save Details
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        // View Mode
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          {instituteData ? (
            <div className="space-y-6">
              {/* Basic Information */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Building2 className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Institute Name</p>
                      <p className="text-sm text-gray-900">{instituteData.name}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Building2 className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Institute ID</p>
                      <p className="text-sm text-gray-900">{instituteData.instituteId}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Globe className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Website</p>
                      <a
                        href={instituteData.website.startsWith('http') ? instituteData.website : `https://${instituteData.website}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-orange-600 hover:underline"
                      >
                        {instituteData.website}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Mail className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Email</p>
                      <a
                        href={`mailto:${instituteData.email}`}
                        className="text-sm text-orange-600 hover:underline"
                      >
                        {instituteData.email}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Phone className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Phone Number</p>
                      <a
                        href={`tel:${instituteData.phoneNumber}`}
                        className="text-sm text-orange-600 hover:underline"
                      >
                        {instituteData.phoneNumber}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <MapPin className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Address</p>
                      <p className="text-sm text-gray-900">{instituteData.address}</p>
                    </div>
                  </div>
                </div>

                {instituteData.description && (
                  <div className="mt-6">
                    <p className="text-sm font-medium text-gray-700 mb-2">Description</p>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{instituteData.description}</p>
                  </div>
                )}
              </div>

              {/* Degree */}
              {instituteData.degree && (instituteData.degree.name || instituteData.degree.duration) && (
                <div className="border-t border-gray-200 pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Degree Offered</h3>
                  <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg border border-gray-200">
                    <GraduationCap className="w-5 h-5 text-orange-600 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{instituteData.degree.name}</p>
                      <p className="text-sm text-gray-600">Duration: {instituteData.degree.duration}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Departments */}
              {instituteData.departments && instituteData.departments.length > 0 && (
                <div className="border-t border-gray-200 pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Departments</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {instituteData.departments.map((dept, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <Building2 className="w-5 h-5 text-orange-600 flex-shrink-0" />
                        <p className="font-medium text-gray-900">{dept}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12">
              <Building2 className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 font-medium mb-2">No Institute Details Added</p>
              <p className="text-sm text-gray-500 mb-4">Click "Edit Details" to add institute information</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InstituteDetailsContent;

