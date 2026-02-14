import { Building2, Database, FileText, GraduationCap, Mail, Phone, Users } from 'lucide-react';
import { auth, db } from '@/config/firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import AcademicRecordsContent from '../components/AcademicRecordsContent';
import AdmissionDetailsContent from '../components/AdmissionDetailsContent';
import AlumniContent from '../components/AlumniContent';
import AlumniLocationContent from '../components/AlumniLocationContent';
import BankDetailsContent from '../components/BankDetailsContent';
import CurrentStudentsContent from '../components/CurrentStudentsContent';
import DocumentsContent from '../components/DocumentsContent';
import EmploymentTypeContent from '../components/EmploymentTypeContent';
import FileManagementContent from '../components/FileManagementContent';
import PreviousSchoolingContent from '../components/PreviousSchoolingContent';
import ProfessionalDetailsContent from '../components/ProfessionalDetailsContent';
import SelfEmployedContent from '../components/SelfEmployedContent';
import StaffHeader from '../components/StaffHeader';
import StaffSidebar from '../components/StaffSidebar';
import StartUpDetailsContent from '../components/StartUpDetailsContent';
import StudentFamilyDetailsContent from '../components/StudentFamilyDetailsContent';
import { signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface StaffData {
  fullName: string;
  email: string;
  phoneNumber: string;
  department: string;
  role: string;
  createdAt: string;
  uid: string;
}

const StaffDashboard = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState('dashboard');
  const [currentUser, setCurrentUser] = useState<StaffData | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    students: 0,
    alumni: 0,
    documents: 0,
    academicRecords: 0,
  });

  useEffect(() => {
    const checkStaffAccess = async () => {
      const user = auth.currentUser;
      if (!user) {
        navigate('/staff/login');
        return;
      }

      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data() as StaffData;
          if (userData.role !== 'staff') {
            await signOut(auth);
            navigate('/staff/login');
            return;
          }
          setCurrentUser(userData);
        } else {
          await signOut(auth);
          navigate('/staff/login');
          return;
        }
      } catch (error) {
        console.error('Error checking staff access:', error);
        navigate('/staff/login');
      } finally {
        setLoading(false);
      }
    };

    checkStaffAccess();
  }, [navigate]);

  useEffect(() => {
    const fetchStats = async () => {
      if (!currentUser?.department) return;

      try {
        // Fetch Students count
        const studentsRef = collection(db, 'currentStudents');
        const studentsQuery = query(studentsRef, where('department', '==', currentUser.department));
        const studentsSnapshot = await getDocs(studentsQuery);

        // Fetch Alumni count
        const alumniRef = collection(db, 'alumni');
        const alumniQuery = query(alumniRef, where('department', '==', currentUser.department));
        const alumniSnapshot = await getDocs(alumniQuery);

        // Fetch Documents count (if documents collection exists with department field)
        const documentsRef = collection(db, 'documents');
        const documentsQuery = query(documentsRef, where('department', '==', currentUser.department));
        const documentsSnapshot = await getDocs(documentsQuery);

        // Fetch Academic Records count
        const academicRecordsRef = collection(db, 'academicRecords');
        const academicRecordsQuery = query(academicRecordsRef, where('department', '==', currentUser.department));
        const academicRecordsSnapshot = await getDocs(academicRecordsQuery);

        setStats({
          students: studentsSnapshot.size,
          alumni: alumniSnapshot.size,
          documents: documentsSnapshot.size,
          academicRecords: academicRecordsSnapshot.size,
        });
      } catch (error) {
        console.error('Error fetching stats:', error);
        // If collections don't exist or queries fail, set defaults
        setStats({
          students: 0,
          alumni: 0,
          documents: 0,
          academicRecords: 0,
        });
      }
    };

    if (currentUser) {
      fetchStats();
    }
  }, [currentUser]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/staff/login');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };


  const getSectionTitle = () => {
    switch (activeSection) {
      case 'dashboard':
        return 'Dashboard Overview';
      case 'students':
        return 'Students Management';
      case 'alumni':
        return 'Alumni Management';
      case 'student-family-details':
        return 'Student Family Details';
      case 'documents':
        return 'Documents';
      case 'bank-details':
        return 'Bank Details';
      case 'file-management':
        return 'File Management';
      case 'admission-details':
        return 'Admission Details';
      case 'previous-schooling':
        return 'Previous Schooling';
      case 'academic-records':
        return 'Academic Records';
      case 'alumni-location':
        return 'Current Location of Alumni';
      case 'employment-type':
        return 'Employment Type';
      case 'startup-details':
        return 'Start Up Details';
      case 'professional-details':
        return 'Professional Details';
      case 'self-employed':
        return 'Self Employed Details';
      default:
        return activeSection;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffSidebar
        isOpen={sidebarOpen}
        isCollapsed={sidebarCollapsed}
        onClose={() => setSidebarOpen(false)}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        currentUser={currentUser}
        onLogout={handleLogout}
        getInitials={getInitials}
      />

      {/* Main Content */}
      <div className={`transition-all duration-300 ${sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
        <StaffHeader
          onMenuClick={() => setSidebarOpen(true)}
          title={getSectionTitle()}
        />

        {/* Content Area */}
        <main className="p-4 lg:p-6">
          {/* Student Management */}
          {activeSection === 'students' && currentUser && (
            <CurrentStudentsContent staffDepartment={currentUser.department} />
          )}

          {/* Alumni Management */}
          {activeSection === 'alumni' && currentUser && (
            <AlumniContent staffDepartment={currentUser.department} />
          )}

          {/* Database Management Sections */}
          {activeSection === 'student-family-details' && currentUser && (
            <StudentFamilyDetailsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'documents' && currentUser && (
            <DocumentsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'bank-details' && currentUser && (
            <BankDetailsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'file-management' && currentUser && (
            <FileManagementContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'admission-details' && currentUser && (
            <AdmissionDetailsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'previous-schooling' && currentUser && (
            <PreviousSchoolingContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'academic-records' && currentUser && (
            <AcademicRecordsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'alumni-location' && currentUser && (
            <AlumniLocationContent staffDepartment={currentUser.department} />
          )}

          {/* Alumni Employment Details Sections */}
          {activeSection === 'employment-type' && currentUser && (
            <EmploymentTypeContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'startup-details' && currentUser && (
            <StartUpDetailsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'professional-details' && currentUser && (
            <ProfessionalDetailsContent staffDepartment={currentUser.department} />
          )}

          {activeSection === 'self-employed' && currentUser && (
            <SelfEmployedContent staffDepartment={currentUser.department} />
          )}

          {/* Dashboard */}
          {activeSection === 'dashboard' && currentUser && (
            <div className="space-y-6">
              {/* Welcome Card */}
              <div className="bg-gradient-to-r from-orange-600 to-amber-700 rounded-lg shadow-lg p-6 text-white">
                <h1 className="text-2xl font-bold mb-2">Welcome, {currentUser.fullName}!</h1>
                <p className="text-orange-100">
                  {currentUser.department} Department
                </p>
              </div>

              {/* Profile Information */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Profile Information</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Users className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Full Name</p>
                      <p className="text-sm text-gray-900">{currentUser.fullName}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Mail className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Email</p>
                      <p className="text-sm text-gray-900">{currentUser.email}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Phone className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Phone Number</p>
                      <p className="text-sm text-gray-900">{currentUser.phoneNumber || 'N/A'}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Building2 className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Department</p>
                      <p className="text-sm text-gray-900">{currentUser.department}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Students</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.students}</p>
                    </div>
                    <div className="w-12 h-12 bg-orange-50 rounded-lg flex items-center justify-center">
                      <Users className="w-6 h-6 text-orange-600" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Alumni</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.alumni}</p>
                    </div>
                    <div className="w-12 h-12 bg-amber-50 rounded-lg flex items-center justify-center">
                      <GraduationCap className="w-6 h-6 text-amber-600" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Documents</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.documents}</p>
                    </div>
                    <div className="w-12 h-12 bg-orange-50 rounded-lg flex items-center justify-center">
                      <FileText className="w-6 h-6 text-orange-600" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Academic Records</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.academicRecords}</p>
                    </div>
                    <div className="w-12 h-12 bg-amber-50 rounded-lg flex items-center justify-center">
                      <Database className="w-6 h-6 text-amber-600" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
};

export default StaffDashboard;

