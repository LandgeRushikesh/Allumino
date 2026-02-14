import { Navigate, useLocation } from 'react-router-dom';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

interface PublicRouteProps {
  children: React.ReactNode;
}

const PublicRoute = ({ children }: PublicRouteProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [checkingRole, setCheckingRole] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      
      if (currentUser) {
        // Check user role from Firestore
        setCheckingRole(true);
        setLoading(true);
        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);
          
          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            setUserRole(userData.role || null);
          } else {
            setUserRole(null);
          }
        } catch (error) {
          console.error('Error fetching user role:', error);
          setUserRole(null);
        } finally {
          setCheckingRole(false);
          setLoading(false);
        }
      } else {
        setUserRole(null);
        setCheckingRole(false);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  if (loading || checkingRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // If user is already authenticated, redirect based on role
  if (user) {
    // Only redirect if we're on a public route (login/signup pages)
    const isPublicPage = location.pathname.includes('/login') || location.pathname.includes('/signup');
    
    if (isPublicPage) {
      // If user is admin, redirect to admin dashboard
      if (userRole === 'admin') {
        return <Navigate to="/admin/dashboard" replace />;
      } else {
        // For non-admin users, redirect to home
        return <Navigate to="/" replace />;
      }
    }
  }

  return <>{children}</>;
};

export default PublicRoute;

