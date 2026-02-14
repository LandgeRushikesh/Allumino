import { collection, getDocs } from 'firebase/firestore';
import { Activity, Award, GraduationCap } from 'lucide-react';
import { useEffect, useState } from 'react';

import { db } from '@/config/firebase';
import UsersTable from './UsersTable';

interface UserData {
  fullName: string;
  email: string;
  phoneNumber: string;
  prnOrStudentId?: string;
  role: string;
  department?: string;
  createdAt: string;
  uid: string;
  status?: string;
}

const ActivePlatformContent = () => {
  const [students, setStudents] = useState<UserData[]>([]);
  const [alumni, setAlumni] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [alumniSearchTerm, setAlumniSearchTerm] = useState('');

  useEffect(() => {
    fetchActiveUsers();
  }, []);

  const fetchActiveUsers = async () => {
    try {
      setLoading(true);
      const studentsData: UserData[] = [];
      const alumniData: UserData[] = [];

      // Fetch all users from users collection
      const usersCollection = collection(db, 'users');
      const usersSnapshot = await getDocs(usersCollection);
      const usersMap = new Map<string, { [key: string]: unknown; uid: string }>();
      
      usersSnapshot.forEach((userDoc) => {
        const userData = userDoc.data();
        if (userData.prnOrStudentId) {
          usersMap.set(userData.prnOrStudentId, {
            ...userData,
            uid: userDoc.id,
          });
        }
      });

      // Fetch from currentStudents collection
      const studentsCollection = collection(db, 'currentStudents');
      const studentsSnapshot = await getDocs(studentsCollection);
      
      studentsSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = data.prnOrStudentId || doc.id;
        const userData = usersMap.get(prnOrStudentId);
        
        // Only include students who have registered (exist in users collection)
        if (userData && userData.role === 'student') {
          studentsData.push({
            fullName: userData.fullName || data.fullName || '',
            email: userData.email || data.email || '',
            phoneNumber: userData.phoneNumber || data.phoneNumber || '',
            prnOrStudentId: prnOrStudentId,
            department: userData.department || data.department || '',
            role: 'student',
            createdAt: userData.createdAt || data.createdAt || new Date().toISOString(),
            uid: userData.uid || doc.id,
          });
        }
      });

      // Fetch from alumni collection
      const alumniCollection = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniCollection);
      
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        const prnOrStudentId = data.prnOrStudentId || doc.id;
        const userData = usersMap.get(prnOrStudentId);
        
        // Only include alumni who have registered (exist in users collection)
        if (userData) {
          alumniData.push({
            fullName: userData.fullName || data.fullName || '',
            email: userData.email || data.email || '',
            phoneNumber: userData.phoneNumber || data.phoneNumber || '',
            prnOrStudentId: prnOrStudentId,
            department: userData.department || data.department || '',
            role: 'alumni',
            createdAt: userData.createdAt || data.createdAt || new Date().toISOString(),
            uid: userData.uid || doc.id,
          });
        }
      });

      setStudents(studentsData);
      setAlumni(alumniData);
    } catch (error) {
      console.error('Error fetching active users:', error);
    } finally {
      setLoading(false);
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

  // Filter students based on search term
  const filteredStudents = students.filter((user) => {
    const searchLower = studentSearchTerm.toLowerCase();
    return (
      user.fullName.toLowerCase().includes(searchLower) ||
      user.email.toLowerCase().includes(searchLower) ||
      (user.prnOrStudentId && user.prnOrStudentId.toLowerCase().includes(searchLower))
    );
  });

  // Filter alumni based on search term
  const filteredAlumni = alumni.filter((user) => {
    const searchLower = alumniSearchTerm.toLowerCase();
    return (
      user.fullName.toLowerCase().includes(searchLower) ||
      user.email.toLowerCase().includes(searchLower) ||
      (user.prnOrStudentId && user.prnOrStudentId.toLowerCase().includes(searchLower))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Activity className="w-6 h-6 text-orange-600" />
              Active on Platform
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              View all active students and alumni who have registered on the platform
            </p>
          </div>
        </div>
      </div>

      {/* Alumni Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-orange-500 to-red-600 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <Award className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">Alumni</h3>
              <p className="text-sm text-white/90">
                {alumni.length} {alumni.length === 1 ? 'alumni' : 'alumni'} registered on platform
              </p>
            </div>
          </div>
        </div>
        <div className="p-6">
          <UsersTable
            users={filteredAlumni}
            loading={loading}
            searchTerm={alumniSearchTerm}
            onSearchChange={setAlumniSearchTerm}
            getInitials={getInitials}
            activeSection="analytics-active-platform"
          />
        </div>
      </div>

      {/* Students Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-500 to-cyan-600 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">Students</h3>
              <p className="text-sm text-white/90">
                {students.length} {students.length === 1 ? 'student' : 'students'} registered on platform
              </p>
            </div>
          </div>
        </div>
        <div className="p-6">
          <UsersTable
            users={filteredStudents}
            loading={loading}
            searchTerm={studentSearchTerm}
            onSearchChange={setStudentSearchTerm}
            getInitials={getInitials}
            activeSection="analytics-active-platform"
          />
        </div>
      </div>
    </div>
  );
};

export default ActivePlatformContent;

