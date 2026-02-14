import { auth, db } from '@/config/firebase';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  CreditCard,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  School,
  TrendingUp,
  User,
  UserCheck,
  UserPlus,
  UserX,
  X
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';

interface Skill {
  id: string;
  name: string;
}

interface Certification {
  id: string;
  name: string;
  issuer: string;
  issueDate: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
  applyLink?: string;
}

interface Experience {
  id: string;
  company: string;
  position: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  description?: string;
  location?: string;
  companyWebsite?: string;
}

interface Interest {
  id: string;
  name: string;
}

interface Link {
  id: string;
  platform: string;
  url: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  technologies?: string[];
  startDate: string;
  endDate?: string;
  current: boolean;
  projectUrl?: string;
  repositoryUrl?: string;
  status?: 'completed' | 'in-progress' | 'on-hold';
}

interface Post {
  id: string;
  userId: string;
  content: string;
  imageUrl?: string;
  videoUrl?: string;
  postType?: 'text' | 'photo' | 'video' | 'event';
  eventDetails?: {
    title: string;
    date: string;
    location: string;
    description: string;
  };
  photoDescription?: string;
  createdAt: string;
  updatedAt?: string;
  likes?: string[];
  comments?: Array<{
    id: string;
    userId: string;
    content: string;
    createdAt: string;
  }>;
  shares?: number;
  commentsCount?: number;
}

interface UserData {
  fullName: string;
  email: string;
  phoneNumber: string;
  prnOrStudentId: string;
  createdAt: string;
  uid: string;
  profileImage?: string;
  backgroundImage?: string;
  skills?: Skill[];
  certifications?: Certification[];
  experience?: Experience[];
  interests?: Interest[];
  links?: Link[];
  projects?: Project[];
}

interface StudentData {
  prnOrStudentId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  aadharNo: string;
  department: string;
  admissionYear: string;
  sscPercentage: string;
  hscPercentage: string;
  diplomaScore: string;
}

interface AlumniData {
  prnOrStudentId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  aadharNo: string;
  department: string;
  admissionYear: string;
  sscPercentage: string;
  hscPercentage: string;
  diplomaScore: string;
  graduationYear: string;
  cgpa: string;
}

interface StudentVerificationData {
  isVerified: boolean;
  status: 'current' | 'alumni' | 'none';
  department?: string;
  graduationYear?: string;
  verifiedName?: string;
}

const UserProfilePage = () => {
  const { prnOrStudentId } = useParams<{ prnOrStudentId: string }>();
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<UserData | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [studentData, setStudentData] = useState<StudentData | AlumniData | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<'none' | 'connected' | 'pending_sent' | 'pending_received' | 'following'>('none');
  const [isFollowing, setIsFollowing] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [verificationData, setVerificationData] = useState<StudentVerificationData>({
    isVerified: false,
    status: 'none',
  });
  const [skills, setSkills] = useState<Skill[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [experience, setExperience] = useState<Experience[]>([]);
  const [interests, setInterests] = useState<Interest[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [failedLogos, setFailedLogos] = useState<Set<string>>(new Set());

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const data = userDocSnap.data() as UserData;
            setCurrentUserData(data);
            // Check if viewing own profile
            if (data.prnOrStudentId === prnOrStudentId) {
              setIsOwnProfile(true);
            }
          }
        } catch (error) {
          console.error('Error fetching current user data:', error);
        }
      }
    });
    return () => unsubscribe();
  }, [prnOrStudentId]);

  const checkConnectionStatus = async (currentUserId: string, profileUserId: string | null, currentUserPrn: string, profileUserPrn: string) => {
    try {
      // Use PRN as fallback if no userId
      const profileId = profileUserId || profileUserPrn;
      
      // Check if already connected
      const connection1Ref = doc(db, 'connections', `${currentUserId}_${profileId}`);
      const connection2Ref = doc(db, 'connections', `${profileId}_${currentUserId}`);
      const connection1Doc = await getDoc(connection1Ref);
      const connection2Doc = await getDoc(connection2Ref);

      if (connection1Doc.exists() || connection2Doc.exists()) {
        setConnectionStatus('connected');
        return;
      }

      // Check for pending requests - first check by request ID format (most reliable)
      const requestId = `${currentUserId}_${profileUserPrn}`;
      const requestRef = doc(db, 'connectionRequests', requestId);
      const requestDoc = await getDoc(requestRef);
      
      if (requestDoc.exists()) {
        const requestData = requestDoc.data();
        if (requestData.status === 'pending') {
          // Check if current user sent this request
          if (requestData.fromUserId === currentUserId || requestData.fromUserPrn === currentUserPrn) {
            setConnectionStatus('pending_sent');
            return;
          }
          // Check if current user received this request
          if (requestData.toUserId === currentUserId || requestData.toUserPrn === currentUserPrn) {
            setConnectionStatus('pending_received');
            return;
          }
        }
      }

      // Also check by querying the collection (fallback)
      const requestsRef = collection(db, 'connectionRequests');
      
      // Check if current user sent a request
      try {
      const sentRequestQuery = query(
        requestsRef,
        where('fromUserId', '==', currentUserId),
        where('toUserPrn', '==', profileUserPrn),
        where('status', '==', 'pending')
      );
      const sentRequestSnapshot = await getDocs(sentRequestQuery);
      if (!sentRequestSnapshot.empty) {
        setConnectionStatus('pending_sent');
        return;
        }
      } catch (error) {
        // Query might fail if index not available, continue
      }

      // Check if current user received a request
      try {
      const receivedRequestQuery = query(
        requestsRef,
        where('fromUserPrn', '==', profileUserPrn),
        where('toUserId', '==', currentUserId),
        where('status', '==', 'pending')
      );
      const receivedRequestSnapshot = await getDocs(receivedRequestQuery);
      if (!receivedRequestSnapshot.empty) {
        setConnectionStatus('pending_received');
        return;
        }
      } catch (error) {
        // Query might fail if index not available, continue
      }

      // Check if following
      const followRef = doc(db, 'follows', `${currentUserId}_${profileId}`);
      const followDoc = await getDoc(followRef);
      if (followDoc.exists()) {
        setIsFollowing(true);
        setConnectionStatus('following');
        return;
      }

      setConnectionStatus('none');
    } catch (error) {
      console.error('Error checking connection status:', error);
    }
  };

  const fetchUserProfile = async () => {
    if (!prnOrStudentId) return;

    try {
      setLoading(true);

      // First, try to find user by PRN in users collection
      const usersRef = collection(db, 'users');
      const usersQuery = query(usersRef, where('prnOrStudentId', '==', prnOrStudentId));
      const usersSnapshot = await getDocs(usersQuery);

      let foundUserData: UserData | null = null;
      let userId: string | null = null;

      if (!usersSnapshot.empty) {
        const userDoc = usersSnapshot.docs[0];
        userId = userDoc.id;
        foundUserData = userDoc.data() as UserData;
        setUserData(foundUserData);
        setSkills(foundUserData.skills || []);
        setCertifications(foundUserData.certifications || []);
        setExperience(foundUserData.experience || []);
        setInterests(foundUserData.interests || []);
        setLinks(foundUserData.links || []);
        setProjects(foundUserData.projects || []);
      }

      // Fetch student/alumni data
      let studentInfo: StudentData | AlumniData | null = null;

      // Check in current students
      const currentStudentRef = doc(db, 'currentStudents', prnOrStudentId);
      const currentStudentDoc = await getDoc(currentStudentRef);

      if (currentStudentDoc.exists()) {
        studentInfo = currentStudentDoc.data() as StudentData;
        setStudentData(studentInfo);
        setVerificationData({
          isVerified: true,
          status: 'current',
          department: studentInfo.department || '',
          verifiedName: studentInfo.fullName || '',
        });
      } else {
        // Check in alumni
        const alumniRef = doc(db, 'alumni', prnOrStudentId);
        const alumniDoc = await getDoc(alumniRef);

        if (alumniDoc.exists()) {
          const alumniInfo = alumniDoc.data() as AlumniData;
          studentInfo = alumniInfo;
          setStudentData(alumniInfo);
          setVerificationData({
            isVerified: true,
            status: 'alumni',
            department: alumniInfo.department || '',
            graduationYear: alumniInfo.graduationYear || '',
            verifiedName: alumniInfo.fullName || '',
          });
        } else {
          setVerificationData({
            isVerified: false,
            status: 'none',
          });
        }
      }

      // If no user data found but student data exists, create a basic user data object
      if (!foundUserData && studentInfo) {
        setUserData({
          fullName: studentInfo.fullName,
          email: studentInfo.email || '',
          phoneNumber: studentInfo.phoneNumber || '',
          prnOrStudentId: studentInfo.prnOrStudentId,
          createdAt: new Date().toISOString(),
          uid: '',
        });
      }

      // Check connection status if current user is logged in
      if (currentUser && currentUserData && !isOwnProfile) {
        await checkConnectionStatus(
          currentUser.uid,
          userId,
          currentUserData.prnOrStudentId,
          prnOrStudentId
        );
      }

      // Fetch user's posts if userId is available
      if (userId) {
        await fetchUserPosts(userId);
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (prnOrStudentId) {
      fetchUserProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prnOrStudentId, currentUser, currentUserData]);

  const fetchUserPosts = async (userId: string) => {
    try {
      const postsQuery = query(
        collection(db, 'posts'),
        where('userId', '==', userId),
        orderBy('createdAt', 'desc')
      );
      const postsSnapshot = await getDocs(postsQuery);
      const postsData = postsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as Post[];
      setPosts(postsData);
    } catch (error) {
      console.error('Error fetching posts:', error);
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

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        return dateString; // Return original if invalid
      }
      return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });
    } catch {
      return dateString;
    }
  };

  const formatMonthYear = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short'
    });
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return formatMonthYear(dateString);
  };

  const getCompanyLogoUrl = (websiteUrl: string) => {
    try {
      const url = new URL(websiteUrl);
      const domain = url.hostname.replace('www.', '');
      // Use Google's favicon service to get company logo
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
    } catch {
      return null;
    }
  };

  // Sort experiences by start date (most recent first)
  const getSortedExperiences = () => {
    return [...experience].sort((a, b) => {
      // Current experiences should appear first
      if (a.current && !b.current) return -1;
      if (!a.current && b.current) return 1;
      
      // Then sort by start date (most recent first)
      const dateA = new Date(a.startDate).getTime();
      const dateB = new Date(b.startDate).getTime();
      return dateB - dateA;
    });
  };

  // Sort projects by start date (most recent first)
  const getSortedProjects = () => {
    return [...projects].sort((a, b) => {
      // Current projects should appear first
      if (a.current && !b.current) return -1;
      if (!a.current && b.current) return 1;
      
      // Then sort by start date (most recent first)
      const dateA = new Date(a.startDate).getTime();
      const dateB = new Date(b.startDate).getTime();
      return dateB - dateA;
    });
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-700';
      case 'in-progress':
        return 'bg-blue-100 text-blue-700';
      case 'on-hold':
        return 'bg-yellow-100 text-yellow-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getLinkIcon = (platform: string) => {
    const platformLower = platform.toLowerCase();
    if (platformLower.includes('github')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
        </svg>
      );
    } else if (platformLower.includes('linkedin')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
        </svg>
      );
    } else if (platformLower.includes('leetcode')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M16.102 17.57l-2.172-2.172a1.5 1.5 0 00-2.122 0l-2.172 2.172a1.5 1.5 0 001.061 2.561h6.444a1.5 1.5 0 001.061-2.561zM12.5 8.5a1.5 1.5 0 00-3 0v4.5a1.5 1.5 0 003 0V8.5zM11.5 1.5a1.5 1.5 0 00-3 0v3a1.5 1.5 0 003 0v-3zM16.5 1.5a1.5 1.5 0 00-3 0v3a1.5 1.5 0 003 0v-3zM6.5 1.5a1.5 1.5 0 00-3 0v3a1.5 1.5 0 003 0v-3z"/>
        </svg>
      );
    } else if (platformLower.includes('hackerrank')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M0 0v24h24V0zm9.95 8.002h1.805c.061 0 .111.05.111.111v7.767c0 .061-.05.111-.11.111H9.95a.111.111 0 01-.111-.11v-2.87H7.894v2.87c0 .06-.05.11-.11.11H5.976a.11.11 0 01-.11-.11V8.112c0-.06.05-.11.11-.11h1.806c.061 0 .11.05.11.11v2.869H9.84v-2.87c0-.06.05-.11.11-.11zm2.999 0h5.778c.061 0 .111.05.111.11v7.767a.11.11 0 01-.11.112h-5.78a.11.11 0 01-.11-.11v-7.77c0-.06.05-.11.11-.11z"/>
        </svg>
      );
    } else if (platformLower.includes('codechef')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm0 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
          <path d="M8.5 8.5h7v7h-7v-7zm1 1v5h5v-5h-5z"/>
        </svg>
      );
    } else if (platformLower.includes('codeforces')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M4.5 7.5C5.328 7.5 6 8.172 6 9v10.5c0 .828-.672 1.5-1.5 1.5S3 20.328 3 19.5V9c0-.828.672-1.5 1.5-1.5zM19.5 7.5c.828 0 1.5.672 1.5 1.5v10.5c0 .828-.672 1.5-1.5 1.5S18 20.328 18 19.5V9c0-.828.672-1.5 1.5-1.5z"/>
        </svg>
      );
    } else if (platformLower.includes('twitter') || platformLower === 'x') {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
      );
    } else if (platformLower.includes('portfolio')) {
      return <Briefcase className="w-5 h-5" />;
    } else if (platformLower.includes('website')) {
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
        </svg>
      );
    }
    return <Briefcase className="w-5 h-5" />;
  };

  // Format URL for display (show cleaner version)
  const formatUrl = (url: string) => {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace('www.', '') + urlObj.pathname;
    } catch {
      return url;
    }
  };

  const handleFollow = async () => {
    if (!currentUser || !currentUserData || !userData || isOwnProfile) return;

    try {
      const followRef = doc(db, 'follows', `${currentUser.uid}_${userData.uid || prnOrStudentId}`);
      await setDoc(followRef, {
        followerId: currentUser.uid,
        followerPrn: currentUserData.prnOrStudentId,
        followingId: userData.uid || prnOrStudentId,
        followingPrn: prnOrStudentId,
        createdAt: Timestamp.now(),
      });
      setIsFollowing(true);
      setConnectionStatus('following');
    } catch (error) {
      console.error('Error following user:', error);
    }
  };

  const handleUnfollow = async () => {
    if (!currentUser || !userData || isOwnProfile) return;

    try {
      const followRef = doc(db, 'follows', `${currentUser.uid}_${userData.uid || prnOrStudentId}`);
      await deleteDoc(followRef);
      setIsFollowing(false);
      setConnectionStatus('none');
    } catch (error) {
      console.error('Error unfollowing user:', error);
    }
  };

  const handleConnect = async () => {
    if (!currentUser || !currentUserData || !displayData || isOwnProfile) return;

    try {
      const requestId = `${currentUser.uid}_${prnOrStudentId}`;
      const requestRef = doc(db, 'connectionRequests', requestId);
      
      await setDoc(requestRef, {
        fromUserId: currentUser.uid,
        fromUserPrn: currentUserData.prnOrStudentId,
        fromUserName: currentUserData.fullName,
        fromUserImage: currentUserData.profileImage || null,
        toUserId: userData?.uid || null,
        toUserPrn: prnOrStudentId,
        toUserName: displayData.fullName,
        status: 'pending',
        createdAt: Timestamp.now(),
      });
      
      setConnectionStatus('pending_sent');
    } catch (error) {
      console.error('Error sending connection request:', error);
    }
  };

  const handleCancelRequest = async () => {
    if (!currentUser || !currentUserData || isOwnProfile) return;

    try {
      // Try to find and delete the request by checking both userId and PRN
      const requestsRef = collection(db, 'connectionRequests');
      const sentRequestQuery = query(
        requestsRef,
        where('fromUserId', '==', currentUser.uid),
        where('toUserPrn', '==', prnOrStudentId),
        where('status', '==', 'pending')
      );
      const sentRequestSnapshot = await getDocs(sentRequestQuery);
      
      // Delete all matching requests
      const deletePromises = sentRequestSnapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);

      // Also try to delete by request ID format
      const requestId = `${currentUser.uid}_${prnOrStudentId}`;
      const requestRef = doc(db, 'connectionRequests', requestId);
      const requestDoc = await getDoc(requestRef);
      if (requestDoc.exists()) {
      await deleteDoc(requestRef);
      }

      setConnectionStatus('none');
    } catch (error) {
      console.error('Error canceling connection request:', error);
    }
  };

  const handleMessage = async () => {
    if (!currentUser || !currentUserData || !userData || isOwnProfile || !displayData) return;

    try {
      // Check if users are connected
      if (connectionStatus !== 'connected') {
        alert('You can only message connected users. Please connect first.');
        return;
      }

      // Verify connection exists in Firestore
      const userIds = [currentUser.uid, userData.uid || prnOrStudentId].sort();
      const connectionId = `${userIds[0]}_${userIds[1]}`;
      const connectionRef = doc(db, 'connections', connectionId);
      const connectionDoc = await getDoc(connectionRef);
      
      if (!connectionDoc.exists()) {
        alert('You can only message connected users. Please connect first.');
        return;
      }

      // Get recipient's userId - this is critical for proper messaging
      let recipientUserId: string = '';
      if (userData && userData.uid) {
        recipientUserId = userData.uid;
      }
      
      if (!recipientUserId) {
        // Try to find user by PRN in users collection
        const usersQuery = query(
          collection(db, 'users'),
          where('prnOrStudentId', '==', prnOrStudentId)
        );
        const usersSnapshot = await getDocs(usersQuery);
        if (!usersSnapshot.empty) {
          recipientUserId = usersSnapshot.docs[0].id;
        }
      }

      // If still no userId, we can't create a proper conversation
      // Use PRN as fallback but this should be avoided
      if (!recipientUserId) {
        console.warn('Recipient userId not found, using PRN as fallback');
        recipientUserId = prnOrStudentId || '';
      }

      // Create conversation ID using sorted user IDs (use actual UIDs, not PRNs)
      const sortedUserIds = [currentUser.uid, recipientUserId].sort();
      const conversationId = `${sortedUserIds[0]}_${sortedUserIds[1]}`;
      const conversationRef = doc(db, 'conversations', conversationId);
      
      const conversationDoc = await getDoc(conversationRef);
      
      if (!conversationDoc.exists()) {
        const isCurrentUserFirst = sortedUserIds[0] === currentUser.uid;
        
        // Create new conversation with proper user IDs
        await setDoc(conversationRef, {
          participant1Id: sortedUserIds[0],
          participant1Prn: isCurrentUserFirst ? currentUserData.prnOrStudentId : prnOrStudentId,
          participant1Name: isCurrentUserFirst ? currentUserData.fullName : displayData.fullName,
          participant1Image: isCurrentUserFirst ? (currentUserData.profileImage || null) : (userData.profileImage || null),
          participant2Id: sortedUserIds[1],
          participant2Prn: isCurrentUserFirst ? prnOrStudentId : currentUserData.prnOrStudentId,
          participant2Name: isCurrentUserFirst ? displayData.fullName : currentUserData.fullName,
          participant2Image: isCurrentUserFirst ? (userData.profileImage || null) : (currentUserData.profileImage || null),
          unreadCount1: 0,
          unreadCount2: 0,
          updatedAt: serverTimestamp(),
        });
        
        console.log('Conversation created:', conversationId);
      } else {
        console.log('Conversation already exists:', conversationId);
      }

      // Navigate to messaging page with conversation selected
      navigate('/messaging', { 
        state: { conversationId },
        replace: false
      });
    } catch (error) {
      console.error('Error creating conversation:', error);
      alert('Failed to start conversation. Please try again.');
    }
  };

  if (loading) {
    return (
      <RedditLayout>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading profile...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  if (!userData && !studentData) {
    return (
      <RedditLayout>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <p className="text-gray-600 mb-4">Profile not found</p>
            <button
              onClick={() => navigate('/')}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
            >
              Go Home
            </button>
          </div>
        </div>
      </RedditLayout>
    );
  }

  const displayData = userData || (studentData ? {
    fullName: studentData.fullName,
    email: studentData.email || '',
    phoneNumber: studentData.phoneNumber || '',
    prnOrStudentId: studentData.prnOrStudentId,
    createdAt: new Date().toISOString(),
    uid: '',
    profileImage: undefined,
    backgroundImage: undefined,
  } : null);

  if (!displayData) return null;

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Profile Header Card */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-4">
            {/* Cover Image */}
            <div 
              className="h-56 bg-gradient-to-r from-orange-500 via-orange-500 to-orange-600 relative"
              style={{
                backgroundImage: `url(${userData?.backgroundImage || 'https://wallpapers.com/images/hd/technology-linkedin-background-mjv7fb4mwtkupgw7.jpg'})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              <div className="absolute inset-0 bg-black/10"></div>
            </div>
            
            {/* Profile Info Section */}
            <div className="relative px-6 pt-20 pb-6">
              {/* Avatar */}
              <div className="absolute -top-20 left-6">
                <div className="relative">
                  <div 
                    className="w-36 h-36 rounded-full border-4 border-white flex items-center justify-center shadow-xl overflow-hidden bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 ring-4 ring-white"
                  >
                    {userData?.profileImage ? (
                      <img 
                        src={userData.profileImage} 
                        alt={displayData.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-white font-bold text-4xl">
                        {getInitials(displayData.fullName)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* User Info */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-3 mb-3">
                    <h1 className="text-3xl font-bold text-gray-900">
                      {displayData.fullName}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                      {verificationData.isVerified && (
                        <div className="flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-semibold">
                          <CheckCircle2 className="w-4 h-4" />
                          Verified
                        </div>
                      )}
                      {verificationData.status === 'current' && (
                        <div className="flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">
                          <User className="w-4 h-4" />
                          Current Student
                        </div>
                      )}
                      {verificationData.status === 'alumni' && (
                        <div className="flex items-center gap-1 px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-semibold">
                          <GraduationCap className="w-4 h-4" />
                          Alumni
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Quick Stats */}
                  <div className="flex flex-wrap items-center gap-6 text-sm text-gray-600">
                    {verificationData.department && (
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-orange-600" />
                        <span className="font-medium">{verificationData.department}</span>
                      </div>
                    )}
                    {verificationData.status === 'alumni' && studentData && 'graduationYear' in studentData && studentData.graduationYear && (
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-orange-600" />
                        <span className="font-medium">Graduated {studentData.graduationYear}</span>
                      </div>
                    )}
                    {verificationData.status === 'current' && (
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-blue-600" />
                        <span className="font-medium">Currently Pursuing</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons - Only show if not own profile and user is logged in */}
                {!isOwnProfile && currentUser && (
                  <div className="flex items-center gap-3">
                    {connectionStatus === 'connected' ? (
                      <>
                        <button
                          onClick={handleMessage}
                          className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors shadow-sm"
                        >
                          <MessageSquare className="w-4 h-4" />
                          Message
                        </button>
                        <div className="flex items-center gap-2 px-4 py-2 bg-green-100 text-green-700 rounded-lg font-medium text-sm">
                          <UserCheck className="w-4 h-4" />
                          Connected
                        </div>
                      </>
                    ) : connectionStatus === 'pending_sent' ? (
                      <button
                        onClick={handleCancelRequest}
                        className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-200 transition-colors"
                      >
                        <X className="w-4 h-4" />
                        Cancel Request
                      </button>
                    ) : connectionStatus === 'pending_received' ? (
                      <div className="flex items-center gap-2 px-4 py-2 bg-blue-100 text-blue-700 rounded-lg font-medium text-sm">
                        <UserPlus className="w-4 h-4" />
                        Request Received
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={handleConnect}
                          className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors shadow-sm"
                        >
                          <UserPlus className="w-4 h-4" />
                          Connect
                        </button>
                        {isFollowing ? (
                          <button
                            onClick={handleUnfollow}
                            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-200 transition-colors"
                          >
                            <UserX className="w-4 h-4" />
                            Unfollow
                          </button>
                        ) : (
                          <button
                            onClick={handleFollow}
                            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-50 transition-colors"
                          >
                            <UserPlus className="w-4 h-4" />
                            Follow
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Main Content Grid */}
          <div className="grid grid-cols-12 gap-6">
            {/* Left Column - Main Info */}
            <div className="col-span-8 space-y-4">
              {/* Personal Information Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <User className="w-5 h-5 text-orange-600" />
                    Personal Information
                  </h2>
                </div>
                <div className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Full Name</p>
                        <p className="text-sm text-gray-900 font-medium">{displayData.fullName}</p>
                      </div>

                      {displayData.prnOrStudentId && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <CreditCard className="w-3 h-3" />
                            PRN / Student ID
                          </p>
                          <p className="text-sm text-gray-900 font-medium">{displayData.prnOrStudentId}</p>
                        </div>
                      )}

                      {studentData?.dateOfBirth && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Date of Birth
                          </p>
                          <p className="text-sm text-gray-900 font-medium">
                            {studentData.dateOfBirth.includes('T') 
                              ? formatDate(studentData.dateOfBirth.split('T')[0]) 
                              : formatDate(studentData.dateOfBirth)}
                          </p>
                        </div>
                      )}

                      {studentData?.gender && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Gender</p>
                          <p className="text-sm text-gray-900 font-medium">{studentData.gender}</p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      {displayData.email && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            Email
                          </p>
                          <p className="text-sm text-gray-900 font-medium break-all">{displayData.email}</p>
                        </div>
                      )}

                      {displayData.phoneNumber && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            Phone Number
                          </p>
                          <p className="text-sm text-gray-900 font-medium">{displayData.phoneNumber}</p>
                        </div>
                      )}

                      {studentData?.address && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            Address
                          </p>
                          <p className="text-sm text-gray-900 font-medium">{studentData.address}</p>
                        </div>
                      )}

                      {studentData?.aadharNo && (
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Aadhar Number</p>
                          <p className="text-sm text-gray-900 font-medium">{studentData.aadharNo}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Academic Information Section */}
              {studentData && (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                    <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                      <School className="w-5 h-5 text-orange-600" />
                      Academic Information
                    </h2>
                  </div>
                  <div className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-4">
                        {verificationData.department && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <Briefcase className="w-3 h-3" />
                              Department
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{verificationData.department}</p>
                          </div>
                        )}

                        {studentData.admissionYear && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Admission Year
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{studentData.admissionYear}</p>
                          </div>
                        )}

                        {verificationData.status === 'alumni' && studentData && 'graduationYear' in studentData && studentData.graduationYear && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <GraduationCap className="w-3 h-3" />
                              Graduation Year
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{studentData.graduationYear}</p>
                          </div>
                        )}

                        {studentData && 'cgpa' in studentData && studentData.cgpa && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <TrendingUp className="w-3 h-3" />
                              CGPA
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{studentData.cgpa}</p>
                          </div>
                        )}
                      </div>

                      <div className="space-y-4">
                        {studentData.sscPercentage && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <Award className="w-3 h-3" />
                              SSC % / Grade
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{studentData.sscPercentage}</p>
                          </div>
                        )}

                        {studentData.hscPercentage && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <Award className="w-3 h-3" />
                              HSC % / Grade
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{studentData.hscPercentage}</p>
                          </div>
                        )}

                        {studentData.diplomaScore && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <Award className="w-3 h-3" />
                              Diploma Score
                            </p>
                            <p className="text-sm text-gray-900 font-medium">{studentData.diplomaScore}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Skills Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-orange-600" />
                    Skills
                  </h2>
                </div>
                <div className="p-6">
                  {skills.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {skills.map((skill) => (
                        <div
                          key={skill.id}
                          className="px-4 py-2 bg-gradient-to-r from-orange-50 to-orange-50 text-orange-700 rounded-lg text-sm font-medium border border-orange-100 hover:border-orange-300 transition-colors"
                        >
                          {skill.name}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No skills added yet</p>
                  )}
                </div>
              </div>

              {/* Certifications Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Award className="w-5 h-5 text-orange-600" />
                    Certifications
                  </h2>
                </div>
                <div className="p-6">
                  {certifications.length > 0 ? (
                    <div className="space-y-4">
                      {certifications.map((cert) => (
                        <div
                          key={cert.id}
                          className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 hover:shadow-md transition-all"
                        >
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                                <Award className="w-5 h-5 text-orange-600" />
                              </div>
                              <div>
                                <h3 className="font-semibold text-gray-900">{cert.name}</h3>
                                <p className="text-sm text-gray-600">{cert.issuer}</p>
                              </div>
                            </div>
                          </div>
                          <div className="ml-12 space-y-2">
                            <div className="flex flex-wrap gap-4 text-xs text-gray-500">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                Issued: {formatMonthYear(cert.issueDate)}
                              </span>
                              {cert.expiryDate && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  Expires: {formatMonthYear(cert.expiryDate)}
                                </span>
                              )}
                              {cert.credentialId && (
                                <span className="flex items-center gap-1">
                                  <CreditCard className="w-3 h-3" />
                                  ID: {cert.credentialId}
                                </span>
                              )}
                            </div>
                            {(cert.credentialUrl || cert.applyLink) && (
                              <div className="flex flex-wrap gap-3 pt-2">
                                {cert.credentialUrl && (
                                  <a
                                    href={cert.credentialUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-orange-600 hover:text-orange-700 font-medium inline-flex items-center gap-1"
                                  >
                                    View Credential →
                                  </a>
                                )}
                                {cert.applyLink && (
                                  <a
                                    href={cert.applyLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-green-600 hover:text-green-700 font-medium inline-flex items-center gap-1"
                                  >
                                    Apply for Certification →
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No certifications added yet</p>
                  )}
                </div>
              </div>

              {/* Experience Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-orange-600" />
                    Experience
                  </h2>
                </div>
                <div className="p-6">
                  {experience.length > 0 ? (
                    <div className="space-y-4">
                      {getSortedExperiences().map((exp) => {
                        const companyLogo = getCompanyLogoUrl(exp.companyWebsite || '');
                        return (
                        <div
                          key={exp.id}
                          className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 hover:shadow-md transition-all"
                        >
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-4 flex-1 min-w-0">
                                {/* Company Logo */}
                                {companyLogo && !failedLogos.has(exp.id) ? (
                                  <div className="flex-shrink-0">
                                    <div className="w-16 h-16 rounded-lg bg-white border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                                    <img
                                        src={companyLogo}
                                        alt={exp.company}
                                        className="w-full h-full object-contain p-2"
                                      onError={() => {
                                        setFailedLogos(prev => new Set(prev).add(exp.id));
                                      }}
                                    />
                                    </div>
                                </div>
                              ) : (
                                  <div className="flex-shrink-0">
                                    <div className="w-16 h-16 rounded-lg bg-orange-50 border border-orange-200 flex items-center justify-center">
                                      <Briefcase className="w-8 h-8 text-orange-600" />
                                    </div>
                                </div>
                              )}
                                
                                {/* Experience Details */}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="flex-1 min-w-0">
                                      <h3 className="font-semibold text-gray-900 text-lg mb-1">{exp.position}</h3>
                                      <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-medium text-gray-700">{exp.company}</p>
                                  {exp.companyWebsite && (
                                    <a
                                      href={exp.companyWebsite}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                            className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 transition-colors"
                                            onClick={(e) => e.stopPropagation()}
                                    >
                                            <span>Visit Website</span>
                                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                            </svg>
                                    </a>
                                  )}
                                </div>
                                    </div>
                                  </div>
                                  
                                {exp.location && (
                                  <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                      </svg>
                                    {exp.location}
                                  </p>
                                )}
                                  
                                  <div className="flex items-center gap-2 text-xs text-gray-500 mb-2 flex-wrap">
                                    <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                      {formatMonthYear(exp.startDate)}
                                    </span>
                                  <span>—</span>
                                    <span>{exp.current ? 'Present' : formatMonthYear(exp.endDate!)}</span>
                                  {exp.current && (
                                      <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                      Current
                                    </span>
                                  )}
                                </div>
                                  
                                {exp.description && (
                                    <p className="text-sm text-gray-600 mt-2 whitespace-pre-line leading-relaxed">{exp.description}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No experience added yet</p>
                  )}
                </div>
              </div>

              {/* Interests Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-orange-600" />
                    Interests
                  </h2>
                </div>
                <div className="p-6">
                  {interests.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {interests.map((interest) => (
                        <div
                          key={interest.id}
                          className="px-4 py-2 bg-gradient-to-r from-orange-50 to-orange-50 text-orange-700 rounded-lg text-sm font-medium border border-orange-100 hover:border-orange-300 transition-colors"
                        >
                          {interest.name}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No interests added yet</p>
                  )}
                </div>
              </div>

              {/* Social Connect Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-orange-600" />
                    Social Connect
                  </h2>
                </div>
                <div className="p-6">
                  {links.length > 0 ? (
                    <div className="space-y-3">
                      {[...links].sort((a, b) => a.platform.localeCompare(b.platform)).map((link) => (
                        <div
                          key={link.id}
                          className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:border-orange-300 transition-colors group"
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0 text-orange-600">
                              {getLinkIcon(link.platform)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">{link.platform}</p>
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-orange-600 hover:text-orange-700 truncate block"
                                onClick={(e) => e.stopPropagation()}
                                title={link.url}
                              >
                                {formatUrl(link.url)}
                              </a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No social links added yet</p>
                  )}
                </div>
              </div>

              {/* Projects Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-orange-600" />
                    Projects
                  </h2>
                </div>
                <div className="p-6">
                  {projects.length > 0 ? (
                    <div className="space-y-4">
                      {getSortedProjects().map((project) => (
                        <div
                          key={project.id}
                          className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 hover:shadow-md transition-all"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    <h3 className="font-semibold text-gray-900 text-lg">{project.name}</h3>
                                    {project.status && (
                                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(project.status)}`}>
                                        {project.status === 'in-progress' ? 'In Progress' : project.status === 'on-hold' ? 'On Hold' : 'Completed'}
                                      </span>
                                    )}
                                    {project.current && (
                                      <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                        Current
                                      </span>
                                    )}
                                  </div>
                                  {project.description && (
                                    <p className="text-sm text-gray-600 mt-2 leading-relaxed">{project.description}</p>
                                  )}
                                </div>
                              </div>

                              {project.technologies && project.technologies.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-3 mb-3">
                                  {project.technologies.map((tech, index) => (
                                    <span
                                      key={index}
                                      className="px-2 py-1 bg-orange-50 text-orange-700 rounded-md text-xs font-medium"
                                    >
                                      {tech}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div className="flex items-center gap-4 text-xs text-gray-500 mb-2 flex-wrap">
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {formatMonthYear(project.startDate)}
                                </span>
                                <span>—</span>
                                <span>{project.current ? 'Present' : project.endDate ? formatMonthYear(project.endDate) : 'Ongoing'}</span>
                              </div>

                              <div className="flex flex-wrap gap-3 mt-3">
                                {project.projectUrl && (
                                  <a
                                    href={project.projectUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 transition-colors"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <span>Live Demo</span>
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                  </a>
                                )}
                                {project.repositoryUrl && (
                                  <a
                                    href={project.repositoryUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-gray-600 hover:text-gray-700 inline-flex items-center gap-1 transition-colors"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                                      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                                    </svg>
                                    <span>Repository</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No projects added yet</p>
                  )}
                </div>
              </div>

              {/* Posts Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <User className="w-5 h-5 text-orange-600" />
                    Posts
                    {posts.length > 0 && (
                      <span className="ml-2 px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                        {posts.length}
                      </span>
                    )}
                  </h2>
                </div>
                <div className="p-6">
                  {posts.length > 0 ? (
                    <div className="space-y-4">
                      {posts.map((post) => (
                        <div
                          key={post.id}
                          className="border border-gray-200 rounded-lg overflow-hidden hover:border-orange-300 hover:shadow-md transition-all"
                        >
                          <div className="p-4">
                            <div className="flex items-center gap-3 mb-3">
                              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100">
                                {userData?.profileImage ? (
                                  <img 
                                    src={userData.profileImage} 
                                    alt={displayData.fullName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-white font-semibold text-sm">
                                    {getInitials(displayData.fullName)}
                                  </span>
                                )}
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                <h3 className="text-sm font-semibold text-gray-900">{displayData.fullName}</h3>
                                  {post.postType === 'event' && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-semibold">
                                      <Calendar className="w-3 h-3" />
                                      Event
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-500 flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {formatTimeAgo(post.createdAt)}
                                  {post.updatedAt && post.updatedAt !== post.createdAt && (
                                    <span className="text-gray-400">• Edited</span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="mb-3">
                              <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">{post.content}</p>
                            </div>

                            {post.imageUrl && (
                              <div className="mb-3 rounded-lg overflow-hidden border border-gray-200">
                                <img 
                                  src={post.imageUrl} 
                                  alt="Post" 
                                  className="w-full h-auto max-h-96 object-cover"
                                />
                                {post.photoDescription && (
                                  <div className="p-2 bg-gray-50 border-t border-gray-200">
                                    <p className="text-xs text-gray-600 italic">{post.photoDescription}</p>
                                  </div>
                                )}
                              </div>
                            )}

                            {post.videoUrl && (
                              <div className="mb-3 rounded-lg overflow-hidden border border-gray-200">
                                <video
                                  src={post.videoUrl}
                                  controls
                                  className="w-full h-auto max-h-96"
                                />
                              </div>
                            )}

                            {post.postType === 'event' && post.eventDetails && (
                              <div className="mt-2 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                                <h4 className="font-semibold text-sm text-gray-900 mb-1">{post.eventDetails.title}</h4>
                                <div className="text-xs text-gray-600 space-y-1">
                                  <div className="flex items-center gap-1">
                                    <Calendar className="w-3 h-3" />
                                    <span>{new Date(post.eventDetails.date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span>📍</span>
                                    <span>{post.eventDetails.location}</span>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="flex items-center justify-between text-xs text-gray-500 pt-3 border-t border-gray-200">
                              <div className="flex items-center gap-4">
                                <span className="font-medium">{post.likes?.length || 0} likes</span>
                                <span className="font-medium">{post.comments?.length || post.commentsCount || 0} comments</span>
                                <span className="font-medium">{post.shares || 0} shares</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No posts yet</p>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column - Sidebar */}
            <div className="col-span-4 space-y-4">
              {/* Profile Stats Card */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                  <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-orange-600" />
                    Profile Stats
                  </h3>
                </div>
                <div className="p-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Posts</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{posts.length}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Skills</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{skills.length}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Certifications</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{certifications.length}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Experience</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{experience.length}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Interests</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{interests.length}</span>
                  </div>
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Projects</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{projects.length}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                      <span className="text-sm text-gray-700 font-medium">Social Links</span>
                      <span className="text-sm font-bold text-orange-600 bg-white px-3 py-1 rounded-full">{links.length}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Info Card */}
              {studentData && (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                  <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                    <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                      <User className="w-4 h-4 text-orange-600" />
                      Quick Info
                    </h3>
                  </div>
                  <div className="p-6 space-y-3">
                    {verificationData.status === 'current' && (
                      <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg">
                        <User className="w-4 h-4 text-blue-600" />
                        <span className="text-xs font-medium text-blue-700">Current Student</span>
                      </div>
                    )}
                    {verificationData.status === 'alumni' && (
                      <div className="flex items-center gap-2 p-2 bg-orange-50 rounded-lg">
                        <GraduationCap className="w-4 h-4 text-orange-600" />
                        <span className="text-xs font-medium text-orange-700">Alumni</span>
                      </div>
                    )}
                    {verificationData.isVerified && (
                      <div className="flex items-center gap-2 p-2 bg-green-50 rounded-lg">
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                        <span className="text-xs font-medium text-green-700">Verified Profile</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </RedditLayout>
  );
};

export default UserProfilePage;

