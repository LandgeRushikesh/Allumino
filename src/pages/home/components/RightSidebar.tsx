import { Bell, CheckCircle2, Clock, Heart, MessageCircle, UserCheck, UserPlus, Users } from 'lucide-react';
import { Timestamp as FirestoreTimestamp, addDoc, collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { useCallback, useEffect, useState } from 'react';

import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface Update {
  id: string;
  title: string;
  content: string;
  category: string;
  author: string;
  createdAt: FirestoreTimestamp | Date;
  priority?: 'high' | 'medium' | 'low';
}

interface Notification {
  id: string;
  type: 'like' | 'comment' | 'connection_request' | 'connection_accepted' | 'post_shared' | 'job_application';
  actorName: string;
  actorImage?: string;
  read: boolean;
  createdAt: FirestoreTimestamp | Date | string;
}

interface SuggestedUser {
  userId: string;
  userPrn: string;
  userName: string;
  userImage?: string;
  department?: string;
  isAlumni?: boolean;
}

const RightSidebar = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<{ prnOrStudentId: string; fullName: string; profileImage?: string } | null>(null);
  const [latestUpdates, setLatestUpdates] = useState<Update[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<SuggestedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectedUserIds, setConnectedUserIds] = useState<Set<string>>(new Set());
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
            });
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const fetchConnections = useCallback(async () => {
    if (!currentUser) return;

    try {
      const connectionsRef = collection(db, 'connections');
      const [connections1Snapshot, connections2Snapshot] = await Promise.all([
        getDocs(query(connectionsRef, where('user1Id', '==', currentUser.uid))),
        getDocs(query(connectionsRef, where('user2Id', '==', currentUser.uid))),
      ]);

      const connectedIds = new Set<string>();
      connections1Snapshot.forEach((doc) => {
        const data = doc.data();
        connectedIds.add(data.user2Id);
        connectedIds.add(data.user2Prn);
      });
      connections2Snapshot.forEach((doc) => {
        const data = doc.data();
        connectedIds.add(data.user1Id);
        connectedIds.add(data.user1Prn);
      });

      setConnectedUserIds(connectedIds);

      // Fetch sent requests
      const requestsRef = collection(db, 'connectionRequests');
      const sentRequestsSnapshot = await getDocs(
        query(requestsRef, where('fromUserId', '==', currentUser.uid), where('status', '==', 'pending'))
      );

      const sentIds = new Set<string>();
      sentRequestsSnapshot.forEach((doc) => {
        const data = doc.data();
        sentIds.add(data.toUserId || '');
        sentIds.add(data.toUserPrn);
      });

      setSentRequestUserIds(sentIds);
    } catch (error) {
      console.error('Error fetching connections:', error);
    }
  }, [currentUser]);

  const fetchNotifications = useCallback(async () => {
    if (!currentUser) return;

    try {
      const notificationsRef = collection(db, 'notifications');
      const notificationsQuery = query(
        notificationsRef,
        where('recipientId', '==', currentUser.uid),
        orderBy('createdAt', 'desc')
      );

      const unsubscribe = onSnapshot(
        notificationsQuery,
        (snapshot) => {
          const notificationsList: Notification[] = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            notificationsList.push({
              id: doc.id,
              type: data.type || 'like',
              actorName: data.actorName || 'Someone',
              actorImage: data.actorImage,
              read: data.read || false,
              createdAt: data.createdAt || new Date(),
            });
          });

          // Sort and take first 3
          notificationsList.sort((a, b) => {
            const aTime = a.createdAt instanceof FirestoreTimestamp 
              ? a.createdAt.toDate().getTime()
              : a.createdAt instanceof Date
              ? a.createdAt.getTime()
              : new Date(a.createdAt as string).getTime();
            
            const bTime = b.createdAt instanceof FirestoreTimestamp
              ? b.createdAt.toDate().getTime()
              : b.createdAt instanceof Date
              ? b.createdAt.getTime()
              : new Date(b.createdAt as string).getTime();
            
            return bTime - aTime;
          });

          setNotifications(notificationsList.slice(0, 3));
        },
        (error) => {
          console.error('Error in notifications snapshot:', error);
          // Fallback without orderBy
          const fallbackQuery = query(
            notificationsRef,
            where('recipientId', '==', currentUser.uid)
          );
          const fallbackUnsubscribe = onSnapshot(fallbackQuery, (snapshot) => {
            const notificationsList: Notification[] = [];
            snapshot.forEach((doc) => {
              const data = doc.data();
              notificationsList.push({
                id: doc.id,
                type: data.type || 'like',
                actorName: data.actorName || 'Someone',
                actorImage: data.actorImage,
                read: data.read || false,
                createdAt: data.createdAt || new Date(),
              });
            });
            notificationsList.sort((a, b) => {
              const aTime = a.createdAt instanceof FirestoreTimestamp 
                ? a.createdAt.toDate().getTime()
                : a.createdAt instanceof Date
                ? a.createdAt.getTime()
                : new Date(a.createdAt as string).getTime();
              
              const bTime = b.createdAt instanceof FirestoreTimestamp
                ? b.createdAt.toDate().getTime()
                : b.createdAt instanceof Date
                ? b.createdAt.getTime()
                : new Date(b.createdAt as string).getTime();
              
              return bTime - aTime;
            });
            setNotifications(notificationsList.slice(0, 3));
          });
          return () => fallbackUnsubscribe();
        }
      );

      return () => unsubscribe();
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  }, [currentUser]);

  const fetchSuggestedUsers = useCallback(async () => {
    if (!currentUser || !currentUserData) return;

    try {
      const allUsersSnapshot = await getDocs(collection(db, 'users'));
      const seenUserIds = new Set<string>();
      seenUserIds.add(currentUser.uid);
      seenUserIds.add(currentUserData.prnOrStudentId);
      connectedUserIds.forEach(id => seenUserIds.add(id));
      sentRequestUserIds.forEach(id => seenUserIds.add(id));

      const suggestions: SuggestedUser[] = [];
      const [studentsSnapshot, alumniSnapshot] = await Promise.all([
        getDocs(collection(db, 'currentStudents')),
        getDocs(collection(db, 'alumni')),
      ]);

      const studentMap = new Map<string, { department?: string }>();
      const alumniMap = new Map<string, { department?: string }>();

      studentsSnapshot.forEach((doc) => {
        studentMap.set(doc.id, { department: doc.data().department });
      });

      alumniSnapshot.forEach((doc) => {
        alumniMap.set(doc.id, { department: doc.data().department });
      });

      allUsersSnapshot.forEach((userDoc) => {
        if (userDoc.id === currentUser.uid) return;
        const userData = userDoc.data();
        if (userData.role !== 'student' || !userData.prnOrStudentId) return;
        if (seenUserIds.has(userDoc.id) || seenUserIds.has(userData.prnOrStudentId)) return;

        const isAlumni = alumniMap.has(userData.prnOrStudentId);
        const studentData = isAlumni ? alumniMap.get(userData.prnOrStudentId) : studentMap.get(userData.prnOrStudentId);

        suggestions.push({
          userId: userDoc.id,
          userPrn: userData.prnOrStudentId,
          userName: userData.fullName || 'User',
          userImage: userData.profileImage,
          department: userData.department || studentData?.department,
          isAlumni,
        });

        seenUserIds.add(userDoc.id);
        seenUserIds.add(userData.prnOrStudentId);
      });

      // Shuffle and take 5
      const shuffled = suggestions.sort(() => 0.5 - Math.random()).slice(0, 5);
      setSuggestedUsers(shuffled);
    } catch (error) {
      console.error('Error fetching suggested users:', error);
    }
  }, [currentUser, currentUserData, connectedUserIds, sentRequestUserIds]);

  useEffect(() => {
    if (currentUser) {
      fetchLatestUpdates();
      fetchNotifications();
      fetchConnections();
    }
  }, [currentUser, fetchNotifications, fetchConnections]);

  useEffect(() => {
    if (currentUser && currentUserData) {
      fetchSuggestedUsers();
    }
  }, [currentUser, currentUserData, fetchSuggestedUsers]);

  const fetchLatestUpdates = async () => {
    try {
      const updatesRef = collection(db, 'updates');
      let updatesQuery;
      
      try {
        updatesQuery = query(updatesRef, orderBy('createdAt', 'desc'));
      } catch (error) {
        updatesQuery = updatesRef;
      }

      const updatesSnapshot = await getDocs(updatesQuery);
      const updatesList: Update[] = [];

      updatesSnapshot.forEach((doc) => {
        const data = doc.data();
        updatesList.push({
          id: doc.id,
          title: data.title || 'Untitled Update',
          content: data.content || '',
          category: data.category || 'General',
          author: data.author || 'Admin',
          createdAt: data.createdAt || new Date(),
          priority: data.priority || 'medium',
        });
      });

      // Sort and take first 3
      updatesList.sort((a, b) => {
        const aTime = a.createdAt instanceof FirestoreTimestamp ? a.createdAt.toDate().getTime() : new Date(a.createdAt).getTime();
        const bTime = b.createdAt instanceof FirestoreTimestamp ? b.createdAt.toDate().getTime() : new Date(b.createdAt).getTime();
        return bTime - aTime;
      });

      setLatestUpdates(updatesList.slice(0, 3));
    } catch (error) {
      console.error('Error fetching latest updates:', error);
    }
  };

  const handleConnect = async (suggestedUser: SuggestedUser) => {
    if (!currentUser || !currentUserData) return;

    try {
      const requestId = `${currentUser.uid}_${suggestedUser.userPrn}`;
      const requestRef = doc(db, 'connectionRequests', requestId);
      
      const existingRequest = await getDoc(requestRef);
      if (existingRequest.exists() && existingRequest.data().status === 'pending') {
        return;
      }
      
      await setDoc(requestRef, {
        fromUserId: currentUser.uid,
        fromUserPrn: currentUserData.prnOrStudentId,
        fromUserName: currentUserData.fullName,
        fromUserImage: currentUserData.profileImage || null,
        toUserId: suggestedUser.userId || null,
        toUserPrn: suggestedUser.userPrn,
        toUserName: suggestedUser.userName,
        status: 'pending',
        createdAt: FirestoreTimestamp.now(),
      });

      // Create notification
      if (suggestedUser.userId) {
        const notificationsRef = collection(db, 'notifications');
        await addDoc(notificationsRef, {
          recipientId: suggestedUser.userId,
          type: 'connection_request',
          actorId: currentUser.uid,
          actorName: currentUserData.fullName || 'Someone',
          actorImage: currentUserData.profileImage || undefined,
          connectionRequestId: requestId,
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      setSentRequestUserIds(prev => new Set([...prev, suggestedUser.userId, suggestedUser.userPrn]));
      setSuggestedUsers(prev => prev.filter(s => s.userPrn !== suggestedUser.userPrn));
    } catch (error) {
      console.error('Error sending connection request:', error);
    }
  };

  const formatDate = (date: FirestoreTimestamp | Date | string) => {
    let dateObj: Date;
    if (date instanceof FirestoreTimestamp) {
      dateObj = date.toDate();
    } else if (date instanceof Date) {
      dateObj = date;
    } else {
      dateObj = new Date(date);
    }

    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - dateObj.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return `${Math.floor(diffInSeconds / 86400)}d ago`;
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'like':
        return <Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" />;
      case 'comment':
        return <MessageCircle className="w-3.5 h-3.5 text-orange-500" />;
      case 'connection_request':
        return <UserPlus className="w-3.5 h-3.5 text-blue-500" />;
      case 'connection_accepted':
        return <UserCheck className="w-3.5 h-3.5 text-green-500" />;
      default:
        return <Bell className="w-3.5 h-3.5 text-gray-500" />;
    }
  };

  const getNotificationMessage = (notification: Notification) => {
    const actorName = notification.actorName || 'Someone';
    switch (notification.type) {
      case 'like':
        return `${actorName} liked your post`;
      case 'comment':
        return `${actorName} commented on your post`;
      case 'connection_request':
        return `${actorName} sent you a connection request`;
      case 'connection_accepted':
        return `${actorName} accepted your connection request`;
      default:
        return 'New notification';
    }
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  if (loading) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="space-y-3 p-2">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="animate-pulse space-y-2">
              <div className="h-3 bg-gray-200 rounded w-1/2"></div>
              <div className="h-16 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="space-y-3 p-2">
      {/* Latest Updates Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 bg-orange-600">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Bell className="w-4 h-4" />
            Latest Updates
          </h3>
        </div>
        <div className="p-3 space-y-2">
          {latestUpdates.length > 0 ? (
            <>
              {latestUpdates.map((update) => (
                <div
                  key={update.id}
                  onClick={() => navigate('/latest-updates')}
                  className="p-2 rounded-lg hover:bg-orange-50 transition-all cursor-pointer group border border-transparent hover:border-orange-100"
                >
                  <div className="flex items-start gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${
                      update.priority === 'high' ? 'bg-red-500' :
                      update.priority === 'medium' ? 'bg-yellow-500' :
                      'bg-blue-500'
                    }`}></div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-semibold text-gray-900 group-hover:text-orange-600 transition-colors line-clamp-1 mb-0.5">
                        {update.title}
                      </h4>
                      <p className="text-xs text-gray-600 line-clamp-2 mb-1">
                        {update.content}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-gray-500">
                        <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs">
                          {update.category}
                        </span>
                        <span className="text-xs">{formatDate(update.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <button
                onClick={() => navigate('/latest-updates')}
                className="w-full text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors text-center pt-1.5 border-t border-gray-200"
              >
                View All Updates →
              </button>
            </>
          ) : (
            <p className="text-xs text-gray-500 text-center py-2">No updates available</p>
          )}
        </div>
      </div>

      {/* Notifications Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200 bg-orange-50">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Bell className="w-4 h-4 text-orange-600" />
            Notifications
          </h3>
        </div>
        <div className="p-3 space-y-1.5">
          {notifications.length > 0 ? (
            <>
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  onClick={() => navigate('/notifications')}
                  className={`p-2 rounded-lg hover:bg-gray-50 transition-all cursor-pointer group border ${
                    !notification.read ? 'border-orange-200 bg-orange-50/30' : 'border-transparent'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className="flex-shrink-0 mt-0.5">
                      {getNotificationIcon(notification.type)}
                    </div>
              <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-900 line-clamp-2 mb-0.5">
                        {getNotificationMessage(notification)}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatDate(notification.createdAt)}
                      </p>
                    </div>
                    {!notification.read && (
                      <div className="w-1.5 h-1.5 bg-orange-600 rounded-full flex-shrink-0 mt-1"></div>
                    )}
              </div>
            </div>
          ))}
              <button
                onClick={() => navigate('/notifications')}
                className="w-full text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors text-center pt-1.5 border-t border-gray-200"
              >
                View All Notifications →
          </button>
            </>
          ) : (
            <p className="text-xs text-gray-500 text-center py-2">No notifications</p>
          )}
        </div>
      </div>

      {/* Suggested Network Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200 bg-orange-50">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-orange-600" />
            Suggested Network
          </h3>
        </div>
        <div className="p-3 space-y-2">
          {suggestedUsers.length > 0 ? (
            <>
              {suggestedUsers.map((user) => {
                const isConnected = connectedUserIds.has(user.userPrn) || connectedUserIds.has(user.userId);
                const hasSentRequest = sentRequestUserIds.has(user.userPrn) || sentRequestUserIds.has(user.userId);

                return (
                  <div
                    key={user.userPrn}
                    className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-50 transition-all border border-transparent hover:border-gray-200"
                  >
                    <div
                      onClick={() => navigate(`/user/${user.userPrn}`)}
                      className="w-8 h-8 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100 cursor-pointer"
                    >
                      {user.userImage ? (
                        <img src={user.userImage} alt={user.userName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-white font-bold text-xs">
                          {getInitials(user.userName)}
                        </span>
                      )}
                    </div>
                    <div 
                      onClick={() => navigate(`/user/${user.userPrn}`)}
                      className="flex-1 min-w-0 cursor-pointer"
                    >
                      <h4 className="text-xs font-semibold text-gray-900 truncate hover:text-orange-600 transition-colors">
                        {user.userName}
                      </h4>
                      {user.department && (
                        <p className="text-xs text-gray-500 truncate">{user.department}</p>
                      )}
                    </div>
                    {isConnected ? (
                      <div className="flex-shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                      </div>
                    ) : hasSentRequest ? (
                      <div className="flex-shrink-0">
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
              </div>
                    ) : (
                      <button
                        onClick={() => handleConnect(user)}
                        className="flex-shrink-0 p-1 bg-orange-600 text-white rounded-md hover:bg-orange-700 transition-colors"
                        title="Connect"
                      >
                        <UserPlus className="w-3 h-3" />
                      </button>
                    )}
            </div>
                );
              })}
              <button
                onClick={() => navigate('/network')}
                className="w-full text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors text-center pt-1.5 border-t border-gray-200"
              >
                View All Suggestions →
              </button>
            </>
          ) : (
            <p className="text-xs text-gray-500 text-center py-2">No suggestions available</p>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};

export default RightSidebar;
