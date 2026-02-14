import * as XLSX from 'xlsx';

import { Briefcase, Download, Edit2, FileDown, Save, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface ProfessionalData {
  prnOrStudentId: string;
  companyName: string;
  jobTitle: string;
  companyWebsite?: string;
  industry?: string;
  location?: string;
  employmentType?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  salary?: string;
  description?: string;
  createdAt?: string;
}

interface ProfessionalDetailsContentProps {
  staffDepartment: string;
}

const ProfessionalDetailsContent = ({ staffDepartment }: ProfessionalDetailsContentProps) => {
  const [professionalDetails, setProfessionalDetails] = useState<ProfessionalData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<ProfessionalData | null>(null);

  const fetchProfessionalDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch alumni to get their PRNs and filter by department
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const professionalData: ProfessionalData[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        // Only include alumni from the staff's department and with employment type "Job"
        if (data.department === staffDepartment && data.employmentType === 'Job') {
          // Check if professional details exist
          if (data.professionalDetails) {
            professionalData.push({
              prnOrStudentId: data.prnOrStudentId,
              companyName: data.professionalDetails.companyName || '',
              jobTitle: data.professionalDetails.jobTitle || '',
              companyWebsite: data.professionalDetails.companyWebsite || '',
              industry: data.professionalDetails.industry || '',
              location: data.professionalDetails.location || '',
              employmentType: data.professionalDetails.employmentType || '',
              startDate: data.professionalDetails.startDate || '',
              endDate: data.professionalDetails.endDate || '',
              current: data.professionalDetails.current || false,
              salary: data.professionalDetails.salary || '',
              description: data.professionalDetails.description || '',
              createdAt: doc.id,
            });
          } else {
            // Include alumni without professional details yet
            professionalData.push({
              prnOrStudentId: data.prnOrStudentId,
              companyName: '',
              jobTitle: '',
              companyWebsite: '',
              industry: '',
              location: '',
              employmentType: '',
              startDate: '',
              endDate: '',
              current: false,
              salary: '',
              description: '',
            });
          }
        }
      });

      setProfessionalDetails(professionalData);
    } catch (err) {
      console.error('Error fetching professional details:', err);
      setError('Failed to fetch professional details');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchProfessionalDetails();
  }, [fetchProfessionalDetails]);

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
          const processedDetails: ProfessionalData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const companyName = String(row['Company Name'] || row['companyName'] || row['Company'] || '').trim();
            const jobTitle = String(row['Job Title'] || row['jobTitle'] || row['Title'] || '').trim();
            const companyWebsite = String(row['Company Website'] || row['companyWebsite'] || row['Website'] || '').trim();
            const industry = String(row['Industry'] || row['industry'] || '').trim();
            const location = String(row['Location'] || row['location'] || '').trim();
            const employmentType = String(row['Employment Type'] || row['employmentType'] || row['Type'] || '').trim();
            const startDate = String(row['Start Date'] || row['startDate'] || row['Start'] || '').trim();
            const endDate = String(row['End Date'] || row['endDate'] || row['End'] || '').trim();
            const current = String(row['Current'] || row['current'] || '').trim().toLowerCase() === 'yes' || String(row['Current'] || row['current'] || '').trim().toLowerCase() === 'true';
            const salary = String(row['Salary'] || row['salary'] || '').trim();
            const description = String(row['Description'] || row['description'] || '').trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            if (!companyName) {
              errors.push(`Row ${i + 2}: Missing Company Name`);
              continue;
            }

            if (!jobTitle) {
              errors.push(`Row ${i + 2}: Missing Job Title`);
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
              companyName,
              jobTitle,
              companyWebsite,
              industry,
              location,
              employmentType,
              startDate,
              endDate,
              current,
              salary,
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
                  employmentType: 'Job', // Set employment type to Job for professional details
                  professionalDetails: {
                    companyName: detail.companyName || null,
                    jobTitle: detail.jobTitle || null,
                    companyWebsite: detail.companyWebsite || null,
                    industry: detail.industry || null,
                    location: detail.location || null,
                    employmentType: detail.employmentType || null,
                    startDate: detail.startDate || null,
                    endDate: detail.endDate || null,
                    current: detail.current || false,
                    salary: detail.salary || null,
                    description: detail.description || null,
                    updatedAt: new Date().toISOString(),
                  },
                }, { merge: true });
                successCount++;
              }
            } catch (err) {
              console.error(`Error updating professional details for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} professional detail(s).`);
          }
          await fetchProfessionalDetails();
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
          'Company Name': 'Tech Corp Solutions',
          'Job Title': 'Senior Software Engineer',
          'Company Website': 'https://techcorp.com',
          'Industry': 'Technology',
          'Location': 'Bangalore, India',
          'Employment Type': 'Full-time',
          'Start Date': '2020-01-15',
          'End Date': '',
          'Current': 'Yes',
          'Salary': '1500000',
          'Description': 'Leading development of cloud-based applications',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Company Name': 'Global Finance Ltd',
          'Job Title': 'Financial Analyst',
          'Company Website': 'https://globalfinance.com',
          'Industry': 'Finance',
          'Location': 'Mumbai, India',
          'Employment Type': 'Full-time',
          'Start Date': '2019-06-01',
          'End Date': '2022-12-31',
          'Current': 'No',
          'Salary': '1200000',
          'Description': 'Analyzed financial data and prepared reports',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Professional Details');

      // Generate file name
      const fileName = 'alumni_professional_details_template.xlsx';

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
      const exportData = professionalDetails.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Company Name': detail.companyName || '',
        'Job Title': detail.jobTitle || '',
        'Company Website': detail.companyWebsite || '',
        'Industry': detail.industry || '',
        'Location': detail.location || '',
        'Employment Type': detail.employmentType || '',
        'Start Date': detail.startDate || '',
        'End Date': detail.endDate || '',
        'Current': detail.current ? 'Yes' : 'No',
        'Salary': detail.salary || '',
        'Description': detail.description || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Professional Details');

      // Generate file name with timestamp
      const fileName = `alumni_professional_details_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditProfessionalDetail = (detail: ProfessionalData) => {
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
        professionalDetails: {
          companyName: editFormData.companyName || null,
          jobTitle: editFormData.jobTitle || null,
          companyWebsite: editFormData.companyWebsite || null,
          industry: editFormData.industry || null,
          location: editFormData.location || null,
          employmentType: editFormData.employmentType || null,
          startDate: editFormData.startDate || null,
          endDate: editFormData.endDate || null,
          current: editFormData.current || false,
          salary: editFormData.salary || null,
          description: editFormData.description || null,
          updatedAt: new Date().toISOString(),
        },
      };

      const alumniDocRef = doc(db, 'alumni', alumniDocId);
      await setDoc(alumniDocRef, {
        ...dataToSave,
        employmentType: 'Job', // Ensure employment type is set to Job
      }, { merge: true });

      setSuccess('Professional details updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchProfessionalDetails();
    } catch (err) {
      console.error('Error updating professional details:', err);
      setError('Failed to update professional details');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof ProfessionalData, value: string | boolean) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteProfessionalDetail = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete professional details for PRN: ${prnOrStudentId}?`)) {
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
          professionalDetails: null,
        }, { merge: true });
        setSuccess('Professional details deleted successfully');
        await fetchProfessionalDetails();
      }
    } catch (err) {
      console.error('Error deleting professional details:', err);
      setError('Failed to delete professional details');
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
            <h2 className="text-2xl font-bold text-gray-900">Professional Details</h2>
            <p className="text-sm text-gray-600 mt-1">Manage alumni professional employment details for {staffDepartment} department</p>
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
              disabled={professionalDetails.length === 0 || loading}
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

      {/* Professional Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Professional Records</h3>
            <span className="text-sm text-gray-600">
              Total: {professionalDetails.length} alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading professional details...</p>
          </div>
        ) : professionalDetails.length === 0 ? (
          <div className="p-12 text-center">
            <Briefcase className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No professional details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add professional details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Job Title</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Industry</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Start Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Current</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {professionalDetails.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.companyName || ''}
                            onChange={(e) => handleEditFormChange('companyName', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Company Name"
                            required
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.jobTitle || ''}
                            onChange={(e) => handleEditFormChange('jobTitle', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Job Title"
                            required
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
                            type="date"
                            value={editFormData.startDate || ''}
                            onChange={(e) => handleEditFormChange('startDate', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Start Date"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <select
                            value={editFormData.current ? 'Yes' : 'No'}
                            onChange={(e) => handleEditFormChange('current', e.target.value === 'Yes')}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          >
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </select>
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
                          {detail.companyName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.jobTitle || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.industry || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.location || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.startDate || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm">
                          {detail.current ? (
                            <span className="px-2 py-1 bg-orange-100 text-orange-800 rounded-full text-xs font-medium">
                              Current
                            </span>
                          ) : (
                            <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded-full text-xs font-medium">
                              Past
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditProfessionalDetail(detail)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteProfessionalDetail(detail.prnOrStudentId)}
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

export default ProfessionalDetailsContent;

