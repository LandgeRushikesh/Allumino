import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, Save, Upload, Users, X } from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface StudentData {
  prnOrStudentId: string;
  fullName: string;
  aadharNo: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  caste: string;
  nationality: string;
  abcId: string;
  bloodGroup: string;
  address: string;
  district: string;
  state: string;
  pincode: string;
  department: string;
  createdAt?: string;
}

interface CurrentStudentsContentProps {
  staffDepartment: string;
}

const CurrentStudentsContent = ({ staffDepartment }: CurrentStudentsContentProps) => {
  const [students, setStudents] = useState<StudentData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<StudentData | null>(null);

  useEffect(() => {
    fetchCurrentStudents();
  }, []);

  const fetchCurrentStudents = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch current students
      const currentStudentsRef = collection(db, 'currentStudents');
      const currentStudentsSnapshot = await getDocs(currentStudentsRef);
      
      // Fetch alumni to check for duplicates
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
      const alumniPRNs = new Set(alumniSnapshot.docs.map(doc => doc.data().prnOrStudentId));

      const studentsData: StudentData[] = [];
      currentStudentsSnapshot.forEach((doc) => {
        const data = doc.data() as StudentData;
        // Only include if not in alumni
        if (!alumniPRNs.has(data.prnOrStudentId)) {
          studentsData.push({ ...data, createdAt: doc.id });
        }
      });

      setStudents(studentsData);
    } catch (err) {
      console.error('Error fetching current students:', err);
      setError('Failed to fetch current students');
    } finally {
      setLoading(false);
    }
  };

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
          const processedStudents: StudentData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const fullName = String(row['Name'] || row['Full Name'] || row['fullName'] || '').trim();
            const aadharNo = String(row['Aadhaar No.'] || row['Aadhaar No'] || row['Aadhar No.'] || row['Aadhar No'] || row['aadharNo'] || row['Aadhar'] || '').trim();
            const email = String(row['Email ID'] || row['Email id'] || row['Email'] || row['email'] || '').trim();
            const phoneNumber = String(row['Mobile No.'] || row['Mobile No'] || row['Phone No'] || row['Phone Number'] || row['phoneNumber'] || row['Phone'] || '').trim();
            // Handle Date of Birth - try multiple formats
            let dateOfBirth = String(row['Date of Birth'] || row['dateOfBirth'] || row['DOB'] || row['Date Of Birth'] || '').trim();
            // If it's in Excel date format (number), convert it
            if (dateOfBirth && !isNaN(Number(dateOfBirth)) && Number(dateOfBirth) > 25569) {
              // Excel date serial number (days since 1900-01-01)
              const excelDate = new Date((Number(dateOfBirth) - 25569) * 86400 * 1000);
              dateOfBirth = excelDate.toISOString().split('T')[0];
            }
            const gender = String(row['Gender'] || row['gender'] || '').trim();
            const caste = String(row['Caste'] || row['caste'] || '').trim();
            const nationality = String(row['Nationality'] || row['nationality'] || '').trim();
            const abcId = String(row['ABC ID'] || row['ABC ID'] || row['abcId'] || row['Abc Id'] || '').trim();
            const bloodGroup = String(row['Blood Group'] || row['Blood Group'] || row['bloodGroup'] || row['Blood'] || '').trim();
            const address = String(row['Address'] || row['address'] || '').trim();
            const district = String(row['District'] || row['district'] || '').trim();
            const state = String(row['State'] || row['state'] || '').trim();
            const pincode = String(row['Pincode'] || row['Pincode'] || row['pincode'] || row['Pin Code'] || '').trim();

            if (!prnOrStudentId || !fullName) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID or Name`);
              continue;
            }

            processedStudents.push({
              prnOrStudentId,
              fullName,
              aadharNo,
              email,
              phoneNumber,
              dateOfBirth,
              gender,
              caste,
              nationality,
              abcId,
              bloodGroup,
              address,
              district,
              state,
              pincode,
              department: staffDepartment, // Always set to staffDepartment
            });
          }

          if (errors.length > 0) {
            setError(`Some rows had errors:\n${errors.join('\n')}`);
          }

          // Check for alumni duplicates
          const alumniRef = collection(db, 'alumni');
          const alumniSnapshot = await getDocs(alumniRef);
          const alumniPRNs = new Set(alumniSnapshot.docs.map(doc => doc.data().prnOrStudentId));

          // Remove students that are in alumni
          const validStudents = processedStudents.filter(
            student => !alumniPRNs.has(student.prnOrStudentId)
          );

          // Save to Firestore
          for (const student of validStudents) {
            const docRef = doc(db, 'currentStudents', student.prnOrStudentId);
            await setDoc(docRef, {
              ...student,
              updatedAt: new Date().toISOString(),
            }, { merge: true });
          }

          setSuccess(`Successfully uploaded ${validStudents.length} current student(s). ${processedStudents.length - validStudents.length} were skipped (already in alumni).`);
          await fetchCurrentStudents();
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
      // Note: Department column is NOT included - it will be automatically set to staffDepartment during upload
      const templateData = [
        {
          'PRN/Student ID': 'PRN123456',
          'Name': 'John Doe',
          'Aadhaar No.': '1234-5678-9012',
          'Email ID': 'john.doe@example.com',
          'Mobile No.': '+1234567890',
          'Date of Birth': '2000-01-15',
          'Gender': 'Male',
          'Caste': 'General',
          'Nationality': 'Indian',
          'ABC ID': 'ABC123456',
          'Blood Group': 'O+',
          'Address': '123 Main Street',
          'District': 'Mumbai',
          'State': 'Maharashtra',
          'Pincode': '400001',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Name': 'Jane Smith',
          'Aadhaar No.': '2345-6789-0123',
          'Email ID': 'jane.smith@example.com',
          'Mobile No.': '+1234567891',
          'Date of Birth': '2001-05-20',
          'Gender': 'Female',
          'Caste': 'OBC',
          'Nationality': 'Indian',
          'ABC ID': 'ABC123457',
          'Blood Group': 'A+',
          'Address': '456 Oak Avenue',
          'District': 'Pune',
          'State': 'Maharashtra',
          'Pincode': '411001',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Current Students');

      // Generate file name
      const fileName = 'current_students_template.xlsx';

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
      const exportData = students.map(student => {
        return {
          'PRN/Student ID': student.prnOrStudentId,
          'Name': student.fullName,
          'Aadhaar No.': student.aadharNo || '',
          'Email ID': student.email || '',
          'Mobile No.': student.phoneNumber || '',
          'Date of Birth': student.dateOfBirth || '',
          'Gender': student.gender || '',
          'Caste': student.caste || '',
          'Nationality': student.nationality || '',
          'ABC ID': student.abcId || '',
          'Blood Group': student.bloodGroup || '',
          'Address': student.address || '',
          'District': student.district || '',
          'State': student.state || '',
          'Pincode': student.pincode || '',
          'Department': student.department || '',
        };
      });

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Current Students');

      // Generate file name with timestamp
      const fileName = `current_students_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditStudent = (student: StudentData) => {
    setEditingId(student.prnOrStudentId);
    setEditFormData({ ...student });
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
      
      const dataToSave = {
        ...editFormData,
        department: staffDepartment, // Always set to staffDepartment
        updatedAt: new Date().toISOString(),
      };
      
      const docRef = doc(db, 'currentStudents', editFormData.prnOrStudentId);
      await setDoc(docRef, dataToSave, { merge: true });

      setSuccess('Student updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchCurrentStudents();
    } catch (err) {
      console.error('Error updating student:', err);
      setError('Failed to update student');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof StudentData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleDeleteStudent = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete student with PRN/ID: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      const docRef = doc(db, 'currentStudents', prnOrStudentId);
      await deleteDoc(docRef);
      setSuccess('Student deleted successfully');
      await fetchCurrentStudents();
    } catch (err) {
      console.error('Error deleting student:', err);
      setError('Failed to delete student');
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
            <h2 className="text-2xl font-bold text-gray-900">Current Students</h2>
            <p className="text-sm text-gray-600 mt-1">Manage current student records by batch</p>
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
              disabled={students.length === 0 || loading}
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

      {/* Students Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Student Records</h3>
            <span className="text-sm text-gray-600">
              Total: {students.length} student(s)
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading students...</p>
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No current students found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add students</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Aadhaar No.</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email ID</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mobile No.</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date of Birth</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gender</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Caste</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nationality</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ABC ID</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Blood Group</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Address</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">District</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">State</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Pincode</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {students.map((student) => (
                  <tr key={student.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === student.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.fullName}
                            onChange={(e) => handleEditFormChange('fullName', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.aadharNo || ''}
                            onChange={(e) => handleEditFormChange('aadharNo', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Aadhaar No."
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="email"
                            value={editFormData.email || ''}
                            onChange={(e) => handleEditFormChange('email', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Email ID"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="tel"
                            value={editFormData.phoneNumber || ''}
                            onChange={(e) => handleEditFormChange('phoneNumber', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Mobile No."
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="date"
                            value={editFormData.dateOfBirth ? editFormData.dateOfBirth.split('T')[0] : ''}
                            onChange={(e) => handleEditFormChange('dateOfBirth', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <select
                            value={editFormData.gender || ''}
                            onChange={(e) => handleEditFormChange('gender', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          >
                            <option value="">Select</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.caste || ''}
                            onChange={(e) => handleEditFormChange('caste', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Caste"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.nationality || ''}
                            onChange={(e) => handleEditFormChange('nationality', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Nationality"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.abcId || ''}
                            onChange={(e) => handleEditFormChange('abcId', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="ABC ID"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <select
                            value={editFormData.bloodGroup || ''}
                            onChange={(e) => handleEditFormChange('bloodGroup', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                          >
                            <option value="">Select</option>
                            <option value="A+">A+</option>
                            <option value="A-">A-</option>
                            <option value="B+">B+</option>
                            <option value="B-">B-</option>
                            <option value="AB+">AB+</option>
                            <option value="AB-">AB-</option>
                            <option value="O+">O+</option>
                            <option value="O-">O-</option>
                          </select>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.address || ''}
                            onChange={(e) => handleEditFormChange('address', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Address"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.district || ''}
                            onChange={(e) => handleEditFormChange('district', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="District"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.state || ''}
                            onChange={(e) => handleEditFormChange('state', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="State"
                          />
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <input
                            type="text"
                            value={editFormData.pincode || ''}
                            onChange={(e) => handleEditFormChange('pincode', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                            placeholder="Pincode"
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
                          {student.prnOrStudentId}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                          {student.fullName}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.aadharNo || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.email || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.phoneNumber || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.dateOfBirth ? (student.dateOfBirth.includes('T') ? student.dateOfBirth.split('T')[0] : student.dateOfBirth) : '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.gender || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.caste || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.nationality || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.abcId || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.bloodGroup || '-'}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-600 max-w-xs truncate" title={student.address || ''}>
                          {student.address || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.district || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.state || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {student.pincode || '-'}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditStudent(student)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteStudent(student.prnOrStudentId)}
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

export default CurrentStudentsContent;


