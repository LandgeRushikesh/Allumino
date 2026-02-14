import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, Save, Upload, User, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface SelfEmployedData {
  prnOrStudentId: string;
  businessName: string;
  businessType?: string;
  industry?: string;
  location?: string;
  businessWebsite?: string;
  startDate?: string;
  annualIncome?: string;
  description?: string;
  createdAt?: string;
}

interface SelfEmployedContentProps {
  staffDepartment: string;
}

const SelfEmployedContent = ({ staffDepartment }: SelfEmployedContentProps) => {
  const [selfEmployedDetails, setSelfEmployedDetails] = useState<SelfEmployedData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<SelfEmployedData | null>(null);

  const fetchSelfEmployedDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch alumni to get their PRNs and filter by department
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const selfEmployedData: SelfEmployedData[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        // Only include alumni from the staff's department and with employment type "Self Employed"
        if (data.department === staffDepartment && data.employmentType === 'Self Employed') {
          // Check if self-employed details exist
          if (data.selfEmployedDetails) {
            selfEmployedData.push({
              prnOrStudentId: data.prnOrStudentId,
              businessName: data.selfEmployedDetails.businessName || '',
              businessType: data.selfEmployedDetails.businessType || '',
              industry: data.selfEmployedDetails.industry || '',
              location: data.selfEmployedDetails.location || '',
              businessWebsite: data.selfEmployedDetails.businessWebsite || '',
              startDate: data.selfEmployedDetails.startDate || '',
              annualIncome: data.selfEmployedDetails.annualIncome || '',
              description: data.selfEmployedDetails.description || '',
              createdAt: doc.id,
            });
          } else {
            // Include alumni without self-employed details yet
            selfEmployedData.push({
              prnOrStudentId: data.prnOrStudentId,
              businessName: '',
              businessType: '',
              industry: '',
              location: '',
              businessWebsite: '',
              startDate: '',
              annualIncome: '',
              description: '',
            });
          }
        }
      });

      setSelfEmployedDetails(selfEmployedData);
    } catch (err) {
      console.error('Error fetching self-employed details:', err);
      setError('Failed to fetch self-employed details');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchSelfEmployedDetails();
  }, [fetchSelfEmployedDetails]);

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
          const processedDetails: SelfEmployedData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const businessName = String(row['Business Name'] || row['businessName'] || row['Business'] || '').trim();
            const businessType = String(row['Business Type'] || row['businessType'] || row['Type'] || '').trim();
            const industry = String(row['Industry'] || row['industry'] || '').trim();
            const location = String(row['Location'] || row['location'] || '').trim();
            const businessWebsite = String(row['Business Website'] || row['businessWebsite'] || row['Website'] || '').trim();
            const startDate = String(row['Start Date'] || row['startDate'] || row['Start'] || '').trim();
            const annualIncome = String(row['Annual Income'] || row['annualIncome'] || row['Income'] || '').trim();
            const description = String(row['Description'] || row['description'] || '').trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            if (!businessName) {
              errors.push(`Row ${i + 2}: Missing Business Name`);
              continue;
            }

            // Check if alumni exists
            const alumniRef = collection(db, 'alumni');
            const alumniSnapshot = await getDocs(alumniRef);
            const alumniExists = alumniSnapshot.docs.some(
              d => d.id === prnOrStudentId || d.data().prnOrStudentId === prnOrStudentId
            );

            if (!alumniExists) {
              errors.push(`Row ${i + 2}: Alumni with PRN ${prnOrStudentId} not found`);
              continue;
            }

            processedDetails.push({
              prnOrStudentId,
              businessName,
              businessType,
              industry,
              location,
              businessWebsite,
              startDate,
              annualIncome,
              description,
            });
          }

          if (errors.length > 0) {
            setError(`Some rows had errors:\n${errors.join('\n')}`);
          }

          // Save to Firestore
          let successCount = 0;
          for (const detail of processedDetails) {
            try {
              // Find the alumni document
              const alumniRef = collection(db, 'alumni');
              const alumniSnapshot = await getDocs(alumniRef);
              let alumniDocId = '';

              alumniSnapshot.forEach((doc) => {
                const data = doc.data();
                if (data.prnOrStudentId === detail.prnOrStudentId) {
                  alumniDocId = doc.id;
                }
              });

              if (alumniDocId) {
                const alumniRef = doc(db, 'alumni', alumniDocId);
                await setDoc(alumniRef, {
                  employmentType: 'Self Employed', // Set employment type to Self Employed for self-employed details
                  selfEmployedDetails: {
                    businessName: detail.businessName || null,
                    businessType: detail.businessType || null,
                    industry: detail.industry || null,
                    location: detail.location || null,
                    businessWebsite: detail.businessWebsite || null,
                    startDate: detail.startDate || null,
                    annualIncome: detail.annualIncome || null,
                    description: detail.description || null,
                    updatedAt: new Date().toISOString(),
                  },
                }, { merge: true });
                successCount++;
              }
            } catch (err) {
              console.error(`Error updating self-employed details for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} self-employed detail(s).`);
          }
          await fetchSelfEmployedDetails();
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
          'Business Name': 'Freelance Design Studio',
          'Business Type': 'Sole Proprietorship',
          'Industry': 'Design & Creative',
          'Location': 'Pune, India',
          'Business Website': 'https://freelancedesign.com',
          'Start Date': '2021-01-15',
          'Annual Income': '800000',
          'Description': 'Providing graphic design and branding services',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Business Name': 'Consulting Services',
          'Business Type': 'Partnership',
          'Industry': 'Consulting',
          'Location': 'Bangalore, India',
          'Business Website': 'https://consultingservices.com',
          'Start Date': '2020-06-01',
          'Annual Income': '1200000',
          'Description': 'Business and technology consulting',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Self Employed Details');

      // Generate file name
      const fileName = 'alumni_self_employed_details_template.xlsx';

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
      const exportData = selfEmployedDetails.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Business Name': detail.businessName || '',
        'Business Type': detail.businessType || '',
        'Industry': detail.industry || '',
        'Location': detail.location || '',
        'Business Website': detail.businessWebsite || '',
        'Start Date': detail.startDate || '',
        'Annual Income': detail.annualIncome || '',
        'Description': detail.description || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Self Employed Details');

      // Generate file name with timestamp
      const fileName = `alumni_self_employed_details_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditSelfEmployedDetail = (detail: SelfEmployedData) => {
    setEditingId(detail.prnOrStudentId);
    setEditFormData({ ...detail });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditFormData(null);
  };

  const handleSaveEdit = async () => {
    if (!editFormData) return;

    try {
      setLoading(true);
      setError(null);

      // Find the alumni document
      const alumniCollectionRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniCollectionRef);
      let alumniDocId = '';

      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.prnOrStudentId === editFormData.prnOrStudentId) {
          alumniDocId = doc.id;
        }
      });

      if (!alumniDocId) {
        setError('Alumni not found');
        return;
      }

      const dataToSave = {
        selfEmployedDetails: {
          businessName: editFormData.businessName || null,
          businessType: editFormData.businessType || null,
          industry: editFormData.industry || null,
          location: editFormData.location || null,
          businessWebsite: editFormData.businessWebsite || null,
          startDate: editFormData.startDate || null,
          annualIncome: editFormData.annualIncome || null,
          description: editFormData.description || null,
          updatedAt: new Date().toISOString(),
        },
      };

      const alumniDocRef = doc(db, 'alumni', alumniDocId);
      await setDoc(alumniDocRef, {
        ...dataToSave,
        employmentType: 'Self Employed', // Ensure employment type is set to Self Employed
      }, { merge: true });

      setSuccess('Self-employed details updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchSelfEmployedDetails();
    } catch (err) {
      console.error('Error updating self-employed details:', err);
      setError('Failed to update self-employed details');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof SelfEmployedData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteSelfEmployedDetail = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete self-employed details for PRN: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      
      // Find the alumni document
      const alumniCollectionRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniCollectionRef);
      let alumniDocId = '';

      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.prnOrStudentId === prnOrStudentId) {
          alumniDocId = doc.id;
        }
      });

      if (alumniDocId) {
        const alumniDocRef = doc(db, 'alumni', alumniDocId);
        await setDoc(alumniDocRef, {
          selfEmployedDetails: null,
        }, { merge: true });
        setSuccess('Self-employed details deleted successfully');
        await fetchSelfEmployedDetails();
      }
    } catch (err) {
      console.error('Error deleting self-employed details:', err);
      setError('Failed to delete self-employed details');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Self Employed Details</h2>
            <p className="text-sm text-gray-600 mt-1">Manage alumni self-employed business details for {staffDepartment} department</p>
          </div>
          <div className="flex flex-nowrap gap-3">
            <button
              onClick={handleDownloadTemplate}
              className="inline-flex items-center justify-center px-5 py-2.5 bg-orange-600 text-white font-medium rounded-lg shadow-sm hover:bg-orange-700 hover:shadow-md transform hover:-translate-y-0.5 transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2"
            >
              <FileDown className="w-4 h-4 mr-2" />
              <span>Download Template</span>
            </button>
            <label className="inline-flex items-center justify-center px-5 py-2.5 bg-orange-600 text-white font-medium rounded-lg shadow-sm hover:bg-orange-700 hover:shadow-md transform hover:-translate-y-0.5 transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:transform-none disabled:hover:shadow-sm disabled:hover:bg-orange-600">
              <Upload className="w-4 h-4 mr-2" />
              <span>Upload Excel/CSV</span>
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
              disabled={selfEmployedDetails.length === 0 || loading}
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
            <p className="text-sm text-green-800">{success}</p>
            <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Self Employed Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Self Employed Records</h3>
            <span className="text-sm text-gray-600">
              Total: {selfEmployedDetails.length} alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading self-employed details...</p>
          </div>
        ) : selfEmployedDetails.length === 0 ? (
          <div className="p-12 text-center">
            <User className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No self-employed details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add self-employed details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Business Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Business Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Industry</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Website</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Start Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Annual Income</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {selfEmployedDetails.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.businessName || ''}
                            onChange={(e) => handleEditFormChange('businessName', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Business Name"
                            required
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.businessType || ''}
                            onChange={(e) => handleEditFormChange('businessType', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Business Type"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.industry || ''}
                            onChange={(e) => handleEditFormChange('industry', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Industry"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.location || ''}
                            onChange={(e) => handleEditFormChange('location', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Location"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="url"
                            value={editFormData.businessWebsite || ''}
                            onChange={(e) => handleEditFormChange('businessWebsite', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Website"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="date"
                            value={editFormData.startDate || ''}
                            onChange={(e) => handleEditFormChange('startDate', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Start Date"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.annualIncome || ''}
                            onChange={(e) => handleEditFormChange('annualIncome', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Annual Income"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={handleSaveEdit}
                              className="text-orange-600 hover:text-orange-900"
                              title="Save"
                            >
                              <Save className="w-4 h-4" />
                            </button>
                            <button
                              onClick={handleCancelEdit}
                              className="text-gray-600 hover:text-gray-900"
                              title="Cancel"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {detail.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                          {detail.businessName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.businessType || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.industry || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.location || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.businessWebsite ? (
                            <a href={detail.businessWebsite} target="_blank" rel="noopener noreferrer" className="text-orange-600 hover:underline">
                              {detail.businessWebsite.length > 30 ? `${detail.businessWebsite.substring(0, 30)}...` : detail.businessWebsite}
                            </a>
                          ) : '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.startDate || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.annualIncome || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditSelfEmployedDetail(detail)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteSelfEmployedDetail(detail.prnOrStudentId)}
                              className="text-red-600 hover:text-red-900"
                              title="Delete"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </>
                    )}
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

export default SelfEmployedContent;

