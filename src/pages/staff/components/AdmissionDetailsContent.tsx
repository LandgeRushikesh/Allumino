import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, FileText, Save, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface AdmissionData {
  prnOrStudentId: string;
  enrolmentId: string;
  meriteNo: string;
  admissionType: string;
  counselingRank: string;
  admissionDate: string;
  createdAt?: string;
}

interface AdmissionDetailsContentProps {
  staffDepartment: string;
}

const AdmissionDetailsContent = ({ staffDepartment }: AdmissionDetailsContentProps) => {
  const [admissionDetails, setAdmissionDetails] = useState<AdmissionData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<AdmissionData | null>(null);

  const fetchAdmissionDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const admissionData: AdmissionData[] = [];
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
      
      const existingAdmissionDetails = new Map<string, AdmissionData>();
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = doc.id;
        if (validPRNs.has(prnOrStudentId) && data.admissionDetails) {
          const admissionData = data.admissionDetails;
          existingAdmissionDetails.set(prnOrStudentId, {
            prnOrStudentId: prnOrStudentId,
            enrolmentId: admissionData.enrolmentId || '',
            meriteNo: admissionData.meriteNo || '',
            admissionType: admissionData.admissionType || '',
            counselingRank: admissionData.counselingRank || '',
            admissionDate: admissionData.admissionDate || '',
              createdAt: doc.id,
            });
        }
      });

      // Create entries for all valid PRNs (with or without admission details)
      validPRNs.forEach((prn) => {
        if (existingAdmissionDetails.has(prn)) {
          admissionData.push(existingAdmissionDetails.get(prn)!);
          } else {
          // Include students/alumni without admission details yet
            admissionData.push({
            prnOrStudentId: prn,
              enrolmentId: '',
              meriteNo: '',
              admissionType: '',
              counselingRank: '',
              admissionDate: '',
            });
        }
      });

      setAdmissionDetails(admissionData);
    } catch (err) {
      console.error('Error fetching admission details:', err);
      setError('Failed to fetch admission details');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchAdmissionDetails();
  }, [fetchAdmissionDetails]);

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
          const processedDetails: AdmissionData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['PRN No.'] || row['PRN No'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const enrolmentId = String(row['Enrolment Id'] || row['Enrolment ID'] || row['Enrolment Id'] || row['enrolmentId'] || row['Enrolment'] || '').trim();
            const meriteNo = String(row['Merite No.'] || row['Merite No'] || row['Merit No.'] || row['Merit No'] || row['meriteNo'] || row['Merite'] || row['Rank'] || '').trim();
            const admissionType = String(row['Admission Type'] || row['admissionType'] || row['Type'] || '').trim();
            const counselingRank = String(row['Counseling Rank'] || row['Counseling Rank'] || row['counselingRank'] || row['College Rank'] || row['College rank'] || '').trim();
            let admissionDate = String(row['Admission Date'] || row['admissionDate'] || row['Date'] || '').trim();
            
            // Handle Excel date format conversion
            if (admissionDate && !isNaN(Number(admissionDate)) && Number(admissionDate) > 25569) {
              const excelDate = new Date((Number(admissionDate) - 25569) * 86400 * 1000);
              admissionDate = excelDate.toISOString().split('T')[0];
            }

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
              enrolmentId,
              meriteNo,
              admissionType,
              counselingRank,
              admissionDate,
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
                // Save to studentData collection with nested admissionDetails
                const docRef = doc(db, 'studentData', detail.prnOrStudentId);
                await setDoc(docRef, {
                  prnOrStudentId: detail.prnOrStudentId,
                  admissionDetails: {
                    enrolmentId: detail.enrolmentId || null,
                    meriteNo: detail.meriteNo || null,
                    admissionType: detail.admissionType || null,
                    counselingRank: detail.counselingRank || null,
                    admissionDate: detail.admissionDate || null,
                    updatedAt: new Date().toISOString(),
                  },
                  updatedAt: new Date().toISOString(),
                }, { merge: true });
                successCount++;
              } else {
                errors.push(`Student/Alumni with PRN ${detail.prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(`Error updating admission details for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} admission detail(s).`);
          }
          await fetchAdmissionDetails();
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
          'Enrolment Id': 'ENR2024001',
          'Merite No.': '1250',
          'Admission Type': 'Management',
          'Counseling Rank': '850',
          'Admission Date': '2024-07-15',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Enrolment Id': 'ENR2024002',
          'Merite No.': '2100',
          'Admission Type': 'TFWS',
          'Counseling Rank': '1200',
          'Admission Date': '2024-07-20',
        },
        {
          'PRN/Student ID': 'PRN123458',
          'Enrolment Id': 'ENR2024003',
          'Merite No.': '3500',
          'Admission Type': 'Govt Quota',
          'Counseling Rank': '2500',
          'Admission Date': '2024-07-25',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Admission Details');

      // Generate file name
      const fileName = 'student_admission_details_template.xlsx';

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
      const exportData = admissionDetails.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Enrolment Id': detail.enrolmentId || '',
        'Merite No.': detail.meriteNo || '',
        'Admission Type': detail.admissionType || '',
        'Counseling Rank': detail.counselingRank || '',
        'Admission Date': detail.admissionDate || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Admission Details');

      // Generate file name with timestamp
      const fileName = `student_admission_details_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditAdmissionDetail = (detail: AdmissionData) => {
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

      // Save to studentData collection with nested admissionDetails
      const docRef = doc(db, 'studentData', editFormData.prnOrStudentId);
      await setDoc(docRef, {
        prnOrStudentId: editFormData.prnOrStudentId,
        admissionDetails: {
          enrolmentId: editFormData.enrolmentId || null,
          meriteNo: editFormData.meriteNo || null,
          admissionType: editFormData.admissionType || null,
          counselingRank: editFormData.counselingRank || null,
          admissionDate: editFormData.admissionDate || null,
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      setSuccess('Admission details updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchAdmissionDetails();
    } catch (err) {
      console.error('Error updating admission details:', err);
      setError('Failed to update admission details');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof AdmissionData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteAdmissionDetail = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete admission details for PRN: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      
      // Delete admissionDetails from studentData collection (remove nested field)
      const docRef = doc(db, 'studentData', prnOrStudentId);
        await setDoc(docRef, {
          admissionDetails: null,
        updatedAt: new Date().toISOString(),
        }, { merge: true });
      
        setSuccess('Admission details deleted successfully');
        await fetchAdmissionDetails();
    } catch (err) {
      console.error('Error deleting admission details:', err);
      setError('Failed to delete admission details');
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
            <h2 className="text-2xl font-bold text-gray-900">Admission Details</h2>
            <p className="text-sm text-gray-600 mt-1">Manage student admission details for {staffDepartment} department</p>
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
              disabled={admissionDetails.length === 0 || loading}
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

      {/* Admission Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Admission Records</h3>
            <span className="text-sm text-gray-600">
              Total: {admissionDetails.length} student(s)/alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading admission details...</p>
          </div>
        ) : admissionDetails.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No admission details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add admission details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Enrolment Id</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Merite No. (Rank)</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Admission Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Counseling Rank</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Admission Date</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {admissionDetails.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.enrolmentId || ''}
                            onChange={(e) => handleEditFormChange('enrolmentId', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Enrolment Id"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.meriteNo || ''}
                            onChange={(e) => handleEditFormChange('meriteNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Merite No."
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <select
                            value={editFormData.admissionType || ''}
                            onChange={(e) => handleEditFormChange('admissionType', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          >
                            <option value="">Select</option>
                            <option value="Management">Management</option>
                            <option value="TFWS">TFWS</option>
                            <option value="Govt Quota">Govt Quota</option>
                          </select>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.counselingRank || ''}
                            onChange={(e) => handleEditFormChange('counselingRank', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Counseling Rank"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="date"
                            value={editFormData.admissionDate ? editFormData.admissionDate.split('T')[0] : ''}
                            onChange={(e) => handleEditFormChange('admissionDate', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Admission Date"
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
                          {detail.enrolmentId || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.meriteNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm">
                          {detail.admissionType ? (
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              detail.admissionType === 'Management' ? 'bg-orange-100 text-orange-800' :
                              detail.admissionType === 'TFWS' ? 'bg-amber-100 text-amber-800' :
                              'bg-orange-50 text-orange-700 border border-orange-200'
                            }`}>
                              {detail.admissionType}
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.counselingRank || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.admissionDate ? (detail.admissionDate.includes('T') ? detail.admissionDate.split('T')[0] : detail.admissionDate) : '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditAdmissionDetail(detail)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteAdmissionDetail(detail.prnOrStudentId)}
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

export default AdmissionDetailsContent;
