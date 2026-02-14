import { MessageCircle, X } from 'lucide-react';
import { Timestamp, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { useEffect, useState } from 'react';

import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface OnlineAlumni {
  uid: string;
  prnOrStudentId: string;
  fullName: string;
  profileImage?: string;
  department?: string;
  cameOnlineAt: Timestamp | Date;
}

interface OnlineAlumniNotificationsProps {
  userRole?: 'student' | 'alumni' | 'staff' | 'admin' | 'recruiter' | 'employer';
}

const OnlineAlumniNotifications = ({ userRole }: OnlineAlumniNotificationsProps) => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('');
  const [onlineAlumni, setOnlineAlumni] = useState<OnlineAlumni[]>([]);
  const [dismissedNotifications, setDismissedNotifications] = useState<Set<string>>(new Set());

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          // Get user role
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            const role = data.role || '';
            setCurrentUserRole(role);
          } else {
            // Check if student
            const prnOrStudentId = userDocSnap.data()?.prnOrStudentId;
            if (prnOrStudentId) {
              const studentDocRef = doc(db, 'currentStudents', prnOrStudentId);
              const studentDocSnap = await getDoc(studentDocRef);
              if (studentDocSnap.exists()) {
                setCurrentUserRole('student');
              }
            }
          }
        } catch (error) {
          console.error('Error fetching user role:', error);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Only show notifications to students
    if (currentUserRole !== 'student' && userRole !== 'student') {
      return;
    }

    if (!currentUser) return;

    // Track previously seen online users to detect new online events
    const previouslyOnline = new Set<string>();

    // Listen to online alumni
    const userStatusRef = collection(db, 'userStatus');
    const onlineQuery = query(userStatusRef, where('online', '==', true));

    const unsubscribe = onSnapshot(onlineQuery, async (snapshot) => {
      const onlineUsers: OnlineAlumni[] = [];
      const newlyOnlineUsers: OnlineAlumni[] = [];

      for (const statusDoc of snapshot.docs) {
        const statusData = statusDoc.data();
        const userId = statusDoc.id;

        // Skip current user
        if (userId === currentUser.uid) continue;

        try {
          // Check if user is alumni
          const userDocRef = doc(db, 'users', userId);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            const role = userData.role || '';

            // Check if alumni
            if (role === 'alumni' || userData.prnOrStudentId) {
              const alumniDocRef = doc(db, 'alumni', userData.prnOrStudentId || userId);
              const alumniDocSnap = await getDoc(alumniDocRef);

              if (alumniDocSnap.exists()) {
                const alumniData = alumniDocSnap.data();
                const cameOnlineAt = statusData.updatedAt || statusData.lastSeen || Timestamp.now();

                // Only show if came online in last 5 minutes
                const cameOnlineTime = cameOnlineAt instanceof Timestamp 
                  ? cameOnlineAt.toDate() 
                  : new Date(cameOnlineAt);
                const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

                if (cameOnlineTime >= fiveMinutesAgo) {
                  const alumniInfo: OnlineAlumni = {
                    uid: userId,
                    prnOrStudentId: userData.prnOrStudentId || userId,
                    fullName: userData.fullName || alumniData.fullName || 'Alumni',
                    profileImage: userData.profileImage || alumniData.profileImage,
                    department: userData.department || alumniData.department,
                    cameOnlineAt: cameOnlineAt,
                  };

                  onlineUsers.push(alumniInfo);

                  // Check if this is a newly online user
                  if (!previouslyOnline.has(userId)) {
                    newlyOnlineUsers.push(alumniInfo);
                  }
                  previouslyOnline.add(userId);
                }
              }
            }
          }
        } catch (error) {
          console.error(`Error fetching user data for ${userId}:`, error);
        }
      }

      // Remove users who went offline
      const currentOnlineIds = new Set(onlineUsers.map(u => u.uid));
      previouslyOnline.forEach(uid => {
        if (!currentOnlineIds.has(uid)) {
          previouslyOnline.delete(uid);
        }
      });

      // Sort by most recently online
      onlineUsers.sort((a, b) => {
        const aTime = a.cameOnlineAt instanceof Timestamp ? a.cameOnlineAt.toMillis() : new Date(a.cameOnlineAt).getTime();
        const bTime = b.cameOnlineAt instanceof Timestamp ? b.cameOnlineAt.toMillis() : new Date(b.cameOnlineAt).getTime();
        return bTime - aTime;
      });

      setOnlineAlumni(onlineUsers);

      // Create notifications only for newly online alumni
      if (newlyOnlineUsers.length > 0 && currentUser) {
        for (const alumni of newlyOnlineUsers) {
          const notificationId = `online_${alumni.uid}_${currentUser.uid}`;
          
          // Check if notification already exists or was dismissed
          if (dismissedNotifications.has(notificationId)) continue;

          try {
            const notificationRef = doc(db, 'notifications', notificationId);
            const notificationDoc = await getDoc(notificationRef);

            if (!notificationDoc.exists()) {
              // Create notification
              await setDoc(notificationRef, {
                recipientId: currentUser.uid,
                type: 'alumni_online',
                actorId: alumni.uid,
                actorName: alumni.fullName,
                actorImage: alumni.profileImage,
                actorPrn: alumni.prnOrStudentId,
                read: false,
                createdAt: serverTimestamp(),
                message: `${alumni.fullName} is now online`,
              });
            }
          } catch (error) {
            console.error('Error creating notification:', error);
          }
        }
      }
    }, (error) => {
      console.error('Error listening to online users:', error);
    });

    return () => unsubscribe();
  }, [currentUser, currentUserRole, userRole, dismissedNotifications]);

  const handleDismiss = (alumniUid: string) => {
    if (!currentUser) return;
    const notificationId = `online_${alumniUid}_${currentUser.uid}`;
    setDismissedNotifications(prev => new Set([...prev, notificationId]));
  };

  const handleMessageClick = async (alumni: OnlineAlumni) => {
    if (!currentUser) return;

    try {
      // Find or create conversation
      const conversationsRef = collection(db, 'conversations');
      const conversation1Query = query(
        conversationsRef,
        where('participant1Id', '==', currentUser.uid),
        where('participant2Id', '==', alumni.uid)
      );
      const conversation2Query = query(
        conversationsRef,
        where('participant1Id', '==', alumni.uid),
        where('participant2Id', '==', currentUser.uid)
      );

      const [snapshot1, snapshot2] = await Promise.all([
        getDocs(conversation1Query),
        getDocs(conversation2Query),
      ]);

      let conversationId: string;

      if (!snapshot1.empty) {
        conversationId = snapshot1.docs[0].id;
      } else if (!snapshot2.empty) {
        conversationId = snapshot2.docs[0].id;
      } else {
        // Create new conversation
        const newConversationRef = doc(conversationsRef);
        conversationId = newConversationRef.id;

        // Get current user data
        const currentUserDocRef = doc(db, 'users', currentUser.uid);
        const currentUserDocSnap = await getDoc(currentUserDocRef);
        const currentUserData = currentUserDocSnap.data();

        await setDoc(newConversationRef, {
          participant1Id: currentUser.uid,
          participant1Prn: currentUserData?.prnOrStudentId || '',
          participant1Name: currentUserData?.fullName || 'Student',
          participant1Image: currentUserData?.profileImage || null,
          participant2Id: alumni.uid,
          participant2Prn: alumni.prnOrStudentId,
          participant2Name: alumni.fullName,
          participant2Image: alumni.profileImage || null,
          lastMessage: '',
          lastMessageAt: serverTimestamp(),
          unreadCount1: 0,
          unreadCount2: 0,
          updatedAt: serverTimestamp(),
        });
      }

      // Navigate to messaging with conversation
      navigate('/messaging', { state: { conversationId } });
    } catch (error) {
      console.error('Error creating/finding conversation:', error);
      // Navigate to messaging page anyway
      navigate('/messaging');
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

  // Only show to students
  if (currentUserRole !== 'student' && userRole !== 'student') {
    return null;
  }

  // Filter out dismissed notifications
  const visibleAlumni = onlineAlumni.filter(alumni => {
    if (!currentUser) return false;
    const notificationId = `online_${alumni.uid}_${currentUser.uid}`;
    return !dismissedNotifications.has(notificationId);
  });

  if (visibleAlumni.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm w-full space-y-3">
      {visibleAlumni.slice(0, 3).map((alumni) => (
        <div
          key={alumni.uid}
          className="bg-white rounded-lg shadow-lg border border-orange-200 p-4 animate-slide-up"
          style={{
            animation: 'slideUp 0.3s ease-out',
          }}
        >
          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              {alumni.profileImage ? (
                <img
                  src={alumni.profileImage}
                  alt={alumni.fullName}
                  className="w-12 h-12 rounded-full object-cover ring-2 ring-orange-500"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center ring-2 ring-orange-500">
                  <span className="text-white font-semibold text-sm">
                    {getInitials(alumni.fullName)}
                  </span>
                </div>
              )}
              <div className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 border-2 border-white rounded-full"></div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2 mb-1">
                <div>
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {alumni.fullName}
                  </p>
                  <p className="text-xs text-gray-500">
                    {alumni.department || 'Alumni'} • Online now
                  </p>
                </div>
                <button
                  onClick={() => handleDismiss(alumni.uid)}
                  className="text-gray-400 hover:text-gray-600 flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={() => handleMessageClick(alumni)}
                className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
              >
                <MessageCircle className="w-4 h-4" />
                Send Message
              </button>
            </div>
          </div>
        </div>
      ))}
      {visibleAlumni.length > 3 && (
        <div className="bg-white rounded-lg shadow-lg border border-orange-200 p-3 text-center">
          <p className="text-xs text-gray-600">
            +{visibleAlumni.length - 3} more alumni online
          </p>
        </div>
      )}
      <style>{`
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
};

export default OnlineAlumniNotifications;

