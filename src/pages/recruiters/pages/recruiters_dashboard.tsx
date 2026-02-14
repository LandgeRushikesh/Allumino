import { auth, db } from '@/config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { Briefcase, Building2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';

import { signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import AddEmployersContent from '../components/AddEmployersContent';
import CompanyDetailsContent from '../components/CompanyDetailsContent';
import JobsPostingContent from '../components/JobsPostingContent';
import RecruiterHeader from '../components/RecruiterHeader';
import RecruiterSidebar from '../components/RecruiterSidebar';

interface RecruiterData {
  fullName: string;
  email: string;
  phoneNumber: string;
  companyName?: string;
  department: string;
  role: string;
  createdAt: string;
  uid: string;
}

const RecruitersDashboard = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState('dashboard');
  const [currentUser, setCurrentUser] = useState<RecruiterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    jobsPosted: 0,
    applications: 0,
  });

  useEffect(() => {
    const checkRecruiterAccess = async () => {
      const user = auth.currentUser;
      if (!user) {
        navigate('/recruiters/login');
        return;
      }

      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data() as RecruiterData;
          if (userData.role !== 'recruiter') {
            await signOut(auth);
            navigate('/recruiters/login');
            return;
          }
          setCurrentUser(userData);
        } else {
          await signOut(auth);
          navigate('/recruiters/login');
          return;
        }
      } catch (error) {
        console.error('Error checking recruiter access:', error);
        navigate('/recruiters/login');
      } finally {
        setLoading(false);
      }
    };

    checkRecruiterAccess();
  }, [navigate]);

  useEffect(() => {
    const fetchStats = async () => {
      if (!currentUser?.uid) return;

      try {
        // Fetch jobs count
        const { collection, getDocs } = await import('firebase/firestore');
        const jobsRef = collection(db, 'recruiters', currentUser.uid, 'jobs');
        const jobsSnapshot = await getDocs(jobsRef);
        
        setStats({
          jobsPosted: jobsSnapshot.size,
          applications: 0, // TODO: Implement applications count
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
      navigate('/recruiters/login');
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
      case 'jobs-posting':
        return 'Jobs Posting';
      case 'add-employers':
        return 'Add Employers';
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
      <RecruiterSidebar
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
        <RecruiterHeader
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
                  {currentUser.companyName ? `Managing ${currentUser.companyName}` : 'Manage your job postings and company profile'}
                </p>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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

                {/* Applications */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-600">Applications</p>
                      <p className="text-3xl font-bold text-gray-900 mt-2">{stats.applications}</p>
                    </div>
                    <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                      <Users className="w-6 h-6 text-amber-600" />
                    </div>
                  </div>
                </div>
              </div>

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
                    onClick={() => setActiveSection('jobs-posting')}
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

          {/* Jobs Posting */}
          {activeSection === 'jobs-posting' && currentUser && (
            <JobsPostingContent currentUser={currentUser} />
          )}

          {/* Add Employers */}
          {activeSection === 'add-employers' && currentUser && (
            <AddEmployersContent currentUser={currentUser} />
          )}
        </main>
      </div>
    </div>
  );
};

export default RecruitersDashboard;

