import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, Rocket, Save, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface StartUpData {
  prnOrStudentId: string;
  startupName: string;
  startupWebsite?: string;
  startupDescription?: string;
  foundedYear?: string;
  industry?: string;
  location?: string;
  employeeCount?: string;
  fundingAmount?: string;
  createdAt?: string;
}

interface StartUpDetailsContentProps {
  staffDepartment: string;
}

const StartUpDetailsContent = ({ staffDepartment }: StartUpDetailsContentProps) => {
  const [startupDetails, setStartupDetails] = useState<StartUpData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<StartUpData | null>(null);

  const fetchStartUpDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch alumni to get their PRNs and filter by department
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const startupData: StartUpData[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        // Only include alumni from the staff's department and with employment type "Founder"
        if (data.department === staffDepartment && data.employmentType === 'Founder') {
          // Check if startup details exist
          if (data.startupDetails) {
            startupData.push({
              prnOrStudentId: data.prnOrStudentId,
              startupName: data.startupDetails.startupName || '',
              startupWebsite: data.startupDetails.startupWebsite || '',
              startupDescription: data.startupDetails.startupDescription || '',
              foundedYear: data.startupDetails.foundedYear || '',
              industry: data.startupDetails.industry || '',
              location: data.startupDetails.location || '',
              employeeCount: data.startupDetails.employeeCount || '',
              fundingAmount: data.startupDetails.fundingAmount || '',
              createdAt: doc.id,
            });
          } else {
            // Include alumni without startup details yet
            startupData.push({
              prnOrStudentId: data.prnOrStudentId,
              startupName: '',
              startupWebsite: '',
              startupDescription: '',
              foundedYear: '',
              industry: '',
              location: '',
              employeeCount: '',
              fundingAmount: '',
            });
          }
        }
      });

      setStartupDetails(startupData);
    } catch (err) {
      console.error('Error fetching startup details:', err);
      setError('Failed to fetch startup details');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchStartUpDetails();
  }, [fetchStartUpDetails]);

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
          const processedDetails: StartUpData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const startupName = String(row['Startup Name'] || row['startupName'] || row['Startup'] || '').trim();
            const startupWebsite = String(row['Startup Website'] || row['startupWebsite'] || row['Website'] || '').trim();
            const startupDescription = String(row['Startup Description'] || row['startupDescription'] || row['Description'] || '').trim();
            const foundedYear = String(row['Founded Year'] || row['foundedYear'] || row['Year'] || '').trim();
            const industry = String(row['Industry'] || row['industry'] || '').trim();
            const location = String(row['Location'] || row['location'] || '').trim();
            const employeeCount = String(row['Employee Count'] || row['employeeCount'] || row['Employees'] || '').trim();
            const fundingAmount = String(row['Funding Amount'] || row['fundingAmount'] || row['Funding'] || '').trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            if (!startupName) {
              errors.push(`Row ${i + 2}: Missing Startup Name`);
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
              startupName,
              startupWebsite,
              startupDescription,
              foundedYear,
              industry,
              location,
              employeeCount,
              fundingAmount,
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
                  employmentType: 'Founder', // Set employment type to Founder for startup details
                  startupDetails: {
                    startupName: detail.startupName || null,
                    startupWebsite: detail.startupWebsite || null,
                    startupDescription: detail.startupDescription || null,
                    foundedYear: detail.foundedYear || null,
                    industry: detail.industry || null,
                    location: detail.location || null,
                    employeeCount: detail.employeeCount || null,
                    fundingAmount: detail.fundingAmount || null,
                    updatedAt: new Date().toISOString(),
                  },
                }, { merge: true });
                successCount++;
              }
            } catch (err) {
              console.error(`Error updating startup details for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} startup detail(s).`);
          }
          await fetchStartUpDetails();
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
          'Startup Name': 'Tech Innovations Pvt Ltd',
          'Startup Website': 'https://techinnovations.com',
          'Startup Description': 'AI-powered solutions for businesses',
          'Founded Year': '2020',
          'Industry': 'Technology',
          'Location': 'Mumbai, India',
          'Employee Count': '25',
          'Funding Amount': '5000000',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Startup Name': 'Green Energy Solutions',
          'Startup Website': 'https://greenenergy.com',
          'Startup Description': 'Renewable energy consulting',
          'Founded Year': '2021',
          'Industry': 'Energy',
          'Location': 'Delhi, India',
          'Employee Count': '15',
          'Funding Amount': '3000000',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Start Up Details');

      // Generate file name
      const fileName = 'alumni_startup_details_template.xlsx';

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
      const exportData = startupDetails.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Startup Name': detail.startupName || '',
        'Startup Website': detail.startupWebsite || '',
        'Startup Description': detail.startupDescription || '',
        'Founded Year': detail.foundedYear || '',
        'Industry': detail.industry || '',
        'Location': detail.location || '',
        'Employee Count': detail.employeeCount || '',
        'Funding Amount': detail.fundingAmount || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Start Up Details');

      // Generate file name with timestamp
      const fileName = `alumni_startup_details_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditStartUpDetail = (detail: StartUpData) => {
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
        startupDetails: {
          startupName: editFormData.startupName || null,
          startupWebsite: editFormData.startupWebsite || null,
          startupDescription: editFormData.startupDescription || null,
          foundedYear: editFormData.foundedYear || null,
          industry: editFormData.industry || null,
          location: editFormData.location || null,
          employeeCount: editFormData.employeeCount || null,
          fundingAmount: editFormData.fundingAmount || null,
          updatedAt: new Date().toISOString(),
        },
      };

      const alumniDocRef = doc(db, 'alumni', alumniDocId);
      await setDoc(alumniDocRef, {
        ...dataToSave,
        employmentType: 'Founder', // Ensure employment type is set to Founder
      }, { merge: true });

      setSuccess('Startup details updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchStartUpDetails();
    } catch (err) {
      console.error('Error updating startup details:', err);
      setError('Failed to update startup details');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof StartUpData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteStartUpDetail = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete startup details for PRN: ${prnOrStudentId}?`)) {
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
          startupDetails: null,
        }, { merge: true });
        setSuccess('Startup details deleted successfully');
        await fetchStartUpDetails();
      }
    } catch (err) {
      console.error('Error deleting startup details:', err);
      setError('Failed to delete startup details');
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
            <h2 className="text-2xl font-bold text-gray-900">Start Up Details</h2>
            <p className="text-sm text-gray-600 mt-1">Manage alumni startup details for {staffDepartment} department</p>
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
              disabled={startupDetails.length === 0 || loading}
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

      {/* Startup Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Startup Records</h3>
            <span className="text-sm text-gray-600">
              Total: {startupDetails.length} alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading startup details...</p>
          </div>
        ) : startupDetails.length === 0 ? (
          <div className="p-12 text-center">
            <Rocket className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No startup details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add startup details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Startup Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Website</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Industry</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Founded Year</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {startupDetails.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.startupName || ''}
                            onChange={(e) => handleEditFormChange('startupName', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Startup Name"
                            required
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.startupWebsite || ''}
                            onChange={(e) => handleEditFormChange('startupWebsite', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Website"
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
                            type="text"
                            value={editFormData.foundedYear || ''}
                            onChange={(e) => handleEditFormChange('foundedYear', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Year"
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
                          {detail.startupName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.startupWebsite ? (
                            <a href={detail.startupWebsite} target="_blank" rel="noopener noreferrer" className="text-orange-600 hover:underline">
                              {detail.startupWebsite}
                            </a>
                          ) : '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.industry || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.location || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.foundedYear || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditStartUpDetail(detail)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteStartUpDetail(detail.prnOrStudentId)}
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

export default StartUpDetailsContent;

