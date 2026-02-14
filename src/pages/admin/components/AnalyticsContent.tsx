import { Award, BarChart3, BookOpen, Briefcase, Building2, Calendar, DollarSign, GraduationCap, Mail, TrendingUp, UserCheck, Users } from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from '@/config/firebase';

interface AnalyticsStats {
  // User Statistics
  totalUsers: number;
  students: number;
  alumni: number;
  staff: number;
  admins: number;
  recruiters: number;
  employers: number;
  
  // Department Statistics
  departments: Record<string, {
    students: number;
    alumni: number;
    staff: number;
  }>;
  
  // Employment Statistics
  employedAlumni: number;
  selfEmployedAlumni: number;
  startupFounders: number;
  unemployedAlumni: number;
  
  // Academic Statistics
  totalAcademicRecords: number;
  averageCGPA: number;
  
  // Engagement Statistics
  totalEvents: number;
  totalCampaigns: number;
  totalNewsletters: number;
  totalUpdates: number;
  
  // Recent Activity
  newUsersThisMonth: number;
  newUsersThisWeek: number;
  newUsersToday: number;
}

const AnalyticsContent = () => {
  const [stats, setStats] = useState<AnalyticsStats>({
    totalUsers: 0,
    students: 0,
    alumni: 0,
    staff: 0,
    admins: 0,
    recruiters: 0,
    employers: 0,
    departments: {},
    employedAlumni: 0,
    selfEmployedAlumni: 0,
    startupFounders: 0,
    unemployedAlumni: 0,
    totalAcademicRecords: 0,
    averageCGPA: 0,
    totalEvents: 0,
    totalCampaigns: 0,
    totalNewsletters: 0,
    totalUpdates: 0,
    newUsersThisMonth: 0,
    newUsersThisWeek: 0,
    newUsersToday: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekAgo = new Date(today);
      weekAgo.setDate(weekAgo.getDate() - 7);
      const monthAgo = new Date(today);
      monthAgo.setMonth(monthAgo.getMonth() - 1);

      const analytics: AnalyticsStats = {
        totalUsers: 0,
        students: 0,
        alumni: 0,
        staff: 0,
        admins: 0,
        recruiters: 0,
        employers: 0,
        departments: {},
        employedAlumni: 0,
        selfEmployedAlumni: 0,
        startupFounders: 0,
        unemployedAlumni: 0,
        totalAcademicRecords: 0,
        averageCGPA: 0,
        totalEvents: 0,
        totalCampaigns: 0,
        totalNewsletters: 0,
        totalUpdates: 0,
        newUsersThisMonth: 0,
        newUsersThisWeek: 0,
        newUsersToday: 0,
      };

      // Fetch Students
      const studentsRef = collection(db, 'currentStudents');
      const studentsSnapshot = await getDocs(studentsRef);
      analytics.students = studentsSnapshot.size;
      studentsSnapshot.forEach((doc) => {
        const data = doc.data();
        const dept = data.department || 'Unknown';
        if (!analytics.departments[dept]) {
          analytics.departments[dept] = { students: 0, alumni: 0, staff: 0 };
        }
        analytics.departments[dept].students++;
        
        const createdAt = data.createdAt ? new Date(data.createdAt) : new Date();
        if (createdAt >= today) analytics.newUsersToday++;
        if (createdAt >= weekAgo) analytics.newUsersThisWeek++;
        if (createdAt >= monthAgo) analytics.newUsersThisMonth++;
      });

      // Fetch Alumni
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
      analytics.alumni = alumniSnapshot.size;
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        const dept = data.department || 'Unknown';
        if (!analytics.departments[dept]) {
          analytics.departments[dept] = { students: 0, alumni: 0, staff: 0 };
        }
        analytics.departments[dept].alumni++;
        
        // Employment status
        const employmentType = data.employmentType || '';
        if (employmentType === 'Job') analytics.employedAlumni++;
        else if (employmentType === 'Self Employed') analytics.selfEmployedAlumni++;
        else if (employmentType === 'Founder') analytics.startupFounders++;
        else analytics.unemployedAlumni++;
        
        const createdAt = data.createdAt ? new Date(data.createdAt) : new Date();
        if (createdAt >= today) analytics.newUsersToday++;
        if (createdAt >= weekAgo) analytics.newUsersThisWeek++;
        if (createdAt >= monthAgo) analytics.newUsersThisMonth++;
      });

      // Fetch Users (Staff, Admins)
      const usersRef = collection(db, 'users');
      const usersSnapshot = await getDocs(usersRef);
      usersSnapshot.forEach((doc) => {
        const data = doc.data();
        const role = data.role || '';
        if (role === 'staff') {
          analytics.staff++;
          const dept = data.department || 'Unknown';
          if (!analytics.departments[dept]) {
            analytics.departments[dept] = { students: 0, alumni: 0, staff: 0 };
          }
          analytics.departments[dept].staff++;
        } else if (role === 'admin') {
          analytics.admins++;
        }
        
        const createdAt = data.createdAt ? new Date(data.createdAt) : new Date();
        if (createdAt >= today) analytics.newUsersToday++;
        if (createdAt >= weekAgo) analytics.newUsersThisWeek++;
        if (createdAt >= monthAgo) analytics.newUsersThisMonth++;
      });

      // Fetch Recruiters
      const recruitersRef = collection(db, 'recruiters');
      const recruitersSnapshot = await getDocs(recruitersRef);
      analytics.recruiters = recruitersSnapshot.size;

      // Fetch Employers
      const employersRef = collection(db, 'employers');
      const employersSnapshot = await getDocs(employersRef);
      analytics.employers = employersSnapshot.size;

      // Fetch Academic Records
      const studentDataRef = collection(db, 'studentData');
      const studentDataSnapshot = await getDocs(studentDataRef);
      let totalCGPA = 0;
      let recordsWithCGPA = 0;
      studentDataSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.academicRecords && data.academicRecords.overallCGPA) {
          const cgpa = parseFloat(data.academicRecords.overallCGPA);
          if (!isNaN(cgpa)) {
            totalCGPA += cgpa;
            recordsWithCGPA++;
          }
        }
      });
      analytics.totalAcademicRecords = studentDataSnapshot.size;
      analytics.averageCGPA = recordsWithCGPA > 0 ? totalCGPA / recordsWithCGPA : 0;

      // Fetch Events
      const eventsRef = collection(db, 'events');
      const eventsSnapshot = await getDocs(eventsRef);
      analytics.totalEvents = eventsSnapshot.size;

      // Fetch Campaigns
      const campaignsRef = collection(db, 'fundingCampaigns');
      const campaignsSnapshot = await getDocs(campaignsRef);
      analytics.totalCampaigns = campaignsSnapshot.size;

      // Fetch Newsletters
      const newslettersRef = collection(db, 'newsletters');
      const newslettersSnapshot = await getDocs(newslettersRef);
      analytics.totalNewsletters = newslettersSnapshot.size;

      // Fetch Updates
      const updatesRef = collection(db, 'updates');
      const updatesSnapshot = await getDocs(updatesRef);
      analytics.totalUpdates = updatesSnapshot.size;

      // Calculate total users
      analytics.totalUsers = analytics.students + analytics.alumni + analytics.staff + analytics.admins + analytics.recruiters + analytics.employers;

      setStats(analytics);
    } catch (error) {
      console.error('Error fetching analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading analytics...</p>
        </div>
      </div>
    );
  }

  const departmentEntries = Object.entries(stats.departments).sort((a, b) => {
    const totalA = a[1].students + a[1].alumni + a[1].staff;
    const totalB = b[1].students + b[1].alumni + b[1].staff;
    return totalB - totalA;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-orange-600" />
              College Analytics
            </h2>
            <p className="text-sm text-gray-600 mt-1">Comprehensive statistics and insights about your college</p>
          </div>
        </div>
      </div>

      {/* Overview Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Total Users</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalUsers.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <Users className="w-7 h-7 text-blue-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-blue-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            <span>All registered users</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Students</p>
              <p className="text-3xl font-bold text-gray-900">{stats.students.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-orange-50 rounded-lg flex items-center justify-center">
              <GraduationCap className="w-7 h-7 text-orange-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-orange-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            <span>Current students</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Alumni</p>
              <p className="text-3xl font-bold text-gray-900">{stats.alumni.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-amber-50 rounded-lg flex items-center justify-center">
              <Award className="w-7 h-7 text-amber-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-amber-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            <span>Graduated students</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Staff</p>
              <p className="text-3xl font-bold text-gray-900">{stats.staff.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-purple-50 rounded-lg flex items-center justify-center">
              <UserCheck className="w-7 h-7 text-purple-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-purple-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            <span>Staff members</span>
          </div>
        </div>
      </div>

      {/* Growth Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">New Users Today</p>
              <p className="text-3xl font-bold text-gray-900">{stats.newUsersToday.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-green-50 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-7 h-7 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">New This Week</p>
              <p className="text-3xl font-bold text-gray-900">{stats.newUsersThisWeek.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-7 h-7 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">New This Month</p>
              <p className="text-3xl font-bold text-gray-900">{stats.newUsersThisMonth.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-indigo-50 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-7 h-7 text-indigo-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Department Statistics */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-orange-600" />
          Department Statistics
        </h3>
        {departmentEntries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Department</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Students</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Alumni</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Staff</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Total</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {departmentEntries.map(([dept, data]) => {
                  const total = data.students + data.alumni + data.staff;
                  return (
                    <tr key={dept} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">{dept}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{data.students}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{data.alumni}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{data.staff}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-gray-900">{total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-gray-500 text-center py-8">No department data available</p>
        )}
      </div>

      {/* Employment Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Employed Alumni</p>
              <p className="text-3xl font-bold text-gray-900">{stats.employedAlumni.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-green-50 rounded-lg flex items-center justify-center">
              <Briefcase className="w-7 h-7 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Self Employed</p>
              <p className="text-3xl font-bold text-gray-900">{stats.selfEmployedAlumni.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <Users className="w-7 h-7 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Startup Founders</p>
              <p className="text-3xl font-bold text-gray-900">{stats.startupFounders.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-purple-50 rounded-lg flex items-center justify-center">
              <Building2 className="w-7 h-7 text-purple-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Unemployed</p>
              <p className="text-3xl font-bold text-gray-900">{stats.unemployedAlumni.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-gray-50 rounded-lg flex items-center justify-center">
              <Users className="w-7 h-7 text-gray-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Academic & Engagement Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Academic Records</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalAcademicRecords.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-indigo-50 rounded-lg flex items-center justify-center">
              <BookOpen className="w-7 h-7 text-indigo-600" />
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-2">
            Avg CGPA: {stats.averageCGPA.toFixed(2)}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Events</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalEvents.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-orange-50 rounded-lg flex items-center justify-center">
              <Calendar className="w-7 h-7 text-orange-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Funding Campaigns</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalCampaigns.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-amber-50 rounded-lg flex items-center justify-center">
              <DollarSign className="w-7 h-7 text-amber-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Newsletters</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalNewsletters.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <Mail className="w-7 h-7 text-blue-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Additional Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">T.P.O</p>
              <p className="text-3xl font-bold text-gray-900">{stats.recruiters.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-cyan-50 rounded-lg flex items-center justify-center">
              <Briefcase className="w-7 h-7 text-cyan-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Employers</p>
              <p className="text-3xl font-bold text-gray-900">{stats.employers.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-emerald-50 rounded-lg flex items-center justify-center">
              <Building2 className="w-7 h-7 text-emerald-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Latest Updates</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalUpdates.toLocaleString()}</p>
            </div>
            <div className="w-14 h-14 bg-purple-50 rounded-lg flex items-center justify-center">
              <Mail className="w-7 h-7 text-purple-600" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsContent;

