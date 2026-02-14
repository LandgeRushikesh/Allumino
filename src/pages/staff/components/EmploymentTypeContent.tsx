import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, Save, Tag, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface EmploymentTypeData {
  prnOrStudentId: string;
  fullName?: string;
  employmentType: 'Job' | 'Founder' | 'Self Employed' | '';
  createdAt?: string;
}

interface EmploymentTypeContentProps {
  staffDepartment: string;
}

const EmploymentTypeContent = ({ staffDepartment }: EmploymentTypeContentProps) => {
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentTypeData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<EmploymentTypeData | null>(null);

  const fetchEmploymentTypes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch alumni to get their PRNs and filter by department
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const employmentTypeData: EmploymentTypeData[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        // Only include alumni from the staff's department
        if (data.department === staffDepartment) {
          employmentTypeData.push({
            prnOrStudentId: data.prnOrStudentId,
            fullName: data.fullName || '',
            employmentType: (data.employmentType as EmploymentTypeData['employmentType']) || '',
            createdAt: doc.id,
          });
        }
      });

      // Sort by PRN
      employmentTypeData.sort((a, b) => a.prnOrStudentId.localeCompare(b.prnOrStudentId));

      setEmploymentTypes(employmentTypeData);
    } catch (err) {
      console.error('Error fetching employment types:', err);
      setError('Failed to fetch employment types');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchEmploymentTypes();
  }, [fetchEmploymentTypes]);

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

          const processedDetails: EmploymentTypeData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['PRN No.'] || row['PRN No'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            let employmentType = String(row['Employment Type'] || row['employmentType'] || row['Type'] || '').trim();

            // Normalize employment type
            if (employmentType.toLowerCase() === 'job' || employmentType.toLowerCase() === 'employee') {
              employmentType = 'Job';
            } else if (employmentType.toLowerCase() === 'founder' || employmentType.toLowerCase() === 'startup') {
              employmentType = 'Founder';
            } else if (employmentType.toLowerCase() === 'self employed' || employmentType.toLowerCase() === 'self-employed' || employmentType.toLowerCase() === 'selfemployed') {
              employmentType = 'Self Employed';
            } else if (employmentType) {
              // Keep as is if it matches one of the valid types
              if (!['Job', 'Founder', 'Self Employed'].includes(employmentType)) {
                errors.push(`Row ${i + 2}: Invalid employment type "${employmentType}". Must be "Job", "Founder", or "Self Employed"`);
                continue;
              }
            }

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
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
              employmentType: employmentType as EmploymentTypeData['employmentType'],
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
                const alumniDocRef = doc(db, 'alumni', alumniDocId);
                await setDoc(alumniDocRef, {
                  employmentType: detail.employmentType || null,
                  updatedAt: new Date().toISOString(),
                }, { merge: true });
                successCount++;
              }
            } catch (err) {
              console.error(`Error updating employment type for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} employment type(s).`);
          }
          await fetchEmploymentTypes();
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

    event.target.value = '';
  };

  const handleDownloadTemplate = () => {
    try {
      const templateData = [
        {
          'PRN/Student ID': 'PRN123456',
          'Employment Type': 'Job',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Employment Type': 'Founder',
        },
        {
          'PRN/Student ID': 'PRN123458',
          'Employment Type': 'Self Employed',
        },
      ];

      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Employment Type');

      const fileName = 'alumni_employment_type_template.xlsx';
      XLSX.writeFile(workbook, fileName);
      setSuccess('Template downloaded successfully!');
    } catch (err) {
      console.error('Error downloading template:', err);
      setError('Failed to download template');
    }
  };

  const handleExport = () => {
    try {
      const exportData = employmentTypes.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Full Name': detail.fullName || '',
        'Employment Type': detail.employmentType || '',
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Employment Type');

      const fileName = `alumni_employment_type_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditEmploymentType = (detail: EmploymentTypeData) => {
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
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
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
        employmentType: editFormData.employmentType || null,
        updatedAt: new Date().toISOString(),
      };

      const alumniDocRef = doc(db, 'alumni', alumniDocId);
      await setDoc(alumniDocRef, dataToSave, { merge: true });

      setSuccess('Employment type updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchEmploymentTypes();
    } catch (err) {
      console.error('Error updating employment type:', err);
      setError('Failed to update employment type');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof EmploymentTypeData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const getEmploymentTypeBadgeClass = (type: EmploymentTypeData['employmentType']) => {
    switch (type) {
      case 'Job':
        return 'bg-orange-100 text-orange-800';
      case 'Founder':
        return 'bg-amber-100 text-amber-800';
      case 'Self Employed':
        return 'bg-orange-50 text-orange-700 border border-orange-200';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Employment Type</h2>
           <p className="text-xs text-gray-500 mt-2">
              <span className="font-semibold">Job:</span> Shows in Professional Details | <br />
              <span className="font-semibold"> Founder:</span> Shows in Start Up Details | <br />
              <span className="font-semibold"> Self Employed:</span> Shows in Self Employed Details
            </p>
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
              disabled={employmentTypes.length === 0 || loading}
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

      {/* Employment Type Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Employment Type Records</h3>
            <span className="text-sm text-gray-600">
              Total: {employmentTypes.length} alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading employment types...</p>
          </div>
        ) : employmentTypes.length === 0 ? (
          <div className="p-12 text-center">
            <Tag className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No employment type records found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add employment types</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Full Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employment Type</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {employmentTypes.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {editFormData.fullName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <select
                            value={editFormData.employmentType || ''}
                            onChange={(e) => handleEditFormChange('employmentType', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          >
                            <option value="">Select Type</option>
                            <option value="Job">Job</option>
                            <option value="Founder">Founder</option>
                            <option value="Self Employed">Self Employed</option>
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
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fullName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm">
                          {detail.employmentType ? (
                            <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getEmploymentTypeBadgeClass(detail.employmentType)}`}>
                              {detail.employmentType}
                            </span>
                          ) : (
                            <span className="text-gray-400">Not Set</span>
                          )}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            onClick={() => handleEditEmploymentType(detail)}
                            className="text-orange-600 hover:text-orange-900 inline-flex items-center gap-1"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                            Edit
                          </button>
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

export default EmploymentTypeContent;

