import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, FileText, Save, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface FileData {
  prnOrStudentId: string;
  blockNo: string;
  fileNo: string;
  createdAt?: string;
}

interface FileManagementContentProps {
  staffDepartment: string;
}

const FileManagementContent = ({ staffDepartment }: FileManagementContentProps) => {
  const [fileDetails, setFileDetails] = useState<FileData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<FileData | null>(null);

  const fetchFileDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const fileData: FileData[] = [];
      const validPRNs = new Set<string>();

      // Get all valid PRNs from currentStudents and alumni for this department
      const currentStudentsRef = collection(db, 'currentStudents');
      const currentStudentsSnapshot = await getDocs(currentStudentsRef);
      currentStudentsSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.department === staffDepartment) {
          validPRNs.add(data.prnOrStudentId);
        }
      });

      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.department === staffDepartment) {
          validPRNs.add(data.prnOrStudentId);
        }
      });

      // Fetch all student data from studentData collection
      const studentDataRef = collection(db, 'studentData');
      const studentDataSnapshot = await getDocs(studentDataRef);
      
      const existingFileDetails = new Map<string, FileData>();
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = doc.id;
        if (validPRNs.has(prnOrStudentId) && data.fileDetails) {
          const fileData = data.fileDetails;
          existingFileDetails.set(prnOrStudentId, {
            prnOrStudentId: prnOrStudentId,
            blockNo: fileData.blockNo || '',
            fileNo: fileData.fileNo || '',
              createdAt: doc.id,
            });
        }
      });

      // Create entries for all valid PRNs (with or without file details)
      validPRNs.forEach((prn) => {
        if (existingFileDetails.has(prn)) {
          fileData.push(existingFileDetails.get(prn)!);
          } else {
          // Include students/alumni without file details yet
            fileData.push({
            prnOrStudentId: prn,
              blockNo: '',
              fileNo: '',
            });
        }
      });

      setFileDetails(fileData);
    } catch (err) {
      console.error('Error fetching file details:', err);
      setError('Failed to fetch file details');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchFileDetails();
  }, [fetchFileDetails]);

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
          const processedDetails: FileData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const blockNo = String(row['Block No.'] || row['Block No'] || row['blockNo'] || row['Block'] || '').trim();
            const fileNo = String(row['File No.'] || row['File No'] || row['fileNo'] || row['File'] || '').trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            // Check if student/alumni exists in currentStudents or alumni
            const currentStudentsRef = collection(db, 'currentStudents');
            const currentStudentsSnapshot = await getDocs(currentStudentsRef);
            const alumniRef = collection(db, 'alumni');
            const alumniSnapshot = await getDocs(alumniRef);
            
            const studentExists = currentStudentsSnapshot.docs.some(
              d => d.id === prnOrStudentId || d.data().prnOrStudentId === prnOrStudentId
            );
            const alumniExists = alumniSnapshot.docs.some(
              d => d.id === prnOrStudentId || d.data().prnOrStudentId === prnOrStudentId
            );

            if (!studentExists && !alumniExists) {
              errors.push(`Row ${i + 2}: Student/Alumni with PRN ${prnOrStudentId} not found in current students or alumni`);
              continue;
            }

            processedDetails.push({
              prnOrStudentId,
              blockNo,
              fileNo,
            });
          }

          if (errors.length > 0) {
            setError(`Some rows had errors:\n${errors.join('\n')}`);
          }

          // Save to Firestore - separate collection
          let successCount = 0;
          for (const detail of processedDetails) {
            try {
              // Check if student/alumni exists
              const currentStudentsRef = collection(db, 'currentStudents');
              const currentStudentsSnapshot = await getDocs(currentStudentsRef);
                const alumniRef = collection(db, 'alumni');
                const alumniSnapshot = await getDocs(alumniRef);
              
              const studentExists = currentStudentsSnapshot.docs.some(
                d => d.id === detail.prnOrStudentId || d.data().prnOrStudentId === detail.prnOrStudentId
              );
              const alumniExists = alumniSnapshot.docs.some(
                d => d.id === detail.prnOrStudentId || d.data().prnOrStudentId === detail.prnOrStudentId
              );

              if (studentExists || alumniExists) {
                // Save to studentData collection with nested fileDetails
                const docRef = doc(db, 'studentData', detail.prnOrStudentId);
                await setDoc(docRef, {
                  prnOrStudentId: detail.prnOrStudentId,
                  fileDetails: {
                    blockNo: detail.blockNo || null,
                    fileNo: detail.fileNo || null,
                    updatedAt: new Date().toISOString(),
                  },
                  updatedAt: new Date().toISOString(),
                }, { merge: true });
                successCount++;
              } else {
                errors.push(`Student/Alumni with PRN ${detail.prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(`Error updating file details for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} file detail(s).`);
          }
          await fetchFileDetails();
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
          'Block No.': 'A-101',
          'File No.': 'F-2024-001',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Block No.': 'B-205',
          'File No.': 'F-2024-002',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'File Management');

      // Generate file name
      const fileName = 'student_file_management_template.xlsx';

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
      const exportData = fileDetails.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Block No.': detail.blockNo || '',
        'File No.': detail.fileNo || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'File Management');

      // Generate file name with timestamp
      const fileName = `student_file_management_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditFileDetail = (detail: FileData) => {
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

      // Check if student/alumni exists
      const currentStudentsRef = collection(db, 'currentStudents');
      const currentStudentsSnapshot = await getDocs(currentStudentsRef);
        const alumniRef = collection(db, 'alumni');
        const alumniSnapshot = await getDocs(alumniRef);
      
      const studentExists = currentStudentsSnapshot.docs.some(
        d => d.id === editFormData.prnOrStudentId || d.data().prnOrStudentId === editFormData.prnOrStudentId
      );
      const alumniExists = alumniSnapshot.docs.some(
        d => d.id === editFormData.prnOrStudentId || d.data().prnOrStudentId === editFormData.prnOrStudentId
      );

      if (!studentExists && !alumniExists) {
        setError('Student/Alumni not found');
        return;
      }

      // Save to studentData collection with nested fileDetails
      const docRef = doc(db, 'studentData', editFormData.prnOrStudentId);
      await setDoc(docRef, {
        prnOrStudentId: editFormData.prnOrStudentId,
        fileDetails: {
          blockNo: editFormData.blockNo || null,
          fileNo: editFormData.fileNo || null,
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      setSuccess('File details updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchFileDetails();
    } catch (err) {
      console.error('Error updating file details:', err);
      setError('Failed to update file details');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof FileData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteFileDetail = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete file details for PRN: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      
      // Delete fileDetails from studentData collection (remove nested field)
      const docRef = doc(db, 'studentData', prnOrStudentId);
        await setDoc(docRef, {
          fileDetails: null,
        updatedAt: new Date().toISOString(),
        }, { merge: true });
      
        setSuccess('File details deleted successfully');
        await fetchFileDetails();
    } catch (err) {
      console.error('Error deleting file details:', err);
      setError('Failed to delete file details');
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
            <h2 className="text-2xl font-bold text-gray-900">File Management</h2>
            <p className="text-sm text-gray-600 mt-1">Manage student file details for {staffDepartment} department</p>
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
              disabled={fileDetails.length === 0 || loading}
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

      {/* File Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">File Records</h3>
            <span className="text-sm text-gray-600">
              Total: {fileDetails.length} student(s)
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading file details...</p>
          </div>
        ) : fileDetails.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No file details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add file details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Block No.</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">File No.</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {fileDetails.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.blockNo || ''}
                            onChange={(e) => handleEditFormChange('blockNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Block No."
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.fileNo || ''}
                            onChange={(e) => handleEditFormChange('fileNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="File No."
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
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.blockNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fileNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditFileDetail(detail)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteFileDetail(detail.prnOrStudentId)}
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

export default FileManagementContent;
