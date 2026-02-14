import { CreditCard, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react';
import { auth, db } from '@/config/firebase';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { createUserWithEmailAndPassword, sendEmailVerification, signOut, updateProfile } from 'firebase/auth';

import { useNavigate } from 'react-router-dom';
import { useState } from 'react';

const SignupPage = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    prnOrStudentId: '',
  });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  // Helper function to extract first name from full name
  const getFirstName = (fullName: string): string => {
    if (!fullName || fullName.trim() === '') return '';
    const nameParts = fullName.trim().split(/\s+/);
    return nameParts[0].toLowerCase();
  };

  // Helper function to check if names match (case-insensitive, checks first name)
  const namesMatch = (name1: string, name2: string): boolean => {
    const firstName1 = getFirstName(name1);
    const firstName2 = getFirstName(name2);
    return firstName1 === firstName2 && firstName1 !== '';
  };

  // Validate PRN and name against currentStudents and alumni
  const validatePRNAndName = async (prnOrStudentId: string, fullName: string): Promise<{ isValid: boolean; error?: string; isAlumni?: boolean }> => {
    try {
      // Check in currentStudents collection
      const currentStudentsRef = collection(db, 'currentStudents');
      const currentStudentsSnapshot = await getDocs(currentStudentsRef);
      
      for (const docSnap of currentStudentsSnapshot.docs) {
        const data = docSnap.data();
        if (data.prnOrStudentId === prnOrStudentId || docSnap.id === prnOrStudentId) {
          // PRN found, now verify name
          const studentName = data.fullName || '';
          if (namesMatch(studentName, fullName)) {
            return { isValid: true, isAlumni: false };
          } else {
            return {
              isValid: false,
              error: `Name does not match. Expected name starting with "${getFirstName(studentName).charAt(0).toUpperCase() + getFirstName(studentName).slice(1)}" for PRN ${prnOrStudentId}.`
            };
          }
        }
      }

      // Check in alumni collection
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
      
      for (const docSnap of alumniSnapshot.docs) {
        const data = docSnap.data();
        if (data.prnOrStudentId === prnOrStudentId || docSnap.id === prnOrStudentId) {
          // PRN found, now verify name
          const alumniName = data.fullName || '';
          if (namesMatch(alumniName, fullName)) {
            return { isValid: true, isAlumni: true };
          } else {
            return {
              isValid: false,
              error: `Name does not match. Expected name starting with "${getFirstName(alumniName).charAt(0).toUpperCase() + getFirstName(alumniName).slice(1)}" for PRN ${prnOrStudentId}.`
            };
          }
        }
      }

      // PRN not found in either collection
      return {
        isValid: false,
        error: `PRN/Student ID "${prnOrStudentId}" not found in current students or alumni records. Please verify your PRN or contact administration.`
      };
    } catch (err) {
      console.error('Error validating PRN and name:', err);
      return {
        isValid: false,
        error: 'Error validating PRN. Please try again or contact support.'
      };
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    if (!acceptTerms) {
      setError('Please accept the terms and conditions');
      return;
    }

    // Basic password validation
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    // Validate PRN and name
    if (!formData.prnOrStudentId || !formData.fullName) {
      setError('Please enter both PRN/Student ID and Name');
      return;
    }

    setValidating(true);
    setLoading(true);

    try {
      // Validate PRN and name before creating account
      const validation = await validatePRNAndName(formData.prnOrStudentId.trim(), formData.fullName.trim());
      
      if (!validation.isValid) {
        setError(validation.error || 'PRN/Student ID or Name validation failed');
        setLoading(false);
        setValidating(false);
        return;
      }

      setValidating(false);

      // Check if there's already a pending user with this email
      const pendingUsersRef = collection(db, 'pendingUsers');
      const pendingUsersQuery = query(pendingUsersRef, where('email', '==', formData.email));
      const pendingUsersSnapshot = await getDocs(pendingUsersQuery);
      
      if (!pendingUsersSnapshot.empty) {
        setError('An account with this email is already pending verification. Please check your email inbox or contact support if you need assistance.');
        setLoading(false);
        return;
      }

      // Create user with email and password
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        formData.email,
        formData.password
      );

      const user = userCredential.user;

      // Update user profile with display name
      await updateProfile(user, {
        displayName: formData.fullName,
      });

      // Send email verification
      await sendEmailVerification(user);

      // Store signup data temporarily in pendingUsers collection (not in users collection yet)
      // This data will be moved to users collection only after email verification
      await setDoc(doc(db, 'pendingUsers', user.uid), {
        fullName: formData.fullName,
        email: formData.email,
        phoneNumber: formData.phoneNumber,
        prnOrStudentId: formData.prnOrStudentId.trim(),
        role: validation.isAlumni ? 'alumni' : 'student',
        createdAt: new Date().toISOString(),
        uid: user.uid,
      });

      // Sign out the user immediately so they must verify email before logging in
      await signOut(auth);

      // Show email verification message instead of navigating
      setEmailSent(true);
    } catch (err) {
      // Handle Firebase errors
      let errorMessage = 'An error occurred during signup. Please try again.';
      
      if (err && typeof err === 'object' && 'code' in err) {
        const firebaseError = err as { code: string; message?: string };
        switch (firebaseError.code) {
        case 'auth/email-already-in-use':
          errorMessage = 'This email is already registered. Please use a different email or sign in.';
          break;
        case 'auth/invalid-email':
          errorMessage = 'Invalid email address. Please check your email and try again.';
          break;
        case 'auth/weak-password':
          errorMessage = 'Password is too weak. Please use a stronger password.';
          break;
        case 'auth/network-request-failed':
          errorMessage = 'Network error. Please check your connection and try again.';
          break;
        default:
          errorMessage = firebaseError.message || errorMessage;
        }
      } else if (err instanceof Error) {
        errorMessage = err.message;
      }
      
      setError(errorMessage);
      setValidating(false);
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
          <h2 className="text-3xl font-bold text-gray-900 mb-2">Create your account</h2>
          <p className="text-gray-600">Join Allumino and start your journey</p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
          <div className="px-6 py-8">
            {/* Error Message */}
            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            {/* Email Verification Success Message */}
            {emailSent && (
              <div className="mb-4 p-4 bg-green-50 border-l-4 border-green-500 rounded-lg">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3 flex-1">
                    <p className="text-sm font-semibold text-green-800 mb-2">Verification Email Sent!</p>
                    <p className="text-sm text-green-700 mb-2">
                      We've sent a verification email to <strong className="font-semibold">{formData.email}</strong>. 
                    </p>
                    <p className="text-sm text-green-700 mb-2">
                      <strong>Important:</strong> Please check your inbox (and spam folder) and click the verification link to activate your account.
                    </p>
                    <p className="text-sm text-green-700 font-semibold mb-3">
                      ⚠️ You must verify your email before you can log in to your account.
                    </p>
                    <button
                      onClick={() => navigate('/login')}
                      className="inline-flex items-center px-4 py-2 text-sm font-medium text-green-800 bg-green-100 rounded-lg hover:bg-green-200 transition-colors"
                    >
                      Go to Login Page
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Signup Form */}
            {!emailSent && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Full Name Field */}
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-2">
                  Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <User className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={formData.fullName}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              {/* Email Field */}
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                  Email ID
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
                    value={formData.email}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              {/* Phone Number Field */}
              <div>
                <label htmlFor="phoneNumber" className="block text-sm font-medium text-gray-700 mb-2">
                  Phone No.
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Phone className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="phoneNumber"
                    name="phoneNumber"
                    type="tel"
                    autoComplete="tel"
                    required
                    value={formData.phoneNumber}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="+1 (555) 000-0000"
                  />
                </div>
              </div>

              {/* PRN/Student ID Field */}
              <div>
                <label htmlFor="prnOrStudentId" className="block text-sm font-medium text-gray-700 mb-2">
                  PRN / Student ID <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <CreditCard className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="prnOrStudentId"
                    name="prnOrStudentId"
                    type="text"
                    required
                    value={formData.prnOrStudentId}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="Enter your PRN or Student ID"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Your PRN must be registered in the system (as current student or alumni). Your name must match the registered name.
                </p>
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
                    autoComplete="new-password"
                    required
                    value={formData.password}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    placeholder="Create password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {/* Terms and Conditions */}
              <div className="flex items-start">
                <input
                  id="acceptTerms"
                  name="acceptTerms"
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded cursor-pointer mt-0.5"
                />
                <label htmlFor="acceptTerms" className="ml-2 block text-sm text-gray-700 cursor-pointer">
                  I agree to the{' '}
                  <a href="#" className="text-orange-600 hover:text-orange-500 font-medium">
                    Terms and Conditions
                  </a>{' '}
                  and{' '}
                  <a href="#" className="text-orange-600 hover:text-orange-500 font-medium">
                    Privacy Policy
                  </a>
                </label>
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
                    {validating ? 'Validating PRN...' : 'Creating Account...'}
                  </span>
                ) : (
                  'Create Account'
                )}
              </button>
            </form>
            )}
          </div>

          {/* Login Link */}
          <div className="px-6 py-4 bg-gray-50 border-t border-gray-100">
            <p className="text-center text-sm text-gray-600">
              Already have an account?{' '}
              <a href="/login" className="font-semibold text-orange-600 hover:text-orange-500">
                Sign in
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SignupPage;
