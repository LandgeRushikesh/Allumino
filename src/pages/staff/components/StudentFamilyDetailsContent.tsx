import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, Save, Upload, Users, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface FamilyData {
  prnOrStudentId: string;
  familyIncome: string;
  fatherName: string;
  fatherMobileNo: string;
  fatherOccupation: string;
  fatherAadhaarNo: string;
  motherName: string;
  motherMobileNo: string;
  motherOccupation: string;
  motherAadhaarNo: string;
  fatherQualification: string;
  motherQualification: string;
  createdAt?: string;
}

interface StudentFamilyDetailsContentProps {
  staffDepartment: string;
}

const StudentFamilyDetailsContent = ({ staffDepartment }: StudentFamilyDetailsContentProps) => {
  const [familyDetails, setFamilyDetails] = useState<FamilyData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<FamilyData | null>(null);

  const fetchFamilyDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const familyData: FamilyData[] = [];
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
      
      const existingFamilyDetails = new Map<string, FamilyData>();
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = doc.id;
        if (validPRNs.has(prnOrStudentId) && data.familyDetails) {
          const familyData = data.familyDetails;
          existingFamilyDetails.set(prnOrStudentId, {
            prnOrStudentId: prnOrStudentId,
            familyIncome: familyData.familyIncome || '',
            fatherName: familyData.fatherName || '',
            fatherMobileNo: familyData.fatherMobileNo || '',
            fatherOccupation: familyData.fatherOccupation || '',
            fatherAadhaarNo: familyData.fatherAadhaarNo || '',
            motherName: familyData.motherName || '',
            motherMobileNo: familyData.motherMobileNo || '',
            motherOccupation: familyData.motherOccupation || '',
            motherAadhaarNo: familyData.motherAadhaarNo || '',
            fatherQualification: familyData.fatherQualification || '',
            motherQualification: familyData.motherQualification || '',
              createdAt: doc.id,
            });
        }
      });

      // Create entries for all valid PRNs (with or without family details)
      validPRNs.forEach((prn) => {
        if (existingFamilyDetails.has(prn)) {
          familyData.push(existingFamilyDetails.get(prn)!);
          } else {
          // Include students/alumni without family details yet
            familyData.push({
            prnOrStudentId: prn,
              familyIncome: '',
              fatherName: '',
              fatherMobileNo: '',
              fatherOccupation: '',
              fatherAadhaarNo: '',
              motherName: '',
              motherMobileNo: '',
              motherOccupation: '',
              motherAadhaarNo: '',
              fatherQualification: '',
              motherQualification: '',
            });
        }
      });

      setFamilyDetails(familyData);
    } catch (err) {
      console.error('Error fetching family details:', err);
      setError('Failed to fetch family details');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchFamilyDetails();
  }, [fetchFamilyDetails]);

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
          const processedDetails: FamilyData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const familyIncome = String(row['Family Income'] || row['familyIncome'] || row['Family Income'] || '').trim();
            const fatherName = String(row['Father Name'] || row['fatherName'] || row['Father'] || '').trim();
            const fatherMobileNo = String(row['Father Mobile No.'] || row['Father Mobile No'] || row['fatherMobileNo'] || row['Father Mobile'] || '').trim();
            const fatherOccupation = String(row['Father Occupation'] || row['fatherOccupation'] || '').trim();
            const fatherAadhaarNo = String(row['Father Aadhaar No.'] || row['Father Aadhaar No'] || row['fatherAadhaarNo'] || row['Father Aadhaar'] || '').trim();
            const motherName = String(row['Mother Name'] || row['motherName'] || row['Mother'] || '').trim();
            const motherMobileNo = String(row['Mother Mobile No.'] || row['Mother Mobile No'] || row['motherMobileNo'] || row['Mother Mobile'] || '').trim();
            const motherOccupation = String(row['Mother Occupation'] || row['motherOccupation'] || '').trim();
            const motherAadhaarNo = String(row['Mother Aadhaar No.'] || row['Mother Aadhaar No'] || row['motherAadhaarNo'] || row['Mother Aadhaar'] || '').trim();
            const fatherQualification = String(row['Father Qualification'] || row['fatherQualification'] || '').trim();
            const motherQualification = String(row['Mother Qualification'] || row['motherQualification'] || '').trim();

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
              familyIncome,
              fatherName,
              fatherMobileNo,
              fatherOccupation,
              fatherAadhaarNo,
              motherName,
              motherMobileNo,
              motherOccupation,
              motherAadhaarNo,
              fatherQualification,
              motherQualification,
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
                // Save to studentData collection with nested familyDetails
                const docRef = doc(db, 'studentData', detail.prnOrStudentId);
                await setDoc(docRef, {
                  prnOrStudentId: detail.prnOrStudentId,
                  familyDetails: {
                    familyIncome: detail.familyIncome || null,
                    fatherName: detail.fatherName || null,
                    fatherMobileNo: detail.fatherMobileNo || null,
                    fatherOccupation: detail.fatherOccupation || null,
                    fatherAadhaarNo: detail.fatherAadhaarNo || null,
                    motherName: detail.motherName || null,
                    motherMobileNo: detail.motherMobileNo || null,
                    motherOccupation: detail.motherOccupation || null,
                    motherAadhaarNo: detail.motherAadhaarNo || null,
                    fatherQualification: detail.fatherQualification || null,
                    motherQualification: detail.motherQualification || null,
                    updatedAt: new Date().toISOString(),
                  },
                  updatedAt: new Date().toISOString(),
                }, { merge: true });
                successCount++;
              } else {
                errors.push(`Student/Alumni with PRN ${detail.prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(`Error updating family details for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} family detail(s).`);
          }
          await fetchFamilyDetails();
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
          'Family Income': '500000',
          'Father Name': 'John Doe Sr.',
          'Father Mobile No.': '+1234567890',
          'Father Occupation': 'Engineer',
          'Father Aadhaar No.': '1111-2222-3333',
          'Mother Name': 'Jane Doe',
          'Mother Mobile No.': '+1234567891',
          'Mother Occupation': 'Teacher',
          'Mother Aadhaar No.': '4444-5555-6666',
          'Father Qualification': 'BE',
          'Mother Qualification': 'B.Ed',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Family Income': '300000',
          'Father Name': 'Robert Smith',
          'Father Mobile No.': '+1234567892',
          'Father Occupation': 'Farmer',
          'Father Aadhaar No.': '7777-8888-9999',
          'Mother Name': 'Mary Smith',
          'Mother Mobile No.': '+1234567893',
          'Mother Occupation': 'Housewife',
          'Mother Aadhaar No.': '1010-1111-1212',
          'Father Qualification': '12th',
          'Mother Qualification': '10th',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Family Details');

      // Generate file name
      const fileName = 'student_family_details_template.xlsx';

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
      const exportData = familyDetails.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Family Income': detail.familyIncome || '',
        'Father Name': detail.fatherName || '',
        'Father Mobile No.': detail.fatherMobileNo || '',
        'Father Occupation': detail.fatherOccupation || '',
        'Father Aadhaar No.': detail.fatherAadhaarNo || '',
        'Mother Name': detail.motherName || '',
        'Mother Mobile No.': detail.motherMobileNo || '',
        'Mother Occupation': detail.motherOccupation || '',
        'Mother Aadhaar No.': detail.motherAadhaarNo || '',
        'Father Qualification': detail.fatherQualification || '',
        'Mother Qualification': detail.motherQualification || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Family Details');

      // Generate file name with timestamp
      const fileName = `student_family_details_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditFamilyDetail = (detail: FamilyData) => {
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

      // Save to studentData collection with nested familyDetails
      const docRef = doc(db, 'studentData', editFormData.prnOrStudentId);
      await setDoc(docRef, {
        prnOrStudentId: editFormData.prnOrStudentId,
        familyDetails: {
          familyIncome: editFormData.familyIncome || null,
          fatherName: editFormData.fatherName || null,
          fatherMobileNo: editFormData.fatherMobileNo || null,
          fatherOccupation: editFormData.fatherOccupation || null,
          fatherAadhaarNo: editFormData.fatherAadhaarNo || null,
          motherName: editFormData.motherName || null,
          motherMobileNo: editFormData.motherMobileNo || null,
          motherOccupation: editFormData.motherOccupation || null,
          motherAadhaarNo: editFormData.motherAadhaarNo || null,
          fatherQualification: editFormData.fatherQualification || null,
          motherQualification: editFormData.motherQualification || null,
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      setSuccess('Family details updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchFamilyDetails();
    } catch (err) {
      console.error('Error updating family details:', err);
      setError('Failed to update family details');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof FamilyData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteFamilyDetail = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete family details for PRN: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      
      // Delete familyDetails from studentData collection (remove nested field)
      const docRef = doc(db, 'studentData', prnOrStudentId);
        await setDoc(docRef, {
          familyDetails: null,
        updatedAt: new Date().toISOString(),
        }, { merge: true });
      
        setSuccess('Family details deleted successfully');
        await fetchFamilyDetails();
    } catch (err) {
      console.error('Error deleting family details:', err);
      setError('Failed to delete family details');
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
            <h2 className="text-2xl font-bold text-gray-900">Student Family Details</h2>
            <p className="text-sm text-gray-600 mt-1">Manage student family details for {staffDepartment} department</p>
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
              disabled={familyDetails.length === 0 || loading}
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

      {/* Family Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Family Records</h3>
            <span className="text-sm text-gray-600">
              Total: {familyDetails.length} student(s)
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading family details...</p>
          </div>
        ) : familyDetails.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No family details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add family details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Family Income</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Father Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Father Mobile</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Father Occupation</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Father Aadhaar</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Father Qualification</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mother Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mother Mobile</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mother Occupation</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mother Aadhaar</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mother Qualification</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {familyDetails.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === detail.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.familyIncome || ''}
                            onChange={(e) => handleEditFormChange('familyIncome', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Family Income"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.fatherName || ''}
                            onChange={(e) => handleEditFormChange('fatherName', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Father Name"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="tel"
                            value={editFormData.fatherMobileNo || ''}
                            onChange={(e) => handleEditFormChange('fatherMobileNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Father Mobile"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.fatherOccupation || ''}
                            onChange={(e) => handleEditFormChange('fatherOccupation', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Father Occupation"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.fatherAadhaarNo || ''}
                            onChange={(e) => handleEditFormChange('fatherAadhaarNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Father Aadhaar"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.fatherQualification || ''}
                            onChange={(e) => handleEditFormChange('fatherQualification', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Father Qualification"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.motherName || ''}
                            onChange={(e) => handleEditFormChange('motherName', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Mother Name"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="tel"
                            value={editFormData.motherMobileNo || ''}
                            onChange={(e) => handleEditFormChange('motherMobileNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Mother Mobile"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.motherOccupation || ''}
                            onChange={(e) => handleEditFormChange('motherOccupation', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Mother Occupation"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.motherAadhaarNo || ''}
                            onChange={(e) => handleEditFormChange('motherAadhaarNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Mother Aadhaar"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.motherQualification || ''}
                            onChange={(e) => handleEditFormChange('motherQualification', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Mother Qualification"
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
                          {detail.familyIncome || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fatherName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fatherMobileNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fatherOccupation || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fatherAadhaarNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.fatherQualification || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.motherName || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.motherMobileNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.motherOccupation || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.motherAadhaarNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {detail.motherQualification || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditFamilyDetail(detail)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteFamilyDetail(detail.prnOrStudentId)}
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

export default StudentFamilyDetailsContent;
