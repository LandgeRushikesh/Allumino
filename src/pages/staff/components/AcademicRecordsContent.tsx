import * as XLSX from "xlsx";

import {
  Download,
  Edit2,
  FileDown,
  GraduationCap,
  Save,
  Upload,
  X,
} from "lucide-react";
import { collection, doc, getDocs, setDoc } from "firebase/firestore";
import { useCallback, useEffect, useState } from "react";

import { db } from "@/config/firebase";

interface AcademicRecordData {
  prnOrStudentId: string;
  fullName: string;
  admissionYear: string;
  graduationYear?: string;
  isAlumni: boolean;
  sem1CGPA: string;
  sem2CGPA: string;
  sem3CGPA: string;
  sem4CGPA: string;
  sem5CGPA: string;
  sem6CGPA: string;
  sem7CGPA: string;
  sem8CGPA: string;
  overallCGPA: string;
  createdAt?: string;
}

interface AcademicRecordsContentProps {
  staffDepartment: string;
}

const AcademicRecordsContent = ({
  staffDepartment,
}: AcademicRecordsContentProps) => {
  const [academicRecords, setAcademicRecords] = useState<AcademicRecordData[]>(
    []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<AcademicRecordData | null>(
    null
  );

  // Calculate overall CGPA based on available semesters
  const calculateOverallCGPA = (record: AcademicRecordData): string => {
    const cgpas: number[] = [];

    // Collect all valid CGPA values
    [
      record.sem1CGPA,
      record.sem2CGPA,
      record.sem3CGPA,
      record.sem4CGPA,
      record.sem5CGPA,
      record.sem6CGPA,
      record.sem7CGPA,
      record.sem8CGPA,
    ].forEach((cgpa) => {
      if (cgpa && cgpa.trim() !== "" && !isNaN(parseFloat(cgpa))) {
        cgpas.push(parseFloat(cgpa));
      }
    });

    if (cgpas.length === 0) return "-";

    // Calculate average
    const sum = cgpas.reduce((acc, val) => acc + val, 0);
    const average = sum / cgpas.length;
    return average.toFixed(2);
  };

  // Get current year based on admission year
  const getCurrentYear = (admissionYear: string): number => {
    if (!admissionYear || isNaN(parseInt(admissionYear))) return 4; // Default to 4 semesters if invalid
    const currentYear = new Date().getFullYear();
    const admission = parseInt(admissionYear);
    const yearDiff = currentYear - admission;
    // Clamp between 1 and 4 years
    return Math.max(1, Math.min(4, yearDiff + 1));
  };

  // Get semesters to display based on student status
  const getSemestersToDisplay = (record: AcademicRecordData): number[] => {
    if (record.isAlumni) {
      // Alumni: show all 8 semesters
      return [1, 2, 3, 4, 5, 6, 7, 8];
    } else {
      // Current student: show semesters based on current year
      const currentYear = getCurrentYear(record.admissionYear);
      const semestersPerYear = 2;
      const maxSemester = currentYear * semestersPerYear;
      return Array.from({ length: maxSemester }, (_, i) => i + 1);
    }
  };

  const fetchAcademicRecords = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const recordsData: AcademicRecordData[] = [];
      const validPRNs = new Set<string>();
      const prnToStudentInfo = new Map<string, { fullName: string; admissionYear: string; graduationYear?: string; isAlumni: boolean }>();

      // Get all valid PRNs from currentStudents and alumni for this department
      const currentStudentsRef = collection(db, "currentStudents");
      const currentStudentsSnapshot = await getDocs(currentStudentsRef);
      currentStudentsSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.department === staffDepartment) {
          validPRNs.add(data.prnOrStudentId);
          prnToStudentInfo.set(data.prnOrStudentId, {
            fullName: data.fullName || "",
            admissionYear: data.admissionYear || "",
            isAlumni: false,
          });
        }
      });

      const alumniRef = collection(db, "alumni");
      const alumniSnapshot = await getDocs(alumniRef);
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.department === staffDepartment) {
          validPRNs.add(data.prnOrStudentId);
          prnToStudentInfo.set(data.prnOrStudentId, {
            fullName: data.fullName || "",
            admissionYear: data.admissionYear || "",
            graduationYear: data.graduationYear || "",
            isAlumni: true,
          });
        }
      });

      // Fetch all student data from studentData collection
      const studentDataRef = collection(db, "studentData");
      const studentDataSnapshot = await getDocs(studentDataRef);
      
      const existingAcademicRecords = new Map<string, AcademicRecordData>();
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = doc.id;
        if (validPRNs.has(prnOrStudentId) && data.academicRecords) {
          const recordData = data.academicRecords;
          const studentInfo = prnToStudentInfo.get(prnOrStudentId) || { fullName: "", admissionYear: "", isAlumni: false };
          const record: AcademicRecordData = {
            prnOrStudentId: prnOrStudentId,
            fullName: studentInfo.fullName,
            admissionYear: studentInfo.admissionYear,
            graduationYear: studentInfo.graduationYear,
            isAlumni: studentInfo.isAlumni,
            sem1CGPA: recordData.sem1CGPA || "",
            sem2CGPA: recordData.sem2CGPA || "",
            sem3CGPA: recordData.sem3CGPA || "",
            sem4CGPA: recordData.sem4CGPA || "",
            sem5CGPA: recordData.sem5CGPA || "",
            sem6CGPA: recordData.sem6CGPA || "",
            sem7CGPA: recordData.sem7CGPA || "",
            sem8CGPA: recordData.sem8CGPA || "",
            overallCGPA: "",
            createdAt: doc.id,
          };
          record.overallCGPA = calculateOverallCGPA(record);
          existingAcademicRecords.set(prnOrStudentId, record);
        }
      });

      // Create entries for all valid PRNs (with or without academic records)
      validPRNs.forEach((prn) => {
        if (existingAcademicRecords.has(prn)) {
          recordsData.push(existingAcademicRecords.get(prn)!);
        } else {
          // Include students/alumni without academic records yet
          const studentInfo = prnToStudentInfo.get(prn) || { fullName: "", admissionYear: "", isAlumni: false };
          const record: AcademicRecordData = {
            prnOrStudentId: prn,
            fullName: studentInfo.fullName,
            admissionYear: studentInfo.admissionYear,
            graduationYear: studentInfo.graduationYear,
            isAlumni: studentInfo.isAlumni,
            sem1CGPA: "",
            sem2CGPA: "",
            sem3CGPA: "",
            sem4CGPA: "",
            sem5CGPA: "",
            sem6CGPA: "",
            sem7CGPA: "",
            sem8CGPA: "",
            overallCGPA: "",
          };
        record.overallCGPA = calculateOverallCGPA(record);
          recordsData.push(record);
        }
      });

      setAcademicRecords(recordsData);
    } catch (err) {
      console.error("Error fetching academic records:", err);
      setError("Failed to fetch academic records");
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchAcademicRecords();
  }, [fetchAcademicRecords]);

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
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
          const workbook = XLSX.read(data, { type: "array" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet) as Record<
            string,
            unknown
          >[];

          const processedRecords: AcademicRecordData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(
              row["PRN/Student ID"] || row["prnOrStudentId"] || row["PRN"] || ""
            ).trim();
            const sem1CGPA = String(
              row["Sem 1 CGPA"] ||
                row["Sem1 CGPA"] ||
                row["Semester 1 CGPA"] ||
                row["sem1CGPA"] ||
                ""
            ).trim();
            const sem2CGPA = String(
              row["Sem 2 CGPA"] ||
                row["Sem2 CGPA"] ||
                row["Semester 2 CGPA"] ||
                row["sem2CGPA"] ||
                ""
            ).trim();
            const sem3CGPA = String(
              row["Sem 3 CGPA"] ||
                row["Sem3 CGPA"] ||
                row["Semester 3 CGPA"] ||
                row["sem3CGPA"] ||
                ""
            ).trim();
            const sem4CGPA = String(
              row["Sem 4 CGPA"] ||
                row["Sem4 CGPA"] ||
                row["Semester 4 CGPA"] ||
                row["sem4CGPA"] ||
                ""
            ).trim();
            const sem5CGPA = String(
              row["Sem 5 CGPA"] ||
                row["Sem5 CGPA"] ||
                row["Semester 5 CGPA"] ||
                row["sem5CGPA"] ||
                ""
            ).trim();
            const sem6CGPA = String(
              row["Sem 6 CGPA"] ||
                row["Sem6 CGPA"] ||
                row["Semester 6 CGPA"] ||
                row["sem6CGPA"] ||
                ""
            ).trim();
            const sem7CGPA = String(
              row["Sem 7 CGPA"] ||
                row["Sem7 CGPA"] ||
                row["Semester 7 CGPA"] ||
                row["sem7CGPA"] ||
                ""
            ).trim();
            const sem8CGPA = String(
              row["Sem 8 CGPA"] ||
                row["Sem8 CGPA"] ||
                row["Semester 8 CGPA"] ||
                row["sem8CGPA"] ||
                ""
            ).trim();

            if (!prnOrStudentId) {
              errors.push(`Row ${i + 2}: Missing PRN/Student ID`);
              continue;
            }

            // Check if student/alumni exists
            const currentStudentsRef = collection(db, "currentStudents");
            const currentStudentsSnapshot = await getDocs(currentStudentsRef);
            const alumniRef = collection(db, "alumni");
            const alumniSnapshot = await getDocs(alumniRef);

            const studentExists = currentStudentsSnapshot.docs.some(
              (d) =>
                d.id === prnOrStudentId ||
                d.data().prnOrStudentId === prnOrStudentId
            );
            const alumniExists = alumniSnapshot.docs.some(
              (d) =>
                d.id === prnOrStudentId ||
                d.data().prnOrStudentId === prnOrStudentId
            );

            if (!studentExists && !alumniExists) {
              errors.push(
                `Row ${
                  i + 2
                }: Student/Alumni with PRN ${prnOrStudentId} not found`
              );
              continue;
            }

            // Determine if alumni
            let isAlumni = false;
            let fullName = "";
            let admissionYear = "";

            if (alumniExists) {
              const alumniDoc = alumniSnapshot.docs.find(
                (d) =>
                  d.id === prnOrStudentId ||
                  d.data().prnOrStudentId === prnOrStudentId
              );
              if (alumniDoc) {
                const alumniData = alumniDoc.data();
                isAlumni = true;
                fullName = alumniData.fullName || "";
                admissionYear = alumniData.admissionYear || "";
              }
            } else if (studentExists) {
              const studentDoc = currentStudentsSnapshot.docs.find(
                (d) =>
                  d.id === prnOrStudentId ||
                  d.data().prnOrStudentId === prnOrStudentId
              );
              if (studentDoc) {
                const studentData = studentDoc.data();
                isAlumni = false;
                fullName = studentData.fullName || "";
                admissionYear = studentData.admissionYear || "";
              }
            }

            const record: AcademicRecordData = {
              prnOrStudentId,
              fullName,
              admissionYear,
              isAlumni,
              sem1CGPA,
              sem2CGPA,
              sem3CGPA,
              sem4CGPA,
              sem5CGPA,
              sem6CGPA,
              sem7CGPA,
              sem8CGPA,
              overallCGPA: "",
            };

            record.overallCGPA = calculateOverallCGPA(record);
            processedRecords.push(record);
          }

          if (errors.length > 0) {
            setError(`Some rows had errors:\n${errors.join("\n")}`);
          }

          // Save to Firestore - separate collection
          let successCount = 0;
          for (const record of processedRecords) {
            try {
              // Check if student/alumni exists
              const currentStudentsRef = collection(db, "currentStudents");
              const currentStudentsSnapshot = await getDocs(currentStudentsRef);
                const alumniRef = collection(db, "alumni");
                const alumniSnapshot = await getDocs(alumniRef);
              
              const studentExists = currentStudentsSnapshot.docs.some(
                (d) =>
                  d.id === record.prnOrStudentId ||
                  d.data().prnOrStudentId === record.prnOrStudentId
              );
              const alumniExists = alumniSnapshot.docs.some(
                (d) =>
                  d.id === record.prnOrStudentId ||
                  d.data().prnOrStudentId === record.prnOrStudentId
              );

              if (studentExists || alumniExists) {
                // Save to studentData collection with nested academicRecords
                const docRef = doc(db, "studentData", record.prnOrStudentId);
                await setDoc(
                  docRef,
                  {
                    prnOrStudentId: record.prnOrStudentId,
                    academicRecords: {
                      sem1CGPA: record.sem1CGPA || null,
                      sem2CGPA: record.sem2CGPA || null,
                      sem3CGPA: record.sem3CGPA || null,
                      sem4CGPA: record.sem4CGPA || null,
                      sem5CGPA: record.sem5CGPA || null,
                      sem6CGPA: record.sem6CGPA || null,
                      sem7CGPA: record.sem7CGPA || null,
                      sem8CGPA: record.sem8CGPA || null,
                      overallCGPA: record.overallCGPA,
                      updatedAt: new Date().toISOString(),
                    },
                    updatedAt: new Date().toISOString(),
                  },
                  { merge: true }
                );
                successCount++;
              } else {
                errors.push(`Student/Alumni with PRN ${record.prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(
                `Error updating academic records for ${record.prnOrStudentId}:`,
                err
              );
              errors.push(`Failed to update ${record.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(
              `Successfully updated ${successCount} academic record(s).`
            );
          }
          await fetchAcademicRecords();
        } catch (err) {
          console.error("Error processing file:", err);
          setError("Failed to process file. Please check the format.");
        } finally {
          setUploading(false);
        }
      };

      reader.readAsArrayBuffer(file);
    } catch (err) {
      console.error("Error reading file:", err);
      setError("Failed to read file");
      setUploading(false);
    }

    event.target.value = "";
  };

  const handleDownloadTemplate = () => {
    try {
      const templateData = [
        {
          "PRN/Student ID": "PRN123456",
          "Sem 1 CGPA": "8.5",
          "Sem 2 CGPA": "8.7",
          "Sem 3 CGPA": "9.0",
          "Sem 4 CGPA": "8.9",
          "Sem 5 CGPA": "9.2",
          "Sem 6 CGPA": "9.1",
          "Sem 7 CGPA": "8.8",
          "Sem 8 CGPA": "9.0",
        },
        {
          "PRN/Student ID": "PRN123457",
          "Sem 1 CGPA": "7.5",
          "Sem 2 CGPA": "7.8",
          "Sem 3 CGPA": "8.0",
          "Sem 4 CGPA": "",
          "Sem 5 CGPA": "",
          "Sem 6 CGPA": "",
          "Sem 7 CGPA": "",
          "Sem 8 CGPA": "",
        },
      ];

      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Academic Records");

      const fileName = "academic_records_template.xlsx";
      XLSX.writeFile(workbook, fileName);
      setSuccess("Template downloaded successfully!");
    } catch (err) {
      console.error("Error downloading template:", err);
      setError("Failed to download template");
    }
  };

  const handleExport = () => {
    try {
      const exportData = academicRecords.map((record) => ({
        "PRN/Student ID": record.prnOrStudentId,
        "Name": record.fullName || "",
        "Status": record.isAlumni ? "Alumni" : "Student",
        "Sem 1 CGPA": record.sem1CGPA || "",
        "Sem 2 CGPA": record.sem2CGPA || "",
        "Sem 3 CGPA": record.sem3CGPA || "",
        "Sem 4 CGPA": record.sem4CGPA || "",
        "Sem 5 CGPA": record.sem5CGPA || "",
        "Sem 6 CGPA": record.sem6CGPA || "",
        "Sem 7 CGPA": record.sem7CGPA || "",
        "Sem 8 CGPA": record.sem8CGPA || "",
        "Overall CGPA": record.overallCGPA || "-",
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Academic Records");

      const fileName = `academic_records_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      XLSX.writeFile(workbook, fileName);
      setSuccess("File exported successfully!");
    } catch (err) {
      console.error("Error exporting file:", err);
      setError("Failed to export file");
    }
  };

  const handleEditAcademicRecord = (record: AcademicRecordData) => {
    setEditingId(record.prnOrStudentId);
    setEditFormData({ ...record });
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
      const currentStudentsRef = collection(db, "currentStudents");
      const currentStudentsSnapshot = await getDocs(currentStudentsRef);
        const alumniRef = collection(db, "alumni");
        const alumniSnapshot = await getDocs(alumniRef);
      
      const studentExists = currentStudentsSnapshot.docs.some(
        (d) =>
          d.id === editFormData.prnOrStudentId ||
          d.data().prnOrStudentId === editFormData.prnOrStudentId
      );
      const alumniExists = alumniSnapshot.docs.some(
        (d) =>
          d.id === editFormData.prnOrStudentId ||
          d.data().prnOrStudentId === editFormData.prnOrStudentId
      );

      if (!studentExists && !alumniExists) {
        setError("Student/Alumni not found");
        return;
      }

      // Recalculate overall CGPA
      const updatedRecord = { ...editFormData };
      updatedRecord.overallCGPA = calculateOverallCGPA(updatedRecord);

      // Save to studentData collection with nested academicRecords
      const docRef = doc(db, "studentData", editFormData.prnOrStudentId);
      await setDoc(
        docRef,
        {
          prnOrStudentId: editFormData.prnOrStudentId,
          academicRecords: {
            sem1CGPA: updatedRecord.sem1CGPA || null,
            sem2CGPA: updatedRecord.sem2CGPA || null,
            sem3CGPA: updatedRecord.sem3CGPA || null,
            sem4CGPA: updatedRecord.sem4CGPA || null,
            sem5CGPA: updatedRecord.sem5CGPA || null,
            sem6CGPA: updatedRecord.sem6CGPA || null,
            sem7CGPA: updatedRecord.sem7CGPA || null,
            sem8CGPA: updatedRecord.sem8CGPA || null,
            overallCGPA: updatedRecord.overallCGPA,
            updatedAt: new Date().toISOString(),
          },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setSuccess("Academic record updated successfully");
      setEditingId(null);
      setEditFormData(null);
      await fetchAcademicRecords();
    } catch (err) {
      console.error("Error updating academic record:", err);
      setError("Failed to update academic record");
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (
    field: keyof AcademicRecordData,
    value: string
  ) => {
    if (!editFormData) return;

    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Academic Records
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Manage semester-wise CGPA and overall academic performance for{" "}
              {staffDepartment} department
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
              disabled={academicRecords.length === 0 || loading}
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
            <button
              onClick={() => setError(null)}
              className="text-red-500 hover:text-red-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-green-800">{success}</p>
            <button
              onClick={() => setSuccess(null)}
              className="text-green-500 hover:text-green-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Academic Records Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">
              Academic Records
            </h3>
            <span className="text-sm text-gray-600">
              Total: {academicRecords.length} student(s)/alumni
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading academic records...</p>
          </div>
        ) : academicRecords.length === 0 ? (
          <div className="p-12 text-center">
            <GraduationCap className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No academic records found</p>
            <p className="text-sm text-gray-500 mt-2">
              Upload an Excel/CSV file to add academic records
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-10 border-r border-gray-200">
                    PRN
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 1
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 2
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 3
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 4
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 5
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 6
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 7
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sem 8
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider bg-orange-50">
                    Overall CGPA
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider sticky right-0 bg-gray-50 z-10 border-l border-gray-200">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {academicRecords.map((record) => {
                  const semestersToShow = getSemestersToDisplay(record);
                  return (
                    <tr
                      key={record.prnOrStudentId}
                      className="hover:bg-gray-50"
                    >
                      {editingId === record.prnOrStudentId && editFormData ? (
                        <>
                          <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900 sticky left-0 bg-white z-10 border-r border-gray-200">
                            {editFormData.prnOrStudentId}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                            {editFormData.fullName || "-"}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${
                                editFormData.isAlumni
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-orange-100 text-orange-800"
                              }`}
                            >
                              {editFormData.isAlumni ? "Alumni" : "Student"}
                            </span>
                          </td>
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                            const field =
                              `sem${sem}CGPA` as keyof AcademicRecordData;
                            const shouldShow = semestersToShow.includes(sem);
                            const fieldValue = String(
                              editFormData[field] || ""
                            );
                            return (
                              <td
                                key={sem}
                                className={`px-4 py-4 whitespace-nowrap ${
                                  !shouldShow ? "bg-gray-50" : ""
                                }`}
                              >
                                {shouldShow ? (
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="10"
                                    value={fieldValue}
                                    onChange={(e) =>
                                      handleEditFormChange(
                                        field,
                                        e.target.value
                                      )
                                    }
                                    className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-center"
                                    placeholder="0.00"
                                  />
                                ) : (
                                  <span className="text-gray-400 text-sm">
                                    -
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-4 py-4 whitespace-nowrap text-center text-sm font-semibold bg-orange-50">
                            {calculateOverallCGPA(editFormData)}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium sticky right-0 bg-white z-10 border-l border-gray-200">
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
                          <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900 sticky left-0 bg-white z-10 border-r border-gray-200">
                            {record.prnOrStudentId}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                            {record.fullName || "-"}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${
                                record.isAlumni
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-orange-100 text-orange-800"
                              }`}
                            >
                              {record.isAlumni ? "Alumni" : "Student"}
                            </span>
                          </td>
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => {
                            const field =
                              `sem${sem}CGPA` as keyof AcademicRecordData;
                            const cgpa = record[field] as string;
                            const shouldShow = semestersToShow.includes(sem);
                            return (
                              <td
                                key={sem}
                                className={`px-4 py-4 whitespace-nowrap text-center text-sm ${
                                  !shouldShow
                                    ? "bg-gray-50 text-gray-400"
                                    : "text-gray-600"
                                }`}
                              >
                                {shouldShow ? cgpa || "-" : "-"}
                              </td>
                            );
                          })}
                          <td className="px-4 py-4 whitespace-nowrap text-center text-sm font-semibold bg-orange-50 text-orange-900">
                            {record.overallCGPA}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium sticky right-0 bg-white z-10 border-l border-gray-200">
                            <button
                              onClick={() => handleEditAcademicRecord(record)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {uploading && (
          <div className="p-6 border-t border-gray-200 bg-orange-50">
            <div className="flex items-center justify-center">
              <div className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-orange-600 mr-3"></div>
              <span className="text-sm text-orange-800">
                Uploading and processing file...
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AcademicRecordsContent;
