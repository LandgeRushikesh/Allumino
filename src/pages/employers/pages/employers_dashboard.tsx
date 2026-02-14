import { auth, db } from '@/config/firebase';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { Briefcase, Building2, FileText, Users } from 'lucide-react';
import { useEffect, useState } from 'react';

import { signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import CompanyDetailsContent from '../components/CompanyDetailsContent';
import EmployerHeader from '../components/EmployerHeader';
import EmployerSidebar from '../components/EmployerSidebar';
import PostJobsContent from '../components/PostJobsContent';

interface EmployerData {
  fullName: string;
  email: string;
  phoneNumber: string;
  companyName?: string;
  department: string;
  role: string;
  createdAt: string;
  uid: string;
}

interface ApplicationData {
  id: string;
  studentName: string;
  studentEmail: string;
  studentPRN: string;
  jobTitle: string;
  appliedAt: string;
  status?: string;
}

const EmployersDashboard = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState('dashboard');
  const [currentUser, setCurrentUser] = useState<EmployerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    jobsPosted: 0,
    totalApplications: 0,
    pendingApplications: 0,
    recentApplications: 0,
  });
  const [recentApplications, setRecentApplications] = useState<ApplicationData[]>([]);

  useEffect(() => {
    const checkEmployerAccess = async () => {
      const user = auth.currentUser;
      if (!user) {
        navigate('/employers/login');
        return;
      }

      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data() as EmployerData;
          if (userData.role !== 'employer') {
            await signOut(auth);
            navigate('/employers/login');
            return;
          }
          setCurrentUser(userData);
        } else {
          await signOut(auth);
          navigate('/employers/login');
          return;
        }
      } catch (error) {
        console.error('Error checking employer access:', error);
        navigate('/employers/login');
      } finally {
        setLoading(false);
      }
    };

    checkEmployerAccess();
  }, [navigate]);

  useEffect(() => {
    const fetchStats = async () => {
      if (!currentUser?.uid) return;

      try {
        // Fetch jobs count
        const jobsRef = collection(db, 'employers', currentUser.uid, 'jobs');
        const jobsSnapshot = await getDocs(jobsRef);
        const jobs = jobsSnapshot.docs;
        
        let totalApplications = 0;
        let pendingApplications = 0;
        const allApplications: ApplicationData[] = [];

        // Fetch applications for each job
        for (const jobDoc of jobs) {
          const applicationsRef = collection(db, 'employers', currentUser.uid, 'jobs', jobDoc.id, 'applications');
          const applicationsSnapshot = await getDocs(applicationsRef);
          const applications = applicationsSnapshot.docs;
          
          totalApplications += applications.length;
          
          applications.forEach((appDoc) => {
            const appData = appDoc.data();
            const jobData = jobDoc.data();
            
            if (appData.status === 'pending' || !appData.status) {
              pendingApplications++;
            }
            
            allApplications.push({
              id: appDoc.id,
              studentName: appData.studentName || appData.fullName || 'Unknown',
              studentEmail: appData.studentEmail || appData.email || '',
              studentPRN: appData.studentPRN || appData.prnOrStudentId || '',
              jobTitle: jobData.title || 'Unknown Job',
              appliedAt: appData.appliedAt || appData.createdAt || new Date().toISOString(),
              status: appData.status || 'pending',
            });
          });
        }

        // Sort by date (most recent first) and get top 5
        const sortedApplications = allApplications
          .sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime())
          .slice(0, 5);

        setRecentApplications(sortedApplications);
        
        setStats({
          jobsPosted: jobs.length,
          totalApplications,
          pendingApplications,
          recentApplications: sortedApplications.length,
        });
      } catch (error) {
        console.error('Error fetching stats:', error);
      }
    };

    if (currentUser) {
      fetchStats();
    }
  }, [currentUser]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/employers/login');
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
      case 'company-details':
        return 'Company Details';
      case 'post-jobs':
        return 'Post Jobs';
      default:
        return activeSection;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <EmployerSidebar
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
        <EmployerHeader
          onMenuClick={() => setSidebarOpen(true)}
          title={getSectionTitle()}
        />

        {/* Content Area */}
        <main className="p-4 lg:p-6">
          {/* Dashboard */}
          {activeSection === 'dashboard' && currentUser && (
            <div className="space-y-6">
              {/* Welcome Card */}
              <div className="bg-gradient-to-r from-orange-600 to-amber-700 rounded-lg shadow-lg p-6 text-white">
                <h2 className="text-2xl font-bold mb-2">
                  Welcome back, {currentUser.fullName}!
                </h2>
                <p className="text-orange-100">
                  {currentUser.companyName ? `Managing ${currentUser.companyName}` : 'Manage your job postings and applications'}
                </p>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Jobs Posted */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-600">Jobs Posted</p>
                      <p className="text-3xl font-bold text-gray-900 mt-2">{stats.jobsPosted}</p>
                    </div>
                    <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                      <Briefcase className="w-6 h-6 text-orange-600" />
                    </div>
                  </div>
                </div>

                {/* Total Applications */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-600">Total Applications</p>
                      <p className="text-3xl font-bold text-gray-900 mt-2">{stats.totalApplications}</p>
                    </div>
                    <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                      <FileText className="w-6 h-6 text-amber-600" />
                    </div>
                  </div>
                </div>

                {/* Pending Applications */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-600">Pending Applications</p>
                      <p className="text-3xl font-bold text-gray-900 mt-2">{stats.pendingApplications}</p>
                    </div>
                    <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                      <Users className="w-6 h-6 text-orange-600" />
                    </div>
                  </div>
                </div>

                {/* Recent Applications */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-600">Recent (Last 5)</p>
                      <p className="text-3xl font-bold text-gray-900 mt-2">{stats.recentApplications}</p>
                    </div>
                    <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                      <FileText className="w-6 h-6 text-amber-600" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Applications Table */}
              {recentApplications.length > 0 && (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                  <div className="p-6 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Recent Applications</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Student Name</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">PRN</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Job Title</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Applied Date</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {recentApplications.map((application) => (
                          <tr key={application.id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                              {application.studentName}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                              {application.studentPRN}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                              {application.jobTitle}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm">
                              <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                                application.status === 'pending' || !application.status
                                  ? 'bg-orange-100 text-orange-800'
                                  : application.status === 'accepted'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-red-100 text-red-800'
                              }`}>
                                {application.status || 'Pending'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                              {new Date(application.appliedAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Quick Actions */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    onClick={() => setActiveSection('company-details')}
                    className="flex items-center gap-3 p-4 border border-gray-200 rounded-lg hover:bg-orange-50 hover:border-orange-200 transition-colors text-left"
                  >
                    <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                      <Building2 className="w-5 h-5 text-orange-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">Company Details</p>
                      <p className="text-sm text-gray-600">Update your company information</p>
                    </div>
                  </button>

                  <button
                    onClick={() => setActiveSection('post-jobs')}
                    className="flex items-center gap-3 p-4 border border-gray-200 rounded-lg hover:bg-orange-50 hover:border-orange-200 transition-colors text-left"
                  >
                    <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                      <Briefcase className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">Post New Job</p>
                      <p className="text-sm text-gray-600">Create a new job posting</p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Company Details */}
          {activeSection === 'company-details' && currentUser && (
            <CompanyDetailsContent currentUser={currentUser} />
          )}

          {/* Post Jobs */}
          {activeSection === 'post-jobs' && currentUser && (
            <PostJobsContent currentUser={currentUser} />
          )}
        </main>
      </div>
    </div>
  );
};

export default EmployersDashboard;

