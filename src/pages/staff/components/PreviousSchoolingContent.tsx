import * as XLSX from 'xlsx';

import { Download, FileDown, School, Trash2, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface PreviousSchoolingData {
  prnOrStudentId: string;
  // SSC Fields
  sscSchoolName: string;
  sscSchoolAddress: string;
  sscSchoolPinCode: string;
  sscSchoolContactNumber: string;
  sscSchoolWebsite: string;
  sscBoardName: string;
  sscSeatNumber: string;
  sscYearOfAdmission: string;
  sscYearOfPassing: string;
  sscPercentage: string;
  sscCertificateNumber: string;
  sscUniversityName: string;
  // HSC/Diploma Fields
  hscDiplomaSchoolName: string;
  hscDiplomaSchoolAddress: string;
  hscDiplomaSchoolPinCode: string;
  hscDiplomaSchoolContactNumber: string;
  hscDiplomaSchoolWebsite: string;
  hscDiplomaUniversityName: string;
  hscDiplomaStream: string;
  hscDiplomaSeatNumber: string;
  hscDiplomaYearOfAdmission: string;
  hscDiplomaYearOfPassing: string;
  hscDiplomaPercentage: string;
  createdAt?: string;
}

interface PreviousSchoolingContentProps {
  staffDepartment: string;
}

const PreviousSchoolingContent = ({ staffDepartment }: PreviousSchoolingContentProps) => {
  const [previousSchooling, setPreviousSchooling] = useState<PreviousSchoolingData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const fetchPreviousSchooling = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const schoolingData: PreviousSchoolingData[] = [];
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
      
      const existingPreviousSchooling = new Map<string, PreviousSchoolingData>();
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = doc.id;
        if (validPRNs.has(prnOrStudentId) && data.previousSchooling) {
          const schoolingData = data.previousSchooling;
          existingPreviousSchooling.set(prnOrStudentId, {
            prnOrStudentId: prnOrStudentId,
            sscSchoolName: schoolingData.sscSchoolName || '',
            sscSchoolAddress: schoolingData.sscSchoolAddress || '',
            sscSchoolPinCode: schoolingData.sscSchoolPinCode || '',
            sscSchoolContactNumber: schoolingData.sscSchoolContactNumber || '',
            sscSchoolWebsite: schoolingData.sscSchoolWebsite || '',
            sscBoardName: schoolingData.sscBoardName || '',
            sscSeatNumber: schoolingData.sscSeatNumber || '',
            sscYearOfAdmission: schoolingData.sscYearOfAdmission || '',
            sscYearOfPassing: schoolingData.sscYearOfPassing || '',
            sscPercentage: schoolingData.sscPercentage || '',
            sscCertificateNumber: schoolingData.sscCertificateNumber || '',
            sscUniversityName: schoolingData.sscUniversityName || '',
            hscDiplomaSchoolName: schoolingData.hscDiplomaSchoolName || '',
            hscDiplomaSchoolAddress: schoolingData.hscDiplomaSchoolAddress || '',
            hscDiplomaSchoolPinCode: schoolingData.hscDiplomaSchoolPinCode || '',
            hscDiplomaSchoolContactNumber: schoolingData.hscDiplomaSchoolContactNumber || '',
            hscDiplomaSchoolWebsite: schoolingData.hscDiplomaSchoolWebsite || '',
            hscDiplomaUniversityName: schoolingData.hscDiplomaUniversityName || '',
            hscDiplomaStream: schoolingData.hscDiplomaStream || '',
            hscDiplomaSeatNumber: schoolingData.hscDiplomaSeatNumber || '',
            hscDiplomaYearOfAdmission: schoolingData.hscDiplomaYearOfAdmission || '',
            hscDiplomaYearOfPassing: schoolingData.hscDiplomaYearOfPassing || '',
            hscDiplomaPercentage: schoolingData.hscDiplomaPercentage || '',
              createdAt: doc.id,
            });
        }
      });

      // Create entries for all valid PRNs (with or without previous schooling)
      validPRNs.forEach((prn) => {
        if (existingPreviousSchooling.has(prn)) {
          schoolingData.push(existingPreviousSchooling.get(prn)!);
          } else {
          // Include students/alumni without previous schooling yet
            schoolingData.push({
            prnOrStudentId: prn,
              sscSchoolName: '',
              sscSchoolAddress: '',
              sscSchoolPinCode: '',
              sscSchoolContactNumber: '',
              sscSchoolWebsite: '',
              sscBoardName: '',
              sscSeatNumber: '',
              sscYearOfAdmission: '',
              sscYearOfPassing: '',
              sscPercentage: '',
              sscCertificateNumber: '',
              sscUniversityName: '',
              hscDiplomaSchoolName: '',
              hscDiplomaSchoolAddress: '',
              hscDiplomaSchoolPinCode: '',
              hscDiplomaSchoolContactNumber: '',
              hscDiplomaSchoolWebsite: '',
              hscDiplomaUniversityName: '',
              hscDiplomaStream: '',
              hscDiplomaSeatNumber: '',
              hscDiplomaYearOfAdmission: '',
              hscDiplomaYearOfPassing: '',
              hscDiplomaPercentage: '',
            });
        }
      });

      setPreviousSchooling(schoolingData);
    } catch (err) {
      console.error('Error fetching previous schooling:', err);
      setError('Failed to fetch previous schooling');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchPreviousSchooling();
  }, [fetchPreviousSchooling]);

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

          const processedDetails: PreviousSchoolingData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['PRN No.'] || row['PRN No'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            
            // SSC Fields
            const sscSchoolName = String(row['Name of SSC School'] || row['SSC School Name'] || row['sscSchoolName'] || '').trim();
            const sscSchoolAddress = String(row['Address of SSC School'] || row['SSC School Address'] || row['sscSchoolAddress'] || '').trim();
            const sscSchoolPinCode = String(row['Pin Code of SSC School'] || row['SSC School Pin Code'] || row['sscSchoolPinCode'] || '').trim();
            const sscSchoolContactNumber = String(row['Contact Number of SSC School'] || row['SSC School Contact Number'] || row['sscSchoolContactNumber'] || '').trim();
            const sscSchoolWebsite = String(row['Website of SSC School'] || row['SSC School Website'] || row['sscSchoolWebsite'] || '').trim();
            const sscBoardName = String(row['Board Name'] || row['SSC Board Name'] || row['sscBoardName'] || '').trim();
            const sscSeatNumber = String(row['SSC Seat Number'] || row['SSC Roll Number'] || row['sscSeatNumber'] || row['Seat Number'] || '').trim();
            const sscYearOfAdmission = String(row['SSC Year of Admission'] || row['sscYearOfAdmission'] || '').trim();
            const sscYearOfPassing = String(row['SSC Year of Passing'] || row['sscYearOfPassing'] || '').trim();
            const sscPercentage = String(row['SSC Percentage'] || row['SSC Grade'] || row['SSC CGPA'] || row['sscPercentage'] || '').trim();
            const sscCertificateNumber = String(row['SSC Certificate Number'] || row['sscCertificateNumber'] || '').trim();
            const sscUniversityName = String(row['SSC University Name'] || row['sscUniversityName'] || '').trim();
            
            // HSC/Diploma Fields
            const hscDiplomaSchoolName = String(row['Name of HSC School / Diploma College'] || row['HSC School Name'] || row['Diploma College Name'] || row['hscDiplomaSchoolName'] || '').trim();
            const hscDiplomaSchoolAddress = String(row['Address of HSC School / Diploma College'] || row['HSC School Address'] || row['Diploma College Address'] || row['hscDiplomaSchoolAddress'] || '').trim();
            const hscDiplomaSchoolPinCode = String(row['Pin Code of HSC School / Diploma College'] || row['HSC School Pin Code'] || row['Diploma College Pin Code'] || row['hscDiplomaSchoolPinCode'] || '').trim();
            const hscDiplomaSchoolContactNumber = String(row['Contact Number of HSC School / Diploma College'] || row['HSC School Contact Number'] || row['Diploma College Contact Number'] || row['hscDiplomaSchoolContactNumber'] || '').trim();
            const hscDiplomaSchoolWebsite = String(row['Website of HSC School / Diploma College'] || row['HSC School Website'] || row['Diploma College Website'] || row['hscDiplomaSchoolWebsite'] || '').trim();
            const hscDiplomaUniversityName = String(row['HSC University Name'] || row['Diploma University Name'] || row['hscDiplomaUniversityName'] || '').trim();
            const hscDiplomaStream = String(row['Stream'] || row['Diploma Branch'] || row['hscDiplomaStream'] || '').trim();
            const hscDiplomaSeatNumber = String(row['HSC Seat Number'] || row['HSC Roll Number'] || row['Diploma Seat Number'] || row['hscDiplomaSeatNumber'] || '').trim();
            const hscDiplomaYearOfAdmission = String(row['HSC Year of Admission'] || row['Diploma Year of Admission'] || row['hscDiplomaYearOfAdmission'] || '').trim();
            const hscDiplomaYearOfPassing = String(row['HSC Year of Passing'] || row['Diploma Year of Passing'] || row['hscDiplomaYearOfPassing'] || '').trim();
            const hscDiplomaPercentage = String(row['HSC Percentage'] || row['HSC Grade'] || row['Diploma Percentage'] || row['hscDiplomaPercentage'] || '').trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            // Check if student/alumni exists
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
              errors.push(`Row ${i + 2}: Student/Alumni with PRN ${prnOrStudentId} not found`);
              continue;
            }

            processedDetails.push({
              prnOrStudentId,
              sscSchoolName,
              sscSchoolAddress,
              sscSchoolPinCode,
              sscSchoolContactNumber,
              sscSchoolWebsite,
              sscBoardName,
              sscSeatNumber,
              sscYearOfAdmission,
              sscYearOfPassing,
              sscPercentage,
              sscCertificateNumber,
              sscUniversityName,
              hscDiplomaSchoolName,
              hscDiplomaSchoolAddress,
              hscDiplomaSchoolPinCode,
              hscDiplomaSchoolContactNumber,
              hscDiplomaSchoolWebsite,
              hscDiplomaUniversityName,
              hscDiplomaStream,
              hscDiplomaSeatNumber,
              hscDiplomaYearOfAdmission,
              hscDiplomaYearOfPassing,
              hscDiplomaPercentage,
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
                // Save to studentData collection with nested previousSchooling
                const docRef = doc(db, 'studentData', detail.prnOrStudentId);
                await setDoc(docRef, {
                  prnOrStudentId: detail.prnOrStudentId,
                  previousSchooling: {
                    sscSchoolName: detail.sscSchoolName || null,
                    sscSchoolAddress: detail.sscSchoolAddress || null,
                    sscSchoolPinCode: detail.sscSchoolPinCode || null,
                    sscSchoolContactNumber: detail.sscSchoolContactNumber || null,
                    sscSchoolWebsite: detail.sscSchoolWebsite || null,
                    sscBoardName: detail.sscBoardName || null,
                    sscSeatNumber: detail.sscSeatNumber || null,
                    sscYearOfAdmission: detail.sscYearOfAdmission || null,
                    sscYearOfPassing: detail.sscYearOfPassing || null,
                    sscPercentage: detail.sscPercentage || null,
                    sscCertificateNumber: detail.sscCertificateNumber || null,
                    sscUniversityName: detail.sscUniversityName || null,
                    hscDiplomaSchoolName: detail.hscDiplomaSchoolName || null,
                    hscDiplomaSchoolAddress: detail.hscDiplomaSchoolAddress || null,
                    hscDiplomaSchoolPinCode: detail.hscDiplomaSchoolPinCode || null,
                    hscDiplomaSchoolContactNumber: detail.hscDiplomaSchoolContactNumber || null,
                    hscDiplomaSchoolWebsite: detail.hscDiplomaSchoolWebsite || null,
                    hscDiplomaUniversityName: detail.hscDiplomaUniversityName || null,
                    hscDiplomaStream: detail.hscDiplomaStream || null,
                    hscDiplomaSeatNumber: detail.hscDiplomaSeatNumber || null,
                    hscDiplomaYearOfAdmission: detail.hscDiplomaYearOfAdmission || null,
                    hscDiplomaYearOfPassing: detail.hscDiplomaYearOfPassing || null,
                    hscDiplomaPercentage: detail.hscDiplomaPercentage || null,
                    updatedAt: new Date().toISOString(),
                  },
                  updatedAt: new Date().toISOString(),
                }, { merge: true });
                successCount++;
              } else {
                errors.push(`Student/Alumni with PRN ${detail.prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(`Error updating previous schooling for ${detail.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${detail.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} previous schooling record(s).`);
          }
          await fetchPreviousSchooling();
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
          'Name of SSC School': 'ABC High School',
          'Address of SSC School': '123 Main Street, City',
          'Pin Code of SSC School': '400001',
          'Contact Number of SSC School': '022-12345678',
          'Website of SSC School': 'https://abchighschool.edu.in',
          'Board Name': 'State Board',
          'SSC Seat Number': 'SSC123456',
          'SSC Year of Admission': '2018',
          'SSC Year of Passing': '2020',
          'SSC Percentage': '85.5',
          'SSC Certificate Number': 'CERT123456',
          'Name of HSC School / Diploma College': 'XYZ Junior College',
          'Address of HSC School / Diploma College': '456 College Road, City',
          'Pin Code of HSC School / Diploma College': '400002',
          'Contact Number of HSC School / Diploma College': '022-87654321',
          'Website of HSC School / Diploma College': 'https://xyzjuniorcollege.edu.in',
          'Stream': 'Science',
          'HSC Seat Number': 'HSC123456',
          'HSC Year of Admission': '2020',
          'HSC Year of Passing': '2022',
          'HSC Percentage': '88.5',
        },
      ];

      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Previous Schooling');

      const fileName = 'student_previous_schooling_template.xlsx';
      XLSX.writeFile(workbook, fileName);
      setSuccess('Template downloaded successfully!');
    } catch (err) {
      console.error('Error downloading template:', err);
      setError('Failed to download template');
    }
  };

  const handleExport = () => {
    try {
      const exportData = previousSchooling.map((detail) => ({
        'PRN/Student ID': detail.prnOrStudentId,
        'Name of SSC School': detail.sscSchoolName || '',
        'Address of SSC School': detail.sscSchoolAddress || '',
        'Pin Code of SSC School': detail.sscSchoolPinCode || '',
        'Contact Number of SSC School': detail.sscSchoolContactNumber || '',
        'Website of SSC School': detail.sscSchoolWebsite || '',
        'Board Name': detail.sscBoardName || '',
        'SSC Seat Number': detail.sscSeatNumber || '',
        'SSC Year of Admission': detail.sscYearOfAdmission || '',
        'SSC Year of Passing': detail.sscYearOfPassing || '',
        'SSC Percentage': detail.sscPercentage || '',
        'SSC Certificate Number': detail.sscCertificateNumber || '',
        'Name of HSC School / Diploma College': detail.hscDiplomaSchoolName || '',
        'Address of HSC School / Diploma College': detail.hscDiplomaSchoolAddress || '',
        'Pin Code of HSC School / Diploma College': detail.hscDiplomaSchoolPinCode || '',
        'Contact Number of HSC School / Diploma College': detail.hscDiplomaSchoolContactNumber || '',
        'Website of HSC School / Diploma College': detail.hscDiplomaSchoolWebsite || '',
        'Stream': detail.hscDiplomaStream || '',
        'HSC Seat Number': detail.hscDiplomaSeatNumber || '',
        'HSC Year of Admission': detail.hscDiplomaYearOfAdmission || '',
        'HSC Year of Passing': detail.hscDiplomaYearOfPassing || '',
        'HSC Percentage': detail.hscDiplomaPercentage || '',
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Previous Schooling');

      const fileName = `student_previous_schooling_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleDeletePreviousSchooling = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete previous schooling for PRN: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      
      // Delete previousSchooling from studentData collection (remove nested field)
      const docRef = doc(db, 'studentData', prnOrStudentId);
        await setDoc(docRef, {
          previousSchooling: null,
        updatedAt: new Date().toISOString(),
        }, { merge: true });
      
        setSuccess('Previous schooling deleted successfully');
        await fetchPreviousSchooling();
    } catch (err) {
      console.error('Error deleting previous schooling:', err);
      setError('Failed to delete previous schooling');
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
            <h2 className="text-2xl font-bold text-gray-900">Previous Schooling</h2>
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
              disabled={previousSchooling.length === 0 || loading}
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

      {/* Previous Schooling Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Previous Schooling Records</h3>
            <span className="text-sm text-gray-600">
              Total: {previousSchooling.length} student(s)/alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading previous schooling details...</p>
          </div>
        ) : previousSchooling.length === 0 ? (
          <div className="p-12 text-center">
            <School className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No previous schooling details found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add previous schooling details</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max">
              <thead className="bg-gray-50">
                <tr>
                  {/* PRN Column */}
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-10 border-r border-gray-200">PRN</th>
                  
                  {/* SSC Section */}
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC School Name</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Address</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Pin Code</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Contact</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Website</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Board</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Seat No.</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Adm. Year</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Pass Year</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC %</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-blue-50">SSC Cert. No.</th>
                  
                  {/* HSC/Diploma Section */}
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma School</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Address</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Pin</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Contact</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Website</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">Stream</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Seat No.</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Adm. Year</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma Pass Year</th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider bg-green-50">HSC/Diploma %</th>
                  
                  {/* Actions Column */}
                  <th className="px-3 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider sticky right-0 bg-gray-50 z-10 border-l border-gray-200">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {previousSchooling.map((detail) => (
                  <tr key={detail.prnOrStudentId} className="hover:bg-gray-50">
                    {/* PRN Column - Sticky */}
                    <td className="px-3 py-3 whitespace-nowrap text-sm font-medium text-gray-900 sticky left-0 bg-white z-10 border-r border-gray-200">
                      {detail.prnOrStudentId}
                    </td>
                    
                    {/* SSC Fields */}
                    <td className="px-3 py-3 text-sm text-gray-600 min-w-[150px]">
                      {detail.sscSchoolName || '-'}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-600 min-w-[200px]">
                      {detail.sscSchoolAddress || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscSchoolPinCode || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscSchoolContactNumber || '-'}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-600 min-w-[150px]">
                      {detail.sscSchoolWebsite ? (
                        <a
                          href={detail.sscSchoolWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-orange-600 hover:text-orange-900 underline truncate block max-w-[200px]"
                          title={detail.sscSchoolWebsite}
                        >
                          {detail.sscSchoolWebsite.length > 30 ? `${detail.sscSchoolWebsite.substring(0, 30)}...` : detail.sscSchoolWebsite}
                        </a>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscBoardName || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscSeatNumber || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscYearOfAdmission || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscYearOfPassing || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscPercentage || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.sscCertificateNumber || '-'}
                    </td>
                    
                    {/* HSC/Diploma Fields */}
                    <td className="px-3 py-3 text-sm text-gray-600 min-w-[150px]">
                      {detail.hscDiplomaSchoolName || '-'}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-600 min-w-[200px]">
                      {detail.hscDiplomaSchoolAddress || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaSchoolPinCode || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaSchoolContactNumber || '-'}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-600 min-w-[150px]">
                      {detail.hscDiplomaSchoolWebsite ? (
                        <a
                          href={detail.hscDiplomaSchoolWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-orange-600 hover:text-orange-900 underline truncate block max-w-[200px]"
                          title={detail.hscDiplomaSchoolWebsite}
                        >
                          {detail.hscDiplomaSchoolWebsite.length > 30 ? `${detail.hscDiplomaSchoolWebsite.substring(0, 30)}...` : detail.hscDiplomaSchoolWebsite}
                        </a>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaStream || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaSeatNumber || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaYearOfAdmission || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaYearOfPassing || '-'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-600">
                      {detail.hscDiplomaPercentage || '-'}
                    </td>
                    
                    {/* Actions Column - Sticky */}
                    <td className="px-3 py-3 whitespace-nowrap text-right text-sm font-medium sticky right-0 bg-white z-10 border-l border-gray-200">
                      <button
                        onClick={() => handleDeletePreviousSchooling(detail.prnOrStudentId)}
                        className="text-red-600 hover:text-red-900 inline-flex items-center gap-1"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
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

export default PreviousSchoolingContent;
