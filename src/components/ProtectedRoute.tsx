import { User, onAuthStateChanged, reload, signOut } from 'firebase/auth';
import { auth, db } from '@/config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { Navigate } from 'react-router-dom';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [userDataExists, setUserDataExists] = useState(false);
  const [checkingUserData, setCheckingUserData] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        // INSTANT CHECK: Reload user immediately without delay for faster verification
        let updatedUser: User | null = currentUser;
        try {
          await reload(currentUser);
          updatedUser = auth.currentUser;
          
          if (!updatedUser) {
            setUser(null);
            setCheckingUserData(false);
            setLoading(false);
            setUserRole(null);
            setUserDataExists(false);
            return;
          }
          
          setUser(updatedUser);
          
          if (updatedUser) {
            // Check if user data exists in users collection and get role
            setCheckingUserData(true);
            try {
              const userDocRef = doc(db, 'users', updatedUser.uid);
              const userDocSnap = await getDoc(userDocRef);
              
              if (userDocSnap.exists()) {
                setUserDataExists(true);
                const userData = userDocSnap.data();
                const role = userData.role || null;
                setUserRole(role);
                
                // FALLBACK: If role not set but PRN exists, check currentStudents/alumni
                if (!role && userData.prnOrStudentId) {
                  try {
                    const currentStudentRef = doc(db, 'currentStudents', userData.prnOrStudentId);
                    const currentStudentDoc = await getDoc(currentStudentRef);
                    const alumniRef = doc(db, 'alumni', userData.prnOrStudentId);
                    const alumniDoc = await getDoc(alumniRef);
                    
                    if (currentStudentDoc.exists()) {
                      setUserRole('student');
                    } else if (alumniDoc.exists()) {
                      setUserRole('alumni');
                    }
                  } catch (err) {
                    console.error('Error checking student/alumni status:', err);
                  }
                }
              } else {
                setUserDataExists(false);
                setUserRole(null);
              }
            } catch (error) {
              console.error('Error checking user data:', error);
              setUserDataExists(false);
              setUserRole(null);
            } finally {
              setCheckingUserData(false);
              setLoading(false);
            }
          }
        } catch (error) {
          console.error('Error reloading user:', error);
          // If reload fails, use the current user but still check verification
      setUser(currentUser);
          setCheckingUserData(false);
          setLoading(false);
        }
      } else {
        setUser(null);
        setCheckingUserData(false);
      setLoading(false);
        setUserRole(null);
        setUserDataExists(false);
      }
    });

    return () => unsubscribe();
  }, []);

  if (loading || checkingUserData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-orange-50 to-amber-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Email verification is ONLY required for regular users (students/alumni)
  // Admin, staff, employers, and recruiters don't need email verification
  const isRegularUser = userRole === 'student' || userRole === 'alumni';
  
  // CRITICAL: Enforce email verification for regular users
  // If user is a student/alumni and email is not verified, redirect to login immediately
  // This check happens BEFORE any other checks to ensure security
  if (user && isRegularUser) {
    // Quick check - if not verified, block immediately
    if (!user.emailVerified) {
      // Sign out immediately and redirect
      signOut(auth).catch(console.error);
      return <Navigate to="/login?error=email-not-verified" replace />;
    }
  }

  // Check if user data exists in users collection
  // If not, user needs to complete the signup process by logging in
  // This check applies to regular users only (admin/staff/employer/recruiter are created directly in users collection)
  if (isRegularUser && !userDataExists) {
    return <Navigate to="/login?error=account-incomplete" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;

