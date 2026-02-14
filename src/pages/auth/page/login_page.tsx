import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { auth, db } from '@/config/firebase';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { reload, sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

const LoginPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check for errors from URL
  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (errorParam === 'email-not-verified') {
      setError('🔒 Access Denied: Email Not Verified\n\n⚠️ Your email address has not been verified yet.\n\nTo access the dashboard, you must verify your email address first.\n\n📧 Please check your inbox (and spam/junk folder) for the verification email and click the verification link.');
    } else if (errorParam === 'account-incomplete') {
      setError('⚠️ Account Setup Incomplete\n\nYour account is not fully set up yet.\n\nPlease complete your account setup to continue.');
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    setLoading(true);

    try {
      // Sign in with email and password
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      let user = userCredential.user;

      // CRITICAL: Check email verification IMMEDIATELY - before ANY other operations
      // Reload user to get latest verification status
      try {
        await reload(user);
        user = auth.currentUser!;
      } catch (reloadError) {
        console.error('Error reloading user:', reloadError);
        // If reload fails, still check with current user
      }

      // ABSOLUTE FIRST CHECK: If email is not verified, determine if user needs verification
      if (!user || !user.emailVerified) {
        // Quickly check user's role to determine if verification is required
        // Only students/alumni need email verification
        const [userDocSnap, pendingUserDocSnap] = await Promise.all([
          getDoc(doc(db, 'users', user.uid)),
          getDoc(doc(db, 'pendingUsers', user.uid))
        ]);
        
        let isRegularUser = false;
        let checkPrnOrStudentId: string | null = null;
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          const userRole = userData.role || null;
          checkPrnOrStudentId = userData.prnOrStudentId || null;
          isRegularUser = userRole === 'student' || userRole === 'alumni';
        } else if (pendingUserDocSnap.exists()) {
          const pendingData = pendingUserDocSnap.data();
          const userRole = pendingData.role || null;
          checkPrnOrStudentId = pendingData.prnOrStudentId || null;
          isRegularUser = userRole === 'student' || userRole === 'alumni';
        }
        
        // FALLBACK: If role not found but PRN exists, check currentStudents/alumni
        if (!isRegularUser && checkPrnOrStudentId) {
          try {
            const [currentStudentDoc, alumniDoc] = await Promise.all([
              getDoc(doc(db, 'currentStudents', checkPrnOrStudentId)),
              getDoc(doc(db, 'alumni', checkPrnOrStudentId))
            ]);
            
            if (currentStudentDoc.exists() || alumniDoc.exists()) {
              isRegularUser = true;
            }
          } catch (err) {
            console.error('Error checking student/alumni status:', err);
          }
        }

        // CRITICAL: If user is student/alumni and email is NOT verified, BLOCK IMMEDIATELY
        // This prevents ANY navigation or further processing
        if (isRegularUser) {
          // Send verification email
          try {
            await sendEmailVerification(user);
          } catch (e) {
            console.error('Error sending verification email:', e);
          }
          
          // Sign out the user IMMEDIATELY to prevent any access
          await signOut(auth);
          
          // Show clear, detailed error message
          setError('🔒 Login Blocked: Email Not Verified\n\n⚠️ Your email address has not been verified yet.\n\nTo access your account, you must verify your email address first.\n\n📧 A verification email has been sent to your inbox.\n\n📋 Please follow these steps:\n1. Check your email inbox (and spam/junk folder)\n2. Click the verification link in the email\n3. Return here and try logging in again\n\n❌ You cannot access the dashboard until your email is verified.');
          setLoading(false);
          return; // CRITICAL: Return immediately - prevent ANY navigation or further execution
        }
        // If not a regular user (admin/staff/etc), continue with login even if email not verified
      }

      // At this point, either:
      // 1. Email is verified, OR
      // 2. User is not a student/alumni (admin/staff/etc don't need verification)
      // Continue with login process

      // Get user data for processing
      const userDocRef = doc(db, 'users', user.uid);
      const userDocSnap = await getDoc(userDocRef);
      const pendingUserDocRef = doc(db, 'pendingUsers', user.uid);
      const pendingUserDocSnap = await getDoc(pendingUserDocRef);
      
      let userRole: string | null = null;
      let isRegularUser = false;
      
      if (userDocSnap.exists()) {
        const userData = userDocSnap.data();
        userRole = userData.role || null;
        isRegularUser = userRole === 'student' || userRole === 'alumni';
      } else if (pendingUserDocSnap.exists()) {
        const pendingData = pendingUserDocSnap.data();
        userRole = pendingData.role || null;
        isRegularUser = userRole === 'student' || userRole === 'alumni';
      }
      
      // FINAL VERIFICATION CHECK: Double-check email verification for regular users
      // This is a safety check to ensure we never navigate if email is not verified
      if (isRegularUser && (!user || !user.emailVerified)) {
        await signOut(auth);
        setError('🔒 Login Failed: Email Verification Required\n\n⚠️ Your email address has not been verified.\n\nPlease verify your email address before attempting to login.\n\n📧 Check your inbox for the verification email and click the verification link.');
        setLoading(false);
        return; // Block navigation
      }

      // Email is verified (or user is not a student/alumni) - now handle user data
      if (!userDocSnap.exists()) {
        // User data doesn't exist in users collection - check pendingUsers
        if (pendingUserDocSnap.exists()) {
          // Move data from pendingUsers to users collection
          const pendingData = pendingUserDocSnap.data();
          await setDoc(userDocRef, {
            ...pendingData,
            emailVerified: true,
            createdAt: new Date().toISOString(),
          });

          // Delete from pendingUsers
          await deleteDoc(pendingUserDocRef);
        } else {
          // No pending data found - this shouldn't happen for regular users, but handle gracefully
          if (isRegularUser) {
            console.error('User verified but no signup data found');
            setError('⚠️ Account Data Missing\n\nYour email is verified, but your account data is missing.\n\nPlease contact support for assistance.');
            await signOut(auth);
            setLoading(false);
            return;
          }
          // For admin/staff/employers/recruiters, this is normal - they're created directly
        }
      } else {
        // User data exists - just update emailVerified status if it's a regular user
        if (isRegularUser) {
          await setDoc(userDocRef, {
            emailVerified: true,
          }, { merge: true });
        }
      }

      // FINAL CHECK: Ensure user is still authenticated and verified before navigation
      const preNavigateCheck = auth.currentUser;
      if (!preNavigateCheck || preNavigateCheck.uid !== user.uid) {
        setError('⚠️ Session Expired\n\nYour session has expired. Please try logging in again.');
        setLoading(false);
        return;
      }

      // ABSOLUTE FINAL CHECK: For regular users, verify email one more time before navigation
      if (isRegularUser && !preNavigateCheck.emailVerified) {
        await signOut(auth);
        setError('🔒 Login Blocked: Email Not Verified\n\n⚠️ Your email address has not been verified.\n\nYou cannot access the dashboard until you verify your email address.\n\n📧 Please check your inbox and click the verification link.');
        setLoading(false);
        return; // Block navigation completely
      }

      // Navigate to home page after successful login
      navigate('/');
    } catch (err) {
      // Handle Firebase errors with clear, user-friendly messages
      let errorMessage = '❌ Login Failed\n\nAn error occurred during login. Please try again.';
      
      if (err && typeof err === 'object' && 'code' in err) {
        const firebaseError = err as { code: string; message?: string };
        switch (firebaseError.code) {
        case 'auth/user-not-found':
          errorMessage = '❌ Account Not Found\n\nNo account found with this email address.\n\nPlease check your email address or sign up for a new account.';
          break;
        case 'auth/wrong-password':
          errorMessage = '❌ Incorrect Password\n\nThe password you entered is incorrect.\n\nPlease check your password and try again.';
          break;
        case 'auth/invalid-email':
          errorMessage = '❌ Invalid Email Address\n\nThe email address you entered is not valid.\n\nPlease check your email address and try again.';
          break;
        case 'auth/user-disabled':
          errorMessage = '⚠️ Account Disabled\n\nThis account has been disabled.\n\nPlease contact support for assistance.';
          break;
        case 'auth/too-many-requests':
          errorMessage = '⚠️ Too Many Attempts\n\nToo many failed login attempts.\n\nPlease wait a few minutes and try again later.';
          break;
        case 'auth/network-request-failed':
          errorMessage = '⚠️ Network Error\n\nUnable to connect to the server.\n\nPlease check your internet connection and try again.';
          break;
        case 'auth/invalid-credential':
          errorMessage = '❌ Invalid Credentials\n\nThe email or password you entered is incorrect.\n\nPlease check your credentials and try again.';
          break;
        default:
          errorMessage = `❌ Login Error\n\n${firebaseError.message || 'An error occurred during login. Please try again.'}`;
        }
      } else if (err instanceof Error) {
        errorMessage = `❌ Login Error\n\n${err.message}`;
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-orange-50 to-amber-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full">
        {/* Logo and Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-orange-600 via-orange-700 to-orange-700 rounded-2xl shadow-lg mb-4">
            <span className="text-white font-bold text-2xl">A</span>
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Welcome back
          </h2>
          <p className="text-gray-600">Sign in to your Allumino account</p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
          <div className="px-6 py-8">
            {/* Error Message */}
            {error && (
              <div className="mb-4 p-4 bg-red-50 border-l-4 border-red-500 rounded-lg">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3 flex-1">
                    <p className="text-sm font-medium text-red-800 whitespace-pre-line">{error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email Field */}
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                  Email address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Mail className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Lock className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Me and Forgot Password */}
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <input
                    id="remember-me"
                    name="remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded cursor-pointer"
                  />
                  <label htmlFor="remember-me" className="ml-2 block text-sm text-gray-700 cursor-pointer">
                    Remember me
                  </label>
                </div>

                <div className="text-sm">
                  <a
                    href="#"
                    className="font-medium text-orange-600 hover:text-orange-500"
                  >
                    Forgot password?
                  </a>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center px-4 py-3 border border-transparent rounded-lg shadow-sm text-sm font-semibold text-white bg-gradient-to-r from-orange-600 to-orange-600 hover:from-orange-700 hover:to-orange-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Signing in...
                  </span>
                ) : (
                  'Sign in to your account'
                )}
              </button>
            </form>
          </div>

          {/* Sign Up Link */}
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100">
            <p className="text-center text-sm text-gray-600">
              Don't have an account?{' '}
              <a
                href="/signup"
                className="font-semibold text-orange-600 hover:text-orange-500"
              >
                Sign up for free
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;

