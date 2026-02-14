import * as XLSX from 'xlsx';

import { Download, Edit2, FileDown, FileText, Save, Upload, X } from 'lucide-react';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface DocumentData {
  prnOrStudentId: string;
  panCard: string;
  aadhaarCard: string;
  incomeCertificate: string;
  residentialCertificate: string;
  rationCard: string;
  domicileCertificate: string;
  allotmentConfirmation: string;
  sscMarksheet: string;
  diplomaOrHscCertificate: string;
  leavingCertificate: string;
  casteCertificate: string;
  casteValidityCertificate: string;
  bankPassbook: string;
  ewsCertificate: string;
  photograph: string;
  disabilityCertificate: string;
  gapCertificate: string;
  createdAt?: string;
}

interface DocumentsContentProps {
  staffDepartment: string;
}

const DocumentsContent = ({ staffDepartment }: DocumentsContentProps) => {
  const [documents, setDocuments] = useState<DocumentData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<DocumentData | null>(null);
  const [viewingPdf, setViewingPdf] = useState<{ url: string; title: string } | null>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const documentsData: DocumentData[] = [];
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
      
      const existingDocuments = new Map<string, DocumentData>();
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = doc.id;
        if (validPRNs.has(prnOrStudentId) && data.documents) {
          const docData = data.documents;
          existingDocuments.set(prnOrStudentId, {
            prnOrStudentId: prnOrStudentId,
            panCard: docData.panCard || '',
            aadhaarCard: docData.aadhaarCard || '',
            incomeCertificate: docData.incomeCertificate || '',
            residentialCertificate: docData.residentialCertificate || '',
            rationCard: docData.rationCard || '',
            domicileCertificate: docData.domicileCertificate || '',
            allotmentConfirmation: docData.allotmentConfirmation || '',
            sscMarksheet: docData.sscMarksheet || '',
            diplomaOrHscCertificate: docData.diplomaOrHscCertificate || '',
            leavingCertificate: docData.leavingCertificate || '',
            casteCertificate: docData.casteCertificate || '',
            casteValidityCertificate: docData.casteValidityCertificate || '',
            bankPassbook: docData.bankPassbook || '',
            ewsCertificate: docData.ewsCertificate || '',
            photograph: docData.photograph || '',
            disabilityCertificate: docData.disabilityCertificate || '',
            gapCertificate: docData.gapCertificate || '',
              createdAt: doc.id,
            });
        }
      });

      // Create entries for all valid PRNs (with or without documents)
      validPRNs.forEach((prn) => {
        if (existingDocuments.has(prn)) {
          documentsData.push(existingDocuments.get(prn)!);
          } else {
          // Include students/alumni without documents yet
            documentsData.push({
            prnOrStudentId: prn,
              panCard: '',
              aadhaarCard: '',
              incomeCertificate: '',
              residentialCertificate: '',
              rationCard: '',
              domicileCertificate: '',
              allotmentConfirmation: '',
              sscMarksheet: '',
              diplomaOrHscCertificate: '',
              leavingCertificate: '',
              casteCertificate: '',
              casteValidityCertificate: '',
              bankPassbook: '',
              ewsCertificate: '',
              photograph: '',
              disabilityCertificate: '',
              gapCertificate: '',
            });
        }
      });

      setDocuments(documentsData);
    } catch (err) {
      console.error('Error fetching documents:', err);
      setError('Failed to fetch documents');
    } finally {
      setLoading(false);
    }
  }, [staffDepartment]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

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
          const processedDocuments: DocumentData[] = [];
          const errors: string[] = [];

          for (let i = 0; i < jsonData.length; i++) {
            const row = jsonData[i];
            const prnOrStudentId = String(row['PRN/Student ID'] || row['prnOrStudentId'] || row['PRN'] || '').trim();
            const panCard = String(row['PAN Card'] || row['panCard'] || row['PAN'] || '').trim();
            const aadhaarCard = String(row['Aadhaar Card'] || row['aadhaarCard'] || row['Aadhaar'] || '').trim();
            const incomeCertificate = String(row['Income Certificate'] || row['incomeCertificate'] || '').trim();
            const residentialCertificate = String(row['Residential Certificate'] || row['residentialCertificate'] || '').trim();
            const rationCard = String(row['Ration Card'] || row['rationCard'] || '').trim();
            const domicileCertificate = String(row['Domicile Certificate'] || row['domicileCertificate'] || '').trim();
            const allotmentConfirmation = String(row['Allotment Confirmation'] || row['allotmentConfirmation'] || '').trim();
            const sscMarksheet = String(row['SSC Marksheet'] || row['sscMarksheet'] || row['SSC'] || '').trim();
            const diplomaOrHscCertificate = String(row['Diploma Certificate / HSC Certificate'] || row['Diploma Certificate'] || row['HSC Certificate'] || row['diplomaOrHscCertificate'] || '').trim();
            const leavingCertificate = String(row['Leaving Certificate'] || row['leavingCertificate'] || '').trim();
            const casteCertificate = String(row['Caste Certificate'] || row['casteCertificate'] || '').trim();
            const casteValidityCertificate = String(row['Caste Validity Certificate'] || row['casteValidityCertificate'] || '').trim();
            const bankPassbook = String(row['Bank Passbook'] || row['bankPassbook'] || '').trim();
            const ewsCertificate = String(row['EWS Certificate'] || row['ewsCertificate'] || '').trim();
            const photograph = String(row['Photograph'] || row['photograph'] || '').trim();
            const disabilityCertificate = String(row['Disability Certificate (if applicable)'] || row['Disability Certificate'] || row['disabilityCertificate'] || '').trim();
            const gapCertificate = String(row['Gap Certificate'] || row['gapCertificate'] || '').trim();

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

            processedDocuments.push({
              prnOrStudentId,
              panCard,
              aadhaarCard,
              incomeCertificate,
              residentialCertificate,
              rationCard,
              domicileCertificate,
              allotmentConfirmation,
              sscMarksheet,
              diplomaOrHscCertificate,
              leavingCertificate,
              casteCertificate,
              casteValidityCertificate,
              bankPassbook,
              ewsCertificate,
              photograph,
              disabilityCertificate,
              gapCertificate,
            });
          }

          if (errors.length > 0) {
            setError(`Some rows had errors:\n${errors.join('\n')}`);
          }

          // Save to Firestore - separate collection
          let successCount = 0;
          for (const docData of processedDocuments) {
            try {
              // Check if student/alumni exists
              const currentStudentsRef = collection(db, 'currentStudents');
              const currentStudentsSnapshot = await getDocs(currentStudentsRef);
                const alumniRef = collection(db, 'alumni');
                const alumniSnapshot = await getDocs(alumniRef);
              
              const studentExists = currentStudentsSnapshot.docs.some(
                d => d.id === docData.prnOrStudentId || d.data().prnOrStudentId === docData.prnOrStudentId
              );
              const alumniExists = alumniSnapshot.docs.some(
                d => d.id === docData.prnOrStudentId || d.data().prnOrStudentId === docData.prnOrStudentId
              );

              if (studentExists || alumniExists) {
                // Save to studentData collection with nested documents
                const docRef = doc(db, 'studentData', docData.prnOrStudentId);
                await setDoc(docRef, {
                  prnOrStudentId: docData.prnOrStudentId,
                  documents: {
                    panCard: docData.panCard || null,
                    aadhaarCard: docData.aadhaarCard || null,
                    incomeCertificate: docData.incomeCertificate || null,
                    residentialCertificate: docData.residentialCertificate || null,
                    rationCard: docData.rationCard || null,
                    domicileCertificate: docData.domicileCertificate || null,
                    allotmentConfirmation: docData.allotmentConfirmation || null,
                    sscMarksheet: docData.sscMarksheet || null,
                    diplomaOrHscCertificate: docData.diplomaOrHscCertificate || null,
                    leavingCertificate: docData.leavingCertificate || null,
                    casteCertificate: docData.casteCertificate || null,
                    casteValidityCertificate: docData.casteValidityCertificate || null,
                    bankPassbook: docData.bankPassbook || null,
                    ewsCertificate: docData.ewsCertificate || null,
                    photograph: docData.photograph || null,
                    disabilityCertificate: docData.disabilityCertificate || null,
                    gapCertificate: docData.gapCertificate || null,
                    updatedAt: new Date().toISOString(),
                  },
                  updatedAt: new Date().toISOString(),
                }, { merge: true });
                successCount++;
              } else {
                errors.push(`Student/Alumni with PRN ${docData.prnOrStudentId} not found`);
              }
            } catch (err) {
              console.error(`Error updating documents for ${docData.prnOrStudentId}:`, err);
              errors.push(`Failed to update ${docData.prnOrStudentId}`);
            }
          }

          if (successCount > 0) {
            setSuccess(`Successfully updated ${successCount} document record(s).`);
          }
          await fetchDocuments();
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
          'PAN Card': 'https://example.com/documents/pan.pdf',
          'Aadhaar Card': 'https://example.com/documents/aadhaar.pdf',
          'Income Certificate': 'https://example.com/documents/income.pdf',
          'Residential Certificate': 'https://example.com/documents/residential.pdf',
          'Ration Card': 'https://example.com/documents/ration.pdf',
          'Domicile Certificate': 'https://example.com/documents/domicile.pdf',
          'Allotment Confirmation': 'https://example.com/documents/allotment.pdf',
          'SSC Marksheet': 'https://example.com/documents/ssc.pdf',
          'Diploma Certificate / HSC Certificate': 'https://example.com/documents/hsc.pdf',
          'Leaving Certificate': 'https://example.com/documents/leaving.pdf',
          'Caste Certificate': 'https://example.com/documents/caste.pdf',
          'Caste Validity Certificate': 'https://example.com/documents/caste-validity.pdf',
          'Bank Passbook': 'https://example.com/documents/passbook.pdf',
          'EWS Certificate': 'https://example.com/documents/ews.pdf',
          'Photograph': 'https://example.com/documents/photo.pdf',
          'Disability Certificate (if applicable)': '',
          'Gap Certificate': 'https://example.com/documents/gap.pdf',
        },
      ];

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(templateData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Documents');

      // Generate file name
      const fileName = 'student_documents_template.xlsx';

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
      const exportData = documents.map((docData) => ({
        'PRN/Student ID': docData.prnOrStudentId,
        'PAN Card': docData.panCard || '',
        'Aadhaar Card': docData.aadhaarCard || '',
        'Income Certificate': docData.incomeCertificate || '',
        'Residential Certificate': docData.residentialCertificate || '',
        'Ration Card': docData.rationCard || '',
        'Domicile Certificate': docData.domicileCertificate || '',
        'Allotment Confirmation': docData.allotmentConfirmation || '',
        'SSC Marksheet': docData.sscMarksheet || '',
        'Diploma Certificate / HSC Certificate': docData.diplomaOrHscCertificate || '',
        'Leaving Certificate': docData.leavingCertificate || '',
        'Caste Certificate': docData.casteCertificate || '',
        'Caste Validity Certificate': docData.casteValidityCertificate || '',
        'Bank Passbook': docData.bankPassbook || '',
        'EWS Certificate': docData.ewsCertificate || '',
        'Photograph': docData.photograph || '',
        'Disability Certificate (if applicable)': docData.disabilityCertificate || '',
        'Gap Certificate': docData.gapCertificate || '',
      }));

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Documents');

      // Generate file name with timestamp
      const fileName = `student_documents_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Write and download
      XLSX.writeFile(workbook, fileName);
      setSuccess('File exported successfully!');
    } catch (err) {
      console.error('Error exporting file:', err);
      setError('Failed to export file');
    }
  };

  const handleEditDocument = (docData: DocumentData) => {
    setEditingId(docData.prnOrStudentId);
    setEditFormData({ ...docData });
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

      // Save to studentData collection with nested documents
      const docRef = doc(db, 'studentData', editFormData.prnOrStudentId);
      await setDoc(docRef, {
        prnOrStudentId: editFormData.prnOrStudentId,
        documents: {
          panCard: editFormData.panCard || null,
          aadhaarCard: editFormData.aadhaarCard || null,
          incomeCertificate: editFormData.incomeCertificate || null,
          residentialCertificate: editFormData.residentialCertificate || null,
          rationCard: editFormData.rationCard || null,
          domicileCertificate: editFormData.domicileCertificate || null,
          allotmentConfirmation: editFormData.allotmentConfirmation || null,
          sscMarksheet: editFormData.sscMarksheet || null,
          diplomaOrHscCertificate: editFormData.diplomaOrHscCertificate || null,
          leavingCertificate: editFormData.leavingCertificate || null,
          casteCertificate: editFormData.casteCertificate || null,
          casteValidityCertificate: editFormData.casteValidityCertificate || null,
          bankPassbook: editFormData.bankPassbook || null,
          ewsCertificate: editFormData.ewsCertificate || null,
          photograph: editFormData.photograph || null,
          disabilityCertificate: editFormData.disabilityCertificate || null,
          gapCertificate: editFormData.gapCertificate || null,
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      setSuccess('Documents updated successfully');
      setEditingId(null);
      setEditFormData(null);
      await fetchDocuments();
    } catch (err) {
      console.error('Error updating documents:', err);
      setError('Failed to update documents');
    } finally {
      setLoading(false);
    }
  };

  const handleEditFormChange = (field: keyof DocumentData, value: string) => {
    if (!editFormData) return;
    
    setEditFormData({
      ...editFormData,
      [field]: value,
    });
  };

  const handleViewPdf = (url: string, title: string) => {
    if (!url || url.trim() === '') {
      setError('No document URL available');
      return;
    }
    setViewingPdf({ url, title });
  };

  const documentFields = [
    { key: 'panCard' as keyof DocumentData, label: 'PAN Card' },
    { key: 'aadhaarCard' as keyof DocumentData, label: 'Aadhaar Card' },
    { key: 'incomeCertificate' as keyof DocumentData, label: 'Income Certificate' },
    { key: 'residentialCertificate' as keyof DocumentData, label: 'Residential Certificate' },
    { key: 'rationCard' as keyof DocumentData, label: 'Ration Card' },
    { key: 'domicileCertificate' as keyof DocumentData, label: 'Domicile Certificate' },
    { key: 'allotmentConfirmation' as keyof DocumentData, label: 'Allotment Confirmation' },
    { key: 'sscMarksheet' as keyof DocumentData, label: 'SSC Marksheet' },
    { key: 'diplomaOrHscCertificate' as keyof DocumentData, label: 'Diploma/HSC Certificate' },
    { key: 'leavingCertificate' as keyof DocumentData, label: 'Leaving Certificate' },
    { key: 'casteCertificate' as keyof DocumentData, label: 'Caste Certificate' },
    { key: 'casteValidityCertificate' as keyof DocumentData, label: 'Caste Validity Certificate' },
    { key: 'bankPassbook' as keyof DocumentData, label: 'Bank Passbook' },
    { key: 'ewsCertificate' as keyof DocumentData, label: 'EWS Certificate' },
    { key: 'photograph' as keyof DocumentData, label: 'Photograph' },
    { key: 'disabilityCertificate' as keyof DocumentData, label: 'Disability Certificate' },
    { key: 'gapCertificate' as keyof DocumentData, label: 'Gap Certificate' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Documents</h2>
            <p className="text-sm text-gray-600 mt-1">Manage student documents for {staffDepartment} department</p>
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
              disabled={documents.length === 0 || loading}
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

      {/* Documents Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Document Records</h3>
            <span className="text-sm text-gray-600">
              Total: {documents.length} student(s)
            </span>
          </div>
        </div>

        {loading && !uploading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading documents...</p>
          </div>
        ) : documents.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No document records found</p>
            <p className="text-sm text-gray-500 mt-2">Upload an Excel/CSV file to add documents</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                  {documentFields.map((field) => (
                    <th key={field.key} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      {field.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {documents.map((docData) => (
                  <tr key={docData.prnOrStudentId} className="hover:bg-gray-50">
                    {editingId === docData.prnOrStudentId && editFormData ? (
                      <>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {editFormData.prnOrStudentId}
                        </td>
                        {documentFields.map((field) => (
                          <td key={field.key} className="px-4 py-4 whitespace-nowrap">
                            <input
                              type="url"
                              value={editFormData[field.key] || ''}
                              onChange={(e) => handleEditFormChange(field.key, e.target.value)}
                              className="w-full px-2 py-1 border border-gray-300 rounded text-sm"
                              placeholder={`${field.label} URL`}
                            />
                          </td>
                        ))}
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
                          {docData.prnOrStudentId}
                        </td>
                        {documentFields.map((field) => {
                          const url = docData[field.key];
                          return (
                            <td key={field.key} className="px-4 py-4 whitespace-nowrap">
                              {url ? (
                            <button
                              onClick={() => handleViewPdf(url, field.label)}
                                  className="text-orange-600 hover:text-orange-900 underline text-xs"
                                >
                                  View PDF
                                </button>
                              ) : (
                                <span className="text-sm text-gray-400">-</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => handleEditDocument(docData)}
                              className="text-orange-600 hover:text-orange-900"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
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

      {/* PDF Viewer Modal */}
      {viewingPdf && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">{viewingPdf.title}</h3>
              <button
                onClick={() => setViewingPdf(null)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <iframe
                src={viewingPdf.url}
                className="w-full h-full"
                title={viewingPdf.title}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentsContent;
