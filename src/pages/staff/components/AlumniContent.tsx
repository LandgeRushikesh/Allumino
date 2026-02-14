import * as XLSX from 'xlsx';

import { Download, FileDown, GraduationCap, Upload, X } from 'lucide-react';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface AlumniData {
  prnOrStudentId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  aadharNo: string;
  department: string;
  admissionYear: string;
  sscPercentage: string;
  hscPercentage: string;
  diplomaScore: string;
  graduationYear: string;
  cgpa: string;
  gap: string; // Gap year or "NA" if no gap
  // Additional fields from current students
  caste?: string;
  nationality?: string;
  abcId?: string;
  bloodGroup?: string;
  district?: string;
  state?: string;
  pincode?: string;
  createdAt?: string;
}

interface AlumniContentProps {
  staffDepartment: string;
}

const AlumniContent = ({ staffDepartment }: AlumniContentProps) => {
  const [alumni, setAlumni] = useState<AlumniData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Helper function to calculate gap based on admission year and passout year
  // Passout year should be at least 4 years more than admission year
  // Gap = (passoutYear - admissionYear) - 4
  // Maximum gap allowed is 3 years
  const calculateGap = (admissionYear: string, passoutYear: string): { gap: string; isValid: boolean; error?: string } => {
    if (!admissionYear || !passoutYear) {
      return { gap: 'NA', isValid: true };
    }

    const admission = parseInt(admissionYear);
    const passout = parseInt(passoutYear);

    if (isNaN(admission) || isNaN(passout)) {
      return { gap: 'NA', isValid: true };
    }

    // Check if passout year is at least 4 years after admission year
    const minPassoutYear = admission + 4;
    if (passout < minPassoutYear) {
      return {
        gap: 'NA',
        isValid: false,
        error: `Passout year (${passout}) must be at least 4 years after admission year (${admission}). Minimum passout year should be ${minPassoutYear}.`
      };
    }

    // Calculate gap: (passoutYear - admissionYear) - 4
    const actualDuration = passout - admission;
    const gapYears = actualDuration - 4;

    // Maximum gap allowed is 3 years
    if (gapYears > 3) {
      return {
        gap: gapYears.toString(),
        isValid: false,
        error: `Gap of ${gapYears} years exceeds the maximum allowed gap of 3 years for PRN.`
      };
    }

    // Return gap (0, 1, 2, or 3) or 'NA' if no gap
    return {
      gap: gapYears > 0 ? gapYears.toString() : 'NA',
      isValid: true
    };
  };

  const fetchAlumni = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);

      const alumniData: AlumniData[] = [];
      alumniSnapshot.forEach((doc) => {
        const data = doc.data() as AlumniData;
        // Calculate gap if not present
        let gap = data.gap || '';
        if (!gap || gap === '') {
          const admissionYear = data.admissionYear || '';
          const graduationYear = data.graduationYear || '';
          const gapResult = calculateGap(admissionYear, graduationYear);
          gap = gapResult.gap;
        }
        alumniData.push({ ...data, gap, createdAt: doc.id });
      });

      setAlumni(alumniData);
    } catch (err) {
      console.error('Error fetching alumni:', err);
      setError('Failed to fetch alumni');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlumni();
  }, [fetchAlumni]);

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
          const processedAlumni: AlumniData[] = [];
          const errors: string[] = [];
          const notFoundPRNs: string[] = [];
          const successfulPRNs: string[] = [];
          let movedFromCurrent = 0;

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            // Read passout year (graduation year) from the uploaded file - check multiple possible column names
            const graduationYear = String(
              row['Passout Year'] ||
              row['Passout year'] ||
              row['Pass Out Year'] ||
              row['Graduation Year'] || 
              row['graduationYear'] || 
              row['Year'] || 
              row['GRADUATION YEAR'] ||
              row['Graduation year'] ||
              ''
            ).trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            if (!graduationYear) {
              errors.push(`Row ${i + 2}: Missing Passout Year for PRN ${prnOrStudentId}`);
              continue;
            }

            // Fetch student data from currentStudents
            let studentData: AlumniData | null = null;
            try {
              const currentStudentRef = doc(db, 'currentStudents', prnOrStudentId);
              const currentStudentDoc = await getDoc(currentStudentRef);
              
              if (currentStudentDoc.exists()) {
                const data = currentStudentDoc.data();
                  const admissionYear = data.admissionYear || '';
                
                // Validate passout year and calculate gap automatically
                const gapResult = calculateGap(admissionYear, graduationYear);
                if (!gapResult.isValid && gapResult.error) {
                  errors.push(`Row ${i + 2}: ${gapResult.error}`);
                  continue;
                }
                
                // Always use calculated gap
                const calculatedGap = gapResult.gap;
                
                studentData = {
                  prnOrStudentId,
                  fullName: data.fullName || '',
                  email: data.email || '',
                  phoneNumber: data.phoneNumber || '',
                  dateOfBirth: data.dateOfBirth || '',
                  gender: data.gender || '',
                  address: data.address || '',
                  aadharNo: data.aadharNo || '',
                  department: staffDepartment, // Use staff's department
                  admissionYear: data.admissionYear || '',
                  sscPercentage: data.sscPercentage || '',
                  hscPercentage: data.hscPercentage || '',
                  diplomaScore: data.diplomaScore || '',
                  graduationYear: graduationYear, // Use uploaded passout year
                  cgpa: data.cgpa || '', // Keep existing CGPA if available
                  gap: calculatedGap,
                  // Additional fields from current students
                  caste: data.caste || '',
                  nationality: data.nationality || '',
                  abcId: data.abcId || '',
                  bloodGroup: data.bloodGroup || '',
                  district: data.district || '',
                  state: data.state || '',
                  pincode: data.pincode || '',
                };
                
                // Delete from currentStudents
                await deleteDoc(currentStudentRef);
                movedFromCurrent++;
                successfulPRNs.push(prnOrStudentId);
              } else {
                // If not in currentStudents, check if already in alumni and update
                const alumniRef = doc(db, 'alumni', prnOrStudentId);
                const alumniDoc = await getDoc(alumniRef);
                
                if (alumniDoc.exists()) {
                  const existingData = alumniDoc.data();
                    const admissionYear = existingData.admissionYear || '';
                  
                  // Validate passout year and calculate gap automatically
                  const gapResult = calculateGap(admissionYear, graduationYear);
                  if (!gapResult.isValid && gapResult.error) {
                    errors.push(`Row ${i + 2}: ${gapResult.error}`);
                    continue;
                  }
                  
                  // Always use calculated gap
                  const calculatedGap = gapResult.gap;
                  
                  // Update existing alumni record with new graduation year and gap from upload
                  studentData = {
                    prnOrStudentId,
                    fullName: existingData.fullName || '',
                    email: existingData.email || '',
                    phoneNumber: existingData.phoneNumber || '',
                    dateOfBirth: existingData.dateOfBirth || '',
                    gender: existingData.gender || '',
                    address: existingData.address || '',
                    aadharNo: existingData.aadharNo || '',
                    department: staffDepartment,
                    admissionYear: existingData.admissionYear || '',
                    sscPercentage: existingData.sscPercentage || '',
                    hscPercentage: existingData.hscPercentage || '',
                    diplomaScore: existingData.diplomaScore || '',
                    graduationYear: graduationYear || existingData.graduationYear || '', // Use uploaded value, fallback to existing
                    cgpa: existingData.cgpa || '', // Keep existing CGPA
                    gap: calculatedGap,
                    // Additional fields
                    caste: existingData.caste || '',
                    nationality: existingData.nationality || '',
                    abcId: existingData.abcId || '',
                    bloodGroup: existingData.bloodGroup || '',
                    district: existingData.district || '',
                    state: existingData.state || '',
                    pincode: existingData.pincode || '',
                  };
                  successfulPRNs.push(prnOrStudentId);
                } else {
                  notFoundPRNs.push(prnOrStudentId);
                  errors.push(`Row ${i + 2}: Student with PRN ${prnOrStudentId} not found in current students or alumni`);
                  continue;
                }
              }
            } catch (err) {
              console.error(`Error fetching student data for ${prnOrStudentId}:`, err);
              notFoundPRNs.push(prnOrStudentId);
              errors.push(`Row ${i + 2}: Error fetching data for PRN ${prnOrStudentId}`);
              continue;
            }

            if (studentData) {
              processedAlumni.push(studentData);
            }
          }

          // Save to Firestore
          for (const alum of processedAlumni) {
            const docRef = doc(db, 'alumni', alum.prnOrStudentId);
            // Explicitly set all fields to ensure all data is updated
            await setDoc(docRef, {
              prnOrStudentId: alum.prnOrStudentId,
              fullName: alum.fullName,
              email: alum.email,
              phoneNumber: alum.phoneNumber,
              dateOfBirth: alum.dateOfBirth,
              gender: alum.gender,
              address: alum.address,
              aadharNo: alum.aadharNo,
              department: alum.department,
              admissionYear: alum.admissionYear,
              sscPercentage: alum.sscPercentage,
              hscPercentage: alum.hscPercentage,
              diplomaScore: alum.diplomaScore,
              graduationYear: alum.graduationYear,
              cgpa: alum.cgpa,
              gap: alum.gap,
              // Additional fields
              caste: alum.caste || '',
              nationality: alum.nationality || '',
              abcId: alum.abcId || '',
              bloodGroup: alum.bloodGroup || '',
              district: alum.district || '',
              state: alum.state || '',
              pincode: alum.pincode || '',
              updatedAt: new Date().toISOString(),
            }, { merge: true });
          }

          // Build success and error messages
          let successMsg = '';
          let errorMsg = '';

          if (processedAlumni.length > 0) {
            successMsg = `Successfully processed ${processedAlumni.length} alumni record(s).\n`;
            if (movedFromCurrent > 0) {
              successMsg += `${movedFromCurrent} student(s) moved from current students to alumni.\n`;
            }
            if (successfulPRNs.length > 0) {
              successMsg += `\nSuccessfully updated PRNs:\n${successfulPRNs.join(', ')}`;
            }
          }

          if (notFoundPRNs.length > 0 || errors.length > 0) {
            errorMsg = `Failed to process ${notFoundPRNs.length} record(s).\n\n`;
            if (notFoundPRNs.length > 0) {
              errorMsg += `PRNs not found in current students or alumni:\n${notFoundPRNs.join(', ')}\n\n`;
            }
            if (errors.length > 0) {
              errorMsg += `Error details:\n${errors.join('\n')}`;
            }
          }

          if (errorMsg) {
            setError(errorMsg);
          }
          if (successMsg) {
            setSuccess(successMsg);
          }
          
          await fetchAlumni();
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
      // Create template data with example rows - only PRN and Passout Year required
      const templateData = [
        {
          'PRN/Student ID': 'PRN123456',
          'Passout Year': '2024',
        },
        {
          'PRN/Student ID': 'PRN123457',
          'Passout Year': '2025',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Alumni');

      // Generate file name
      const fileName = 'alumni_template.xlsx';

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
      // Prepare data for export (sorted order)
      const exportData = alumni.map(alum => {
        // Determine HSC and Diploma values - show NA only if both are empty
        const hasHSC = alum.hscPercentage && alum.hscPercentage.trim() !== '';
        const hasDiploma = alum.diplomaScore && alum.diplomaScore.trim() !== '';
        
        return {
          'PRN/Student ID': alum.prnOrStudentId,
          'Full Name': alum.fullName,
          'Email id': alum.email || '',
          'Phone No': alum.phoneNumber || '',
          'Date of Birth': alum.dateOfBirth || '',
          'Gender': alum.gender || '',
          'Address': alum.address || '',
          'Aadhar No.': alum.aadharNo || '',
          'Department': alum.department || '',
          'Admission year': alum.admissionYear || '',
          'SSC % / Grade': alum.sscPercentage || '',
          'HSC % / Grade': hasHSC ? alum.hscPercentage : 'NA',
          'Diploma Score': hasDiploma ? alum.diplomaScore : 'NA',
          'Passout Year': alum.graduationYear || '',
          'CGPA': alum.cgpa || '',
          'Gap': alum.gap || 'NA',
        };
      });

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Alumni');

      // Generate file name with timestamp
      const fileName = `alumni_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleDeleteAlumni = async (prnOrStudentId: string) => {
    if (!confirm(`Are you sure you want to delete alumni record with PRN/ID: ${prnOrStudentId}?`)) {
      return;
    }

    try {
      setLoading(true);
      const docRef = doc(db, 'alumni', prnOrStudentId);
      await deleteDoc(docRef);
      setSuccess('Alumni record deleted successfully');
      await fetchAlumni();
    } catch (err) {
      console.error('Error deleting alumni:', err);
      setError('Failed to delete alumni record');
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
            <h2 className="text-2xl font-bold text-gray-900">Alumni</h2>
            <p className="text-sm text-gray-600 mt-1">Manage alumni records by batch</p>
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
              disabled={alumni.length === 0 || loading}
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

      {/* Alumni Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Alumni Records</h3>
            <span className="text-sm text-gray-600">
              Total: {alumni.length} alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading alumni...</p>
          </div>
        ) : alumni.length === 0 ? (
          <div className="p-12 text-center">
            <GraduationCap className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No alumni records found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add alumni</p>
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
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Passout Year</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gap</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {alumni.map((alum) => (
                  <tr key={alum.prnOrStudentId} className="hover:bg-gray-50">
                    <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {alum.prnOrStudentId}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                      {alum.fullName}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.aadharNo || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.email || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.phoneNumber || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.dateOfBirth ? (alum.dateOfBirth.includes('T') ? alum.dateOfBirth.split('T')[0] : alum.dateOfBirth) : '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.gender || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.caste || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.nationality || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.abcId || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.bloodGroup || '-'}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600 max-w-xs truncate" title={alum.address || ''}>
                      {alum.address || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.district || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.state || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.pincode || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alum.graduationYear || '-'}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                      {(() => {
                        const gapValue = alum.gap || 'NA';
                        const gapNum = gapValue !== 'NA' && gapValue !== '-' ? parseInt(gapValue) : 0;
                        const admissionYear = alum.admissionYear || '';
                        const graduationYear = alum.graduationYear || '';
                        const gapValidation = calculateGap(admissionYear, graduationYear);
                        const isInvalidGap = !isNaN(gapNum) && gapNum > 3;
                        const hasValidationError = !gapValidation.isValid;
                        
                        return (
                          <span 
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              isInvalidGap || hasValidationError
                                ? 'bg-red-100 text-red-800'
                                : gapValue !== 'NA' && gapValue !== '-' && gapNum > 0
                          ? 'bg-orange-100 text-orange-800'
                          : 'bg-gray-100 text-gray-600'
                            }`}
                            title={isInvalidGap || hasValidationError ? (gapValidation.error || `Gap of ${gapNum} years exceeds maximum allowed gap of 3 years`) : ''}
                          >
                            {gapValue}
                            {(isInvalidGap || hasValidationError) && ' ⚠️'}
                      </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => handleDeleteAlumni(alum.prnOrStudentId)}
                        className="text-red-600 hover:text-red-900"
                      >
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

export default AlumniContent;