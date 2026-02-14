import { auth, db } from '@/config/firebase';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { Award, CheckCircle2, Clock, GraduationCap, Sparkles, TrendingUp, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface ConnectionRequest {
  id: string;
  fromUserId: string;
  fromUserPrn: string;
  fromUserName: string;
  fromUserImage?: string;
  toUserId: string;
  toUserPrn: string;
  toUserName: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: Timestamp | Date;
}

interface Connection {
  id: string;
  userId: string;
  userPrn: string;
  userName: string;
  userImage?: string;
  connectedAt: Timestamp | Date;
}

interface SuggestedUser {
  userId: string;
  userPrn: string;
  userName: string;
  userImage?: string;
  department?: string;
  skills?: Array<{ id: string; name: string }>;
  certifications?: Array<{ id: string; name: string; issuer: string }>;
  isAlumni?: boolean;
  graduationYear?: string;
  reason?: string;
  reasonType?: 'same_skill' | 'same_certification' | 'alumni_skill' | 'random';
}

interface UserData {
  prnOrStudentId: string;
  fullName: string;
  profileImage?: string;
  skills?: Array<{ id: string; name: string }>;
  certifications?: Array<{ id: string; name: string; issuer: string }>;
  department?: string;
  role?: string;
}

const NetworkPage = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingRequests, setPendingRequests] = useState<ConnectionRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<ConnectionRequest[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestedUser[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [activeTab, setActiveTab] = useState<'requests' | 'connections' | 'suggestions'>('suggestions');
  const [connectedUserIds, setConnectedUserIds] = useState<Set<string>>(new Set());
  const [pendingRequestUserIds, setPendingRequestUserIds] = useState<Set<string>>(new Set());
  const [sentRequestUserIds, setSentRequestUserIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            setCurrentUserData({
              prnOrStudentId: data.prnOrStudentId || '',
              fullName: data.fullName || '',
              profileImage: data.profileImage || undefined,
              skills: data.skills || [],
              certifications: data.certifications || [],
              department: data.department || undefined,
            });
          }
        } catch (error) {
          console.error('Error fetching current user data:', error);
        }
      } else {
        navigate('/login');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (currentUser && currentUserData) {
      const loadData = async () => {
        await Promise.all([
          fetchPendingRequests(),
          fetchSentRequests(),
          fetchConnections()
        ]);
        // Only fetch suggestions after connections are loaded to ensure proper filtering
      if (activeTab === 'suggestions') {
        fetchSuggestions();
      }
      };
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, currentUserData, activeTab]);

  // Refresh suggestions when connection-related state changes to update UI
  useEffect(() => {
    if (activeTab === 'suggestions' && currentUser && currentUserData) {
      // Refresh when sent requests, pending requests, or connections change
      const timer = setTimeout(() => {
        fetchSuggestions();
      }, 300);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentRequestUserIds.size, pendingRequestUserIds.size, connectedUserIds.size, activeTab]);

  const fetchPendingRequests = async () => {
    if (!currentUser || !currentUserData) return;

    try {
      const requestsRef = collection(db, 'connectionRequests');
      const requests: ConnectionRequest[] = [];
      const pendingIds = new Set<string>();
      const requestIds = new Set<string>(); // Track by doc ID to avoid duplicates
      
      // Fetch requests received by current user (by userId)
      try {
        const requestsQuery = query(
          requestsRef,
          where('toUserId', '==', currentUser.uid),
          where('status', '==', 'pending'),
          orderBy('createdAt', 'desc')
        );
        const requestsSnapshot = await getDocs(requestsQuery);
        
        requestsSnapshot.forEach((doc) => {
          const data = doc.data() as ConnectionRequest;
          if (!requestIds.has(doc.id) && data.fromUserId !== currentUser.uid) {
            requests.push({
              ...data,
              id: doc.id,
            });
            requestIds.add(doc.id);
            pendingIds.add(data.fromUserId);
            pendingIds.add(data.fromUserPrn);
          }
        });
      } catch (error) {
        // If indexed query fails, try without orderBy
        try {
          const requestsQueryNoOrder = query(
            requestsRef,
            where('toUserId', '==', currentUser.uid),
            where('status', '==', 'pending')
          );
          const requestsSnapshot = await getDocs(requestsQueryNoOrder);
          requestsSnapshot.forEach((doc) => {
            const data = doc.data() as ConnectionRequest;
            if (!requestIds.has(doc.id) && data.fromUserId !== currentUser.uid) {
              requests.push({
                ...data,
                id: doc.id,
              });
              requestIds.add(doc.id);
              pendingIds.add(data.fromUserId);
              pendingIds.add(data.fromUserPrn);
            }
          });
        } catch (fallbackError) {
          console.error('Error fetching by userId (fallback):', fallbackError);
        }
      }

      // Also check by PRN (for cases where toUserId might be null or different)
      try {
        const requestsByPrnQuery = query(
          requestsRef,
          where('toUserPrn', '==', currentUserData.prnOrStudentId),
          where('status', '==', 'pending'),
          orderBy('createdAt', 'desc')
        );
        const requestsByPrnSnapshot = await getDocs(requestsByPrnQuery);
        requestsByPrnSnapshot.forEach((doc) => {
          const data = doc.data() as ConnectionRequest;
          // Only add if not already in requests and not from current user
          if (!requestIds.has(doc.id) && data.fromUserId !== currentUser.uid) {
            requests.push({
              ...data,
              id: doc.id,
            });
            requestIds.add(doc.id);
            pendingIds.add(data.fromUserId);
            pendingIds.add(data.fromUserPrn);
          }
        });
      } catch (error) {
        // If orderBy fails, try without it
        try {
          const requestsByPrnQueryNoOrder = query(
            requestsRef,
            where('toUserPrn', '==', currentUserData.prnOrStudentId),
            where('status', '==', 'pending')
          );
          const requestsByPrnSnapshot = await getDocs(requestsByPrnQueryNoOrder);
          requestsByPrnSnapshot.forEach((doc) => {
            const data = doc.data() as ConnectionRequest;
            if (!requestIds.has(doc.id) && data.fromUserId !== currentUser.uid) {
              requests.push({
                ...data,
                id: doc.id,
              });
              requestIds.add(doc.id);
              pendingIds.add(data.fromUserId);
              pendingIds.add(data.fromUserPrn);
            }
          });
        } catch (fallbackError) {
          console.error('Error fetching by PRN (fallback):', fallbackError);
        }
      }

      // Sort by createdAt descending
      requests.sort((a, b) => {
        const aTime = a.createdAt instanceof Date ? a.createdAt.getTime() : (a.createdAt as Timestamp)?.toMillis() || 0;
        const bTime = b.createdAt instanceof Date ? b.createdAt.getTime() : (b.createdAt as Timestamp)?.toMillis() || 0;
        return bTime - aTime;
      });

      setPendingRequests(requests);
      setPendingRequestUserIds(pendingIds);
    } catch (error) {
      console.error('Error fetching pending requests:', error);
    }
  };

  const fetchSentRequests = async () => {
    if (!currentUser || !currentUserData) return;

    try {
      const requestsRef = collection(db, 'connectionRequests');
      
      // Fetch requests sent by current user
      const sentRequestsQuery = query(
        requestsRef,
        where('fromUserId', '==', currentUser.uid),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc')
      );
      const sentRequestsSnapshot = await getDocs(sentRequestsQuery);
      
      const sent: ConnectionRequest[] = [];
      const sentIds = new Set<string>();
      
      sentRequestsSnapshot.forEach((doc) => {
        const data = doc.data() as ConnectionRequest;
        sent.push({
          ...data,
          id: doc.id,
        });
        sentIds.add(data.toUserId || '');
        sentIds.add(data.toUserPrn);
      });

      // Also check by PRN
      const sentByPrnQuery = query(
        requestsRef,
        where('fromUserPrn', '==', currentUserData.prnOrStudentId),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc')
      );
      const sentByPrnSnapshot = await getDocs(sentByPrnQuery);
      sentByPrnSnapshot.forEach((doc) => {
        const data = doc.data() as ConnectionRequest;
        if (!sent.find(r => r.id === doc.id)) {
          sent.push({
            ...data,
            id: doc.id,
          });
          sentIds.add(data.toUserId || '');
          sentIds.add(data.toUserPrn);
        }
      });

      setSentRequests(sent);
      setSentRequestUserIds(sentIds);
    } catch (error) {
      console.error('Error fetching sent requests:', error);
    }
  };

  const fetchConnections = async () => {
    if (!currentUser) return;

    try {
      const connectionsRef = collection(db, 'connections');
      const connectedIds = new Set<string>();
      
      // Get connections where current user is user1
      const connections1Query = query(
        connectionsRef,
        where('user1Id', '==', currentUser.uid)
      );
      const connections1Snapshot = await getDocs(connections1Query);
      
      // Get connections where current user is user2
      const connections2Query = query(
        connectionsRef,
        where('user2Id', '==', currentUser.uid)
      );
      const connections2Snapshot = await getDocs(connections2Query);

      const allConnections: Connection[] = [];
      
      connections1Snapshot.forEach((doc) => {
        const data = doc.data();
        allConnections.push({
          id: doc.id,
          userId: data.user2Id,
          userPrn: data.user2Prn,
          userName: data.user2Name,
          userImage: data.user2Image,
          connectedAt: data.connectedAt,
        });
        connectedIds.add(data.user2Id);
        connectedIds.add(data.user2Prn);
      });

      connections2Snapshot.forEach((doc) => {
        const data = doc.data();
        allConnections.push({
          id: doc.id,
          userId: data.user1Id,
          userPrn: data.user1Prn,
          userName: data.user1Name,
          userImage: data.user1Image,
          connectedAt: data.connectedAt,
        });
        connectedIds.add(data.user1Id);
        connectedIds.add(data.user1Prn);
      });

      setConnections(allConnections);
      setConnectedUserIds(connectedIds);
    } catch (error) {
      console.error('Error fetching connections:', error);
    }
  };

  const fetchSuggestions = async () => {
    if (!currentUser || !currentUserData) return;

    setLoadingSuggestions(true);
    try {
      // First, ensure we have the latest connections data
      // Fetch connections directly to ensure we have the most up-to-date list
      const connectionsRef = collection(db, 'connections');
      const currentConnectedIds = new Set<string>();
      
      // Get connections where current user is user1
      const connections1Query = query(
        connectionsRef,
        where('user1Id', '==', currentUser.uid)
      );
      const connections1Snapshot = await getDocs(connections1Query);
      
      // Get connections where current user is user2
      const connections2Query = query(
        connectionsRef,
        where('user2Id', '==', currentUser.uid)
      );
      const connections2Snapshot = await getDocs(connections2Query);

      connections1Snapshot.forEach((doc) => {
        const data = doc.data();
        currentConnectedIds.add(data.user2Id);
        currentConnectedIds.add(data.user2Prn);
      });

      connections2Snapshot.forEach((doc) => {
        const data = doc.data();
        currentConnectedIds.add(data.user1Id);
        currentConnectedIds.add(data.user1Prn);
      });

      const allSuggestions: SuggestedUser[] = [];
      const seenUserIds = new Set<string>();
      seenUserIds.add(currentUser.uid);
      seenUserIds.add(currentUserData.prnOrStudentId);
      // Add all connected user IDs and PRNs to seenUserIds to exclude them
      currentConnectedIds.forEach(id => seenUserIds.add(id));
      // Don't exclude pendingRequestUserIds - we want to show them with Accept button
      sentRequestUserIds.forEach(id => seenUserIds.add(id));

      // Batch fetch all student data at once for efficient lookups
      let allUsersSnapshot;
      try {
        const usersQuery = query(collection(db, 'users'), where('role', '==', 'student'));
        allUsersSnapshot = await getDocs(usersQuery);
      } catch {
        // Fallback if index not available - filter in memory
        const allUsers = await getDocs(collection(db, 'users'));
        allUsersSnapshot = allUsers;
      }

      const [allStudentsSnapshot, allAlumniSnapshot] = await Promise.all([
        getDocs(collection(db, 'currentStudents')),
        getDocs(collection(db, 'alumni')),
      ]);

      // Create lookup maps for O(1) access
      const studentMap = new Map<string, { department?: string }>();
      const alumniMap = new Map<string, { department?: string; graduationYear?: string; fullName?: string }>();
      
      allStudentsSnapshot.forEach((doc) => {
        const data = doc.data();
        studentMap.set(doc.id, { department: data.department });
      });

      allAlumniSnapshot.forEach((doc) => {
        const data = doc.data();
        alumniMap.set(doc.id, {
          department: data.department,
          graduationYear: data.graduationYear,
          fullName: data.fullName,
        });
      });

      // Helper function to get student status from maps (no async needed)
      const getStudentStatus = (prn: string): { isStudent: boolean; isAlumni: boolean; graduationYear?: string } => {
        if (studentMap.has(prn)) {
          return { isStudent: true, isAlumni: false };
        }
        if (alumniMap.has(prn)) {
          const alumniData = alumniMap.get(prn);
          return { isStudent: true, isAlumni: true, graduationYear: alumniData?.graduationYear };
        }
        return { isStudent: false, isAlumni: false };
      };

      // Filter users to only those who are verified students/alumni
      interface ValidStudentUser {
        doc: { id: string };
        data: UserData;
        status: { isStudent: boolean; isAlumni: boolean; graduationYear?: string };
      }
      const validStudentUsers: ValidStudentUser[] = [];
      
      allUsersSnapshot.forEach((userDoc) => {
        if (userDoc.id === currentUser.uid) return;
        const userData = userDoc.data() as UserData;
        // Double check role if query didn't filter (fallback case)
        if (userData.role !== 'student' || !userData.prnOrStudentId) return;
        
        const status = getStudentStatus(userData.prnOrStudentId);
        if (status.isStudent) {
          validStudentUsers.push({ doc: { id: userDoc.id }, data: userData, status });
        }
      });

      // 1. Users with same skills
      if (currentUserData.skills && currentUserData.skills.length > 0) {
        const skillNames = currentUserData.skills.map(s => s.name.toLowerCase());
        
        validStudentUsers.forEach(({ doc: userDoc, data: userData, status }) => {
          if (seenUserIds.has(userDoc.id) || seenUserIds.has(userData.prnOrStudentId)) return;
          
          const userSkills = userData.skills || [];
          const hasCommonSkill = userSkills.some(skill => 
            skillNames.includes(skill.name.toLowerCase())
          );

          if (hasCommonSkill) {
            const commonSkills = userSkills.filter(skill => 
              skillNames.includes(skill.name.toLowerCase())
            );
            seenUserIds.add(userDoc.id);
            seenUserIds.add(userData.prnOrStudentId);
            
            allSuggestions.push({
              userId: userDoc.id,
              userPrn: userData.prnOrStudentId,
              userName: userData.fullName,
              userImage: userData.profileImage,
              department: userData.department || (status.isAlumni ? alumniMap.get(userData.prnOrStudentId)?.department : studentMap.get(userData.prnOrStudentId)?.department),
              skills: userSkills,
              certifications: userData.certifications,
              isAlumni: status.isAlumni,
              graduationYear: status.graduationYear,
              reason: `Shares ${commonSkills.length} skill${commonSkills.length > 1 ? 's' : ''}: ${commonSkills.map(s => s.name).join(', ')}`,
              reasonType: 'same_skill',
            });
          }
        });
      }

      // 2. Users with same certifications
      if (currentUserData.certifications && currentUserData.certifications.length > 0) {
        const certNames = currentUserData.certifications.map(c => c.name.toLowerCase());
        
        validStudentUsers.forEach(({ doc: userDoc, data: userData, status }) => {
          if (seenUserIds.has(userDoc.id) || seenUserIds.has(userData.prnOrStudentId)) return;
          
          const userCerts = userData.certifications || [];
          const hasCommonCert = userCerts.some(cert => 
            certNames.includes(cert.name.toLowerCase())
          );

          if (hasCommonCert) {
            const commonCerts = userCerts.filter(cert => 
              certNames.includes(cert.name.toLowerCase())
            );
            seenUserIds.add(userDoc.id);
            seenUserIds.add(userData.prnOrStudentId);
            
            allSuggestions.push({
              userId: userDoc.id,
              userPrn: userData.prnOrStudentId,
              userName: userData.fullName,
              userImage: userData.profileImage,
              department: userData.department || (status.isAlumni ? alumniMap.get(userData.prnOrStudentId)?.department : studentMap.get(userData.prnOrStudentId)?.department),
              skills: userData.skills,
              certifications: userCerts,
              isAlumni: status.isAlumni,
              graduationYear: status.graduationYear,
              reason: `Has ${commonCerts.length} certification${commonCerts.length > 1 ? 's' : ''}: ${commonCerts.map(c => c.name).join(', ')}`,
              reasonType: 'same_certification',
            });
          }
        });
      }

      // 3. Alumni with same skills (prioritize alumni)
      if (currentUserData.skills && currentUserData.skills.length > 0) {
        const skillNames = currentUserData.skills.map(s => s.name.toLowerCase());
        
        validStudentUsers.forEach(({ doc: userDoc, data: userData, status }) => {
          if (!status.isAlumni) return;
          if (seenUserIds.has(userDoc.id) || seenUserIds.has(userData.prnOrStudentId)) return;
          
          const userSkills = userData.skills || [];
          const hasCommonSkill = userSkills.some(skill => 
            skillNames.includes(skill.name.toLowerCase())
          );

          if (hasCommonSkill) {
            const commonSkills = userSkills.filter(skill => 
              skillNames.includes(skill.name.toLowerCase())
            );
            seenUserIds.add(userDoc.id);
            seenUserIds.add(userData.prnOrStudentId);
            
            const alumniData = alumniMap.get(userData.prnOrStudentId);
            allSuggestions.push({
              userId: userDoc.id,
              userPrn: userData.prnOrStudentId,
              userName: alumniData?.fullName || userData.fullName,
              userImage: userData.profileImage,
              department: userData.department || alumniData?.department,
              skills: userSkills,
              certifications: userData.certifications,
              isAlumni: true,
              graduationYear: status.graduationYear,
              reason: `Alumni with ${commonSkills.length} matching skill${commonSkills.length > 1 ? 's' : ''}: ${commonSkills.map(s => s.name).join(', ')}`,
              reasonType: 'alumni_skill',
            });
          }
        });
      }

      // 4. Random suggestions (users not already connected or suggested)
      const randomCandidates = validStudentUsers.filter(({ doc: userDoc, data: userData }) => 
        !seenUserIds.has(userDoc.id) && !seenUserIds.has(userData.prnOrStudentId)
      );

      // Shuffle and take random users
      const shuffled = randomCandidates.sort(() => 0.5 - Math.random()).slice(0, 10);
      
      shuffled.forEach(({ doc: userDoc, data: userData, status }) => {
        seenUserIds.add(userDoc.id);
        seenUserIds.add(userData.prnOrStudentId);
        
        allSuggestions.push({
          userId: userDoc.id,
          userPrn: userData.prnOrStudentId,
          userName: userData.fullName,
          userImage: userData.profileImage,
          department: userData.department || (status.isAlumni ? alumniMap.get(userData.prnOrStudentId)?.department : studentMap.get(userData.prnOrStudentId)?.department),
          skills: userData.skills,
          certifications: userData.certifications,
          isAlumni: status.isAlumni,
          graduationYear: status.graduationYear,
          reason: 'Suggested for you',
          reasonType: 'random',
        });
      });

      // Shuffle all suggestions and limit to 20
      const finalSuggestions = allSuggestions.sort(() => 0.5 - Math.random()).slice(0, 20);
      setSuggestions(finalSuggestions);
    } catch (error) {
      console.error('Error fetching suggestions:', error);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const createNotification = async (
    recipientId: string,
    type: 'like' | 'comment' | 'connection_request' | 'connection_accepted' | 'post_shared' | 'job_application',
    data: {
      actorId: string;
      actorName: string;
      actorImage?: string;
      postId?: string;
      postType?: string;
      commentId?: string;
      connectionRequestId?: string;
      jobId?: string;
    }
  ) => {
    try {
      // Don't create notification if user is notifying themselves
      if (recipientId === currentUser?.uid) return;

      const notificationsRef = collection(db, 'notifications');
      await addDoc(notificationsRef, {
        recipientId,
        type,
        ...data,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error creating notification:', error);
    }
  };

  const handleAcceptRequest = async (request: ConnectionRequest) => {
    if (!currentUser || !currentUserData) return;

    try {
      // Create connection document (use sorted IDs to avoid duplicates)
      const userIds = [request.fromUserId, currentUser.uid].sort();
      const connectionId = `${userIds[0]}_${userIds[1]}`;
      
      // Check if connection already exists
      const connectionRef = doc(db, 'connections', connectionId);
      const connectionDoc = await getDoc(connectionRef);
      
      if (!connectionDoc.exists()) {
        // Create new connection
        await setDoc(connectionRef, {
          user1Id: userIds[0],
          user1Prn: userIds[0] === request.fromUserId ? request.fromUserPrn : currentUserData.prnOrStudentId,
          user1Name: userIds[0] === request.fromUserId ? request.fromUserName : currentUserData.fullName,
          user1Image: userIds[0] === request.fromUserId ? (request.fromUserImage || null) : (currentUserData.profileImage || null),
          user2Id: userIds[1],
          user2Prn: userIds[1] === request.fromUserId ? request.fromUserPrn : currentUserData.prnOrStudentId,
          user2Name: userIds[1] === request.fromUserId ? request.fromUserName : currentUserData.fullName,
          user2Image: userIds[1] === request.fromUserId ? (request.fromUserImage || null) : (currentUserData.profileImage || null),
          connectedAt: Timestamp.now(),
        });
      }

      // Update request status to accepted
      const requestRef = doc(db, 'connectionRequests', request.id);
      await updateDoc(requestRef, {
        status: 'accepted',
        acceptedAt: Timestamp.now(),
      });

      // Create notification for the person who sent the request
      await createNotification(request.fromUserId, 'connection_accepted', {
        actorId: currentUser.uid,
        actorName: currentUserData.fullName || 'Someone',
        actorImage: currentUserData.profileImage || undefined,
        connectionRequestId: request.id,
      });

      // Update local state
      setPendingRequests(prev => prev.filter(r => r.id !== request.id));
      setConnections(prev => {
        // Check if connection already exists
        const exists = prev.find(c => c.userPrn === request.fromUserPrn || c.userId === request.fromUserId);
        if (exists) return prev;
        
        return [...prev, {
          id: connectionId,
          userId: request.fromUserId,
          userPrn: request.fromUserPrn,
          userName: request.fromUserName,
          userImage: request.fromUserImage,
          connectedAt: Timestamp.now(),
        }];
      });
      
      // Update connected IDs
      setConnectedUserIds(prev => new Set([...prev, request.fromUserId, request.fromUserPrn]));
      setPendingRequestUserIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(request.fromUserId);
        newSet.delete(request.fromUserPrn);
        return newSet;
      });

      // Refresh all data
      await fetchPendingRequests();
      await fetchConnections();
      
      // Refresh suggestions to remove the newly connected user
      if (activeTab === 'suggestions') {
        await fetchSuggestions();
      }
    } catch (error) {
      console.error('Error accepting connection request:', error);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    if (!currentUser || !currentUserData) return;

    try {
      const requestRef = doc(db, 'connectionRequests', requestId);
      await updateDoc(requestRef, {
        status: 'rejected',
        rejectedAt: Timestamp.now(),
      });

      // Find the request to get user info
      const request = pendingRequests.find(r => r.id === requestId);
      if (request) {
        setPendingRequestUserIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(request.fromUserId);
          newSet.delete(request.fromUserPrn);
          return newSet;
        });
      }

      setPendingRequests(prev => prev.filter(r => r.id !== requestId));
      
      // Refresh suggestions to show the rejected user again
      if (activeTab === 'suggestions') {
        await fetchSuggestions();
      }
    } catch (error) {
      console.error('Error rejecting connection request:', error);
    }
  };

  const handleConnectFromSuggestion = async (suggestedUser: SuggestedUser) => {
    if (!currentUser || !currentUserData) return;

    try {
      // Try to get the recipient's userId if not available
      let recipientUserId = suggestedUser.userId;
      if (!recipientUserId && suggestedUser.userPrn) {
        // Try to find user by PRN in users collection
        try {
          const usersQuery = query(
            collection(db, 'users'),
            where('prnOrStudentId', '==', suggestedUser.userPrn)
          );
          const usersSnapshot = await getDocs(usersQuery);
          if (!usersSnapshot.empty) {
            recipientUserId = usersSnapshot.docs[0].id;
          }
        } catch (error) {
          console.error('Error fetching recipient userId:', error);
        }
      }

      // Create a unique request ID - use fromUserId_toUserPrn format for consistency
      // This ensures only one pending request exists between two users
      const requestId = `${currentUser.uid}_${suggestedUser.userPrn}`;
      const requestRef = doc(db, 'connectionRequests', requestId);
      
      // Check if request already exists
      const existingRequest = await getDoc(requestRef);
      if (existingRequest.exists()) {
        const existingData = existingRequest.data();
        if (existingData.status === 'pending') {
          // Request already exists and is pending
          return;
        }
      }
      
      await setDoc(requestRef, {
        fromUserId: currentUser.uid,
        fromUserPrn: currentUserData.prnOrStudentId,
        fromUserName: currentUserData.fullName,
        fromUserImage: currentUserData.profileImage || null,
        toUserId: recipientUserId || null,
        toUserPrn: suggestedUser.userPrn,
        toUserName: suggestedUser.userName,
        status: 'pending',
        createdAt: Timestamp.now(),
      });

      // Create notification for the recipient
      if (recipientUserId) {
        await createNotification(recipientUserId, 'connection_request', {
          actorId: currentUser.uid,
          actorName: currentUserData.fullName || 'Someone',
          actorImage: currentUserData.profileImage || undefined,
          connectionRequestId: requestId,
        });
      }
      
      // Update state to reflect sent request immediately
      setSentRequestUserIds(prev => {
        const newSet = new Set(prev);
        if (recipientUserId) newSet.add(recipientUserId);
        newSet.add(suggestedUser.userPrn);
        return newSet;
      });
      setSentRequests(prev => [...prev, {
        id: requestId,
        fromUserId: currentUser.uid,
        fromUserPrn: currentUserData.prnOrStudentId,
        fromUserName: currentUserData.fullName,
        fromUserImage: currentUserData.profileImage,
        toUserId: recipientUserId || '',
        toUserPrn: suggestedUser.userPrn,
        toUserName: suggestedUser.userName,
        status: 'pending',
        createdAt: Timestamp.now(),
      }]);
      
      // Refresh sent requests to ensure consistency
      await fetchSentRequests();
    } catch (error) {
      console.error('Error sending connection request:', error);
    }
  };

  const handleCancelRequestFromSuggestion = async (suggestedUser: SuggestedUser) => {
    if (!currentUser || !currentUserData) return;

    try {
      const requestId = `${currentUser.uid}_${suggestedUser.userPrn}`;
      const requestRef = doc(db, 'connectionRequests', requestId);
      
      // Check if request exists
      const existingRequest = await getDoc(requestRef);
      if (existingRequest.exists()) {
        await deleteDoc(requestRef);
      }

      // Update state to remove from sent requests
      setSentRequestUserIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(suggestedUser.userId || '');
        newSet.delete(suggestedUser.userPrn);
        return newSet;
      });
      
      setSentRequests(prev => prev.filter(r => r.id !== requestId));
      
      // Refresh sent requests to ensure consistency
      await fetchSentRequests();
    } catch (error) {
      console.error('Error canceling connection request:', error);
    }
  };

  const handleAcceptRequestFromSuggestion = async (suggestedUser: SuggestedUser) => {
    if (!currentUser || !currentUserData) return;

    try {
      // Find the pending request from this user
      const requestsRef = collection(db, 'connectionRequests');
      let requestToAccept: ConnectionRequest | null = null;
      let requestId: string | null = null;

      // Try to find request by checking both userId and PRN
      const requestQueries = [
        query(
          requestsRef,
          where('fromUserId', '==', suggestedUser.userId),
          where('toUserId', '==', currentUser.uid),
          where('status', '==', 'pending')
        ),
        query(
          requestsRef,
          where('fromUserPrn', '==', suggestedUser.userPrn),
          where('toUserPrn', '==', currentUserData.prnOrStudentId),
          where('status', '==', 'pending')
        )
      ];

      for (const requestQuery of requestQueries) {
        try {
          const requestSnapshot = await getDocs(requestQuery);
          if (!requestSnapshot.empty) {
            const doc = requestSnapshot.docs[0];
            requestToAccept = { id: doc.id, ...doc.data() } as ConnectionRequest;
            requestId = doc.id;
            break;
          }
        } catch (error) {
          // Continue to next query if this one fails
          continue;
        }
      }

      // Also check by request ID format (reverse: fromUserPrn_toUserPrn)
      if (!requestToAccept) {
        const reverseRequestId = `${suggestedUser.userPrn}_${currentUserData.prnOrStudentId}`;
        const reverseRequestRef = doc(db, 'connectionRequests', reverseRequestId);
        const reverseRequestDoc = await getDoc(reverseRequestRef);
        if (reverseRequestDoc.exists()) {
          const data = reverseRequestDoc.data();
          if (data.status === 'pending') {
            requestToAccept = { id: reverseRequestId, ...data } as ConnectionRequest;
            requestId = reverseRequestId;
          }
        }
      }

      if (!requestToAccept || !requestId) {
        console.error('Request not found');
        return;
      }

      // Create connection document (use sorted IDs to avoid duplicates)
      const userIds = [requestToAccept.fromUserId, currentUser.uid].sort();
      const connectionId = `${userIds[0]}_${userIds[1]}`;
      
      // Check if connection already exists
      const connectionRef = doc(db, 'connections', connectionId);
      const connectionDoc = await getDoc(connectionRef);
      
      if (!connectionDoc.exists()) {
        // Create new connection
        await setDoc(connectionRef, {
          user1Id: userIds[0],
          user1Prn: userIds[0] === requestToAccept.fromUserId ? requestToAccept.fromUserPrn : currentUserData.prnOrStudentId,
          user1Name: userIds[0] === requestToAccept.fromUserId ? requestToAccept.fromUserName : currentUserData.fullName,
          user1Image: userIds[0] === requestToAccept.fromUserId ? (requestToAccept.fromUserImage || null) : (currentUserData.profileImage || null),
          user2Id: userIds[1],
          user2Prn: userIds[1] === requestToAccept.fromUserId ? requestToAccept.fromUserPrn : currentUserData.prnOrStudentId,
          user2Name: userIds[1] === requestToAccept.fromUserId ? requestToAccept.fromUserName : currentUserData.fullName,
          user2Image: userIds[1] === requestToAccept.fromUserId ? (requestToAccept.fromUserImage || null) : (currentUserData.profileImage || null),
          connectedAt: Timestamp.now(),
        });
      }

      // Update request status to accepted
      const requestRef = doc(db, 'connectionRequests', requestId);
      await updateDoc(requestRef, {
        status: 'accepted',
        acceptedAt: Timestamp.now(),
      });

      // Create notification for the person who sent the request
      await createNotification(requestToAccept.fromUserId, 'connection_accepted', {
        actorId: currentUser.uid,
        actorName: currentUserData.fullName || 'Someone',
        actorImage: currentUserData.profileImage || undefined,
        connectionRequestId: requestId,
      });

      // Update local state
      setPendingRequests(prev => prev.filter(r => r.id !== requestId));
      setConnections(prev => {
        // Check if connection already exists
        const exists = prev.find(c => c.userPrn === requestToAccept.fromUserPrn || c.userId === requestToAccept.fromUserId);
        if (exists) return prev;
        
        return [...prev, {
          id: connectionId,
          userId: requestToAccept.fromUserId,
          userPrn: requestToAccept.fromUserPrn,
          userName: requestToAccept.fromUserName,
          userImage: requestToAccept.fromUserImage,
          connectedAt: Timestamp.now(),
        }];
      });
      
      // Update connected IDs
      setConnectedUserIds(prev => new Set([...prev, requestToAccept.fromUserId, requestToAccept.fromUserPrn]));
      setPendingRequestUserIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(requestToAccept.fromUserId);
        newSet.delete(requestToAccept.fromUserPrn);
        return newSet;
      });

      // Refresh all data
      await fetchPendingRequests();
      await fetchConnections();
      
      // Refresh suggestions to update the UI
      if (activeTab === 'suggestions') {
        await fetchSuggestions();
      }
    } catch (error) {
      console.error('Error accepting connection request from suggestion:', error);
    }
  };

  const formatTimeAgo = (timestamp: Timestamp | Date | undefined) => {
    if (!timestamp) return 'Recently';
    let date: Date;
    if (timestamp instanceof Date) {
      date = timestamp;
    } else if (timestamp && typeof timestamp === 'object' && 'toDate' in timestamp) {
      date = (timestamp as Timestamp).toDate();
    } else {
      date = new Date();
    }
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getReasonIcon = (reasonType?: string) => {
    switch (reasonType) {
      case 'same_skill':
        return <TrendingUp className="w-4 h-4 text-orange-600" />;
      case 'same_certification':
        return <Award className="w-4 h-4 text-orange-600" />;
      case 'alumni_skill':
        return <GraduationCap className="w-4 h-4 text-green-600" />;
      default:
        return <Sparkles className="w-4 h-4 text-yellow-600" />;
    }
  };

  const isConnected = (userPrn: string, userId?: string) => {
    return connectedUserIds.has(userPrn) || (userId ? connectedUserIds.has(userId) : false);
  };

  const hasSentRequest = (userPrn: string, userId?: string) => {
    return sentRequestUserIds.has(userPrn) || (userId ? sentRequestUserIds.has(userId) : false);
  };

  const hasReceivedRequest = (userPrn: string, userId?: string) => {
    return pendingRequestUserIds.has(userPrn) || (userId ? pendingRequestUserIds.has(userId) : false);
  };

  if (loading) {
    return (
      <RedditLayout>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Header */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2 flex items-center gap-2">
                  <Users className="w-6 h-6 text-orange-600" />
                  My Network
                </h1>
                <p className="text-gray-600">Connect with students and alumni, discover new opportunities</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="mt-6 flex gap-4 border-b border-gray-200">
              <button
                onClick={() => setActiveTab('suggestions')}
                className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                  activeTab === 'suggestions'
                    ? 'text-orange-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Sparkles className="w-4 h-4 inline mr-2" />
                Suggestions
                {activeTab === 'suggestions' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                )}
              </button>
              <button
                onClick={async () => {
                  setActiveTab('requests');
                  if (currentUser && currentUserData) {
                    await fetchPendingRequests();
                    await fetchSentRequests();
                  }
                }}
                className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                  activeTab === 'requests'
                    ? 'text-orange-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Connection Requests
                {pendingRequests.length > 0 && (
                  <span className="ml-2 px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-semibold">
                    {pendingRequests.length}
                  </span>
                )}
                {activeTab === 'requests' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                )}
              </button>
              <button
                onClick={() => setActiveTab('connections')}
                className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                  activeTab === 'connections'
                    ? 'text-orange-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                My Connections
                {connections.length > 0 && (
                  <span className="ml-2 px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full text-xs font-semibold">
                    {connections.length}
                  </span>
                )}
                {activeTab === 'connections' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                )}
              </button>
            </div>
          </div>

          {/* Content */}
          {activeTab === 'suggestions' ? (
            <div className="space-y-6">
              {loadingSuggestions ? (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
                  <p className="mt-4 text-gray-600">Loading suggestions...</p>
                </div>
              ) : suggestions.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {suggestions.map((suggestion) => (
                    <div
                      key={suggestion.userPrn}
                      className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-all"
                    >
                      <div className="p-6">
                        <div className="flex items-start gap-4 mb-4">
                          <div
                            className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100 cursor-pointer"
                            onClick={() => navigate(`/user/${suggestion.userPrn}`)}
                          >
                            {suggestion.userImage ? (
                              <img
                                src={suggestion.userImage}
                                alt={suggestion.userName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-white font-bold text-lg">
                                {getInitials(suggestion.userName)}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3
                              className="text-lg font-semibold text-gray-900 mb-1 cursor-pointer hover:text-orange-600 truncate"
                              onClick={() => navigate(`/user/${suggestion.userPrn}`)}
                            >
                              {suggestion.userName}
                            </h3>
                            {suggestion.department && (
                              <p className="text-sm text-gray-600 mb-1">{suggestion.department}</p>
                            )}
                            {suggestion.isAlumni && suggestion.graduationYear && (
                              <p className="text-xs text-orange-600 flex items-center gap-1">
                                <GraduationCap className="w-3 h-3" />
                                Alumni • {suggestion.graduationYear}
                              </p>
                            )}
                          </div>
                        </div>

                        {suggestion.reason && (
                          <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-start gap-2">
                              {getReasonIcon(suggestion.reasonType)}
                              <p className="text-xs text-gray-700 flex-1">{suggestion.reason}</p>
                            </div>
                          </div>
                        )}

                        {suggestion.skills && suggestion.skills.length > 0 && (
                          <div className="mb-4">
                            <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Skills</p>
                            <div className="flex flex-wrap gap-1">
                              {suggestion.skills.slice(0, 3).map((skill) => (
                                <span
                                  key={skill.id}
                                  className="px-2 py-1 bg-orange-50 text-orange-700 rounded text-xs font-medium"
                                >
                                  {skill.name}
                                </span>
                              ))}
                              {suggestion.skills.length > 3 && (
                                <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-medium">
                                  +{suggestion.skills.length - 3}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="flex gap-2">
                          {isConnected(suggestion.userPrn, suggestion.userId) ? (
                            <div className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-50 text-green-700 rounded-lg font-medium text-sm">
                              <UserCheck className="w-4 h-4" />
                              Connected
                            </div>
                          ) : hasReceivedRequest(suggestion.userPrn, suggestion.userId) ? (
                            <button
                              onClick={() => handleAcceptRequestFromSuggestion(suggestion)}
                              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors shadow-sm"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Accept Request
                            </button>
                          ) : hasSentRequest(suggestion.userPrn, suggestion.userId) ? (
                            <button
                              onClick={() => handleCancelRequestFromSuggestion(suggestion)}
                              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-200 transition-colors"
                            >
                              <X className="w-4 h-4" />
                              Cancel Request
                            </button>
                          ) : (
                            <button
                              onClick={() => handleConnectFromSuggestion(suggestion)}
                              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors shadow-sm"
                            >
                              <UserPlus className="w-4 h-4" />
                              Connect
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/user/${suggestion.userPrn}`)}
                            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-200 transition-colors"
                          >
                            View
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <Sparkles className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Suggestions Available</h3>
                  <p className="text-gray-600">Complete your profile with skills and certifications to get personalized suggestions.</p>
                </div>
              )}
            </div>
          ) : activeTab === 'requests' ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              {pendingRequests.length > 0 ? (
                <>
                  <div className="p-4 border-b border-gray-200 bg-gray-50">
                    <h3 className="text-sm font-semibold text-gray-700">Received Requests ({pendingRequests.length})</h3>
                    <p className="text-xs text-gray-500 mt-1">People who want to connect with you</p>
                  </div>
                  <div className="divide-y divide-gray-200">
                    {pendingRequests.map((request) => (
                    <div
                      key={request.id}
                      className="p-6 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-4 flex-1">
                          <div
                            className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100 cursor-pointer"
                            onClick={() => navigate(`/user/${request.fromUserPrn}`)}
                          >
                            {request.fromUserImage ? (
                              <img
                                src={request.fromUserImage}
                                alt={request.fromUserName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-white font-bold text-lg">
                                {getInitials(request.fromUserName)}
                              </span>
                            )}
                          </div>
                          <div className="flex-1">
                            <h3
                              className="text-lg font-semibold text-gray-900 mb-1 cursor-pointer hover:text-orange-600"
                              onClick={() => navigate(`/user/${request.fromUserPrn}`)}
                            >
                              {request.fromUserName}
                            </h3>
                            <p className="text-sm text-gray-600 mb-2">
                              PRN: {request.fromUserPrn}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              <Clock className="w-3 h-3" />
                              <span>Requested {formatTimeAgo(request.createdAt)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleAcceptRequest(request)}
                            className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors shadow-sm"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Accept
                          </button>
                          <button
                            onClick={() => handleRejectRequest(request.id)}
                            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium text-sm hover:bg-gray-200 transition-colors"
                          >
                            <X className="w-4 h-4" />
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="p-12 text-center">
                  <UserPlus className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Pending Requests</h3>
                  <p className="text-gray-600">You don't have any pending connection requests at the moment.</p>
                </div>
              )}
              
              {/* Sent Requests Section */}
              {sentRequests.length > 0 && (
                <>
                  <div className="p-4 border-t border-gray-200 bg-gray-50">
                    <h3 className="text-sm font-semibold text-gray-700">Sent Requests ({sentRequests.length})</h3>
                    <p className="text-xs text-gray-500 mt-1">Requests you've sent that are pending</p>
                  </div>
                  <div className="divide-y divide-gray-200">
                    {sentRequests.map((request) => (
                      <div
                        key={request.id}
                        className="p-6 hover:bg-gray-50 transition-colors"
                      >
                        <div className="flex items-start gap-4">
                          <div
                            className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100 cursor-pointer"
                            onClick={() => navigate(`/user/${request.toUserPrn}`)}
                          >
                            <span className="text-white font-bold text-lg">
                              {getInitials(request.toUserName)}
                            </span>
                          </div>
                          <div className="flex-1">
                            <h3
                              className="text-lg font-semibold text-gray-900 mb-1 cursor-pointer hover:text-orange-600"
                              onClick={() => navigate(`/user/${request.toUserPrn}`)}
                            >
                              {request.toUserName}
                            </h3>
                            <p className="text-sm text-gray-600 mb-2">
                              PRN: {request.toUserPrn}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              <Clock className="w-3 h-3" />
                              <span>Request sent {formatTimeAgo(request.createdAt)}</span>
                            </div>
                          </div>
                          <div className="flex items-center">
                            <div className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg font-medium text-sm">
                              <Clock className="w-4 h-4 inline mr-2" />
                              Pending
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              {connections.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-6">
                  {connections.map((connection) => (
                    <div
                      key={connection.id}
                      className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 hover:shadow-md transition-all cursor-pointer"
                      onClick={() => navigate(`/user/${connection.userPrn}`)}
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div
                          className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100"
                        >
                          {connection.userImage ? (
                            <img
                              src={connection.userImage}
                              alt={connection.userName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-white font-semibold text-sm">
                              {getInitials(connection.userName)}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-semibold text-gray-900 truncate">
                            {connection.userName}
                          </h3>
                          <p className="text-xs text-gray-500 truncate">
                            {connection.userPrn}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <UserCheck className="w-3 h-3 text-green-600" />
                        <span>Connected {formatTimeAgo(connection.connectedAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center">
                  <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Connections Yet</h3>
                  <p className="text-gray-600">Start connecting with students and alumni to build your network.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </RedditLayout>
  );
};

export default NetworkPage;
