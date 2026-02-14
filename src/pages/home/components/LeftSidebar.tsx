import { auth, db } from '@/config/firebase';
import { Timestamp, addDoc, collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { Bell, CheckCircle2, Clock, DollarSign, Heart, MessageCircle, PanelLeftClose, PanelLeftOpen, UserCheck, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface Update {
  id: string;
  title: string;
  content: string;
  category: string;
  author: string;
  createdAt: Timestamp | Date;
  priority?: 'high' | 'medium' | 'low';
}

interface Notification {
  id: string;
  type: 'like' | 'comment' | 'connection_request' | 'connection_accepted' | 'post_shared' | 'job_application';
  actorName: string;
  actorImage?: string;
  read: boolean;
  createdAt: Timestamp | Date | string;
}

interface SuggestedUser {
  userId: string;
  userPrn: string;
  userName: string;
  userImage?: string;
  department?: string;
  isAlumni?: boolean;
}

const LeftSidebar = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<{ prnOrStudentId: string; fullName: string; profileImage?: string } | null>(null);
  const [latestUpdates, setLatestUpdates] = useState<Update[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<SuggestedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectedUserIds, setConnectedUserIds] = useState<Set<string>>(new Set());
  const [sentRequestUserIds, setSentRequestUserIds] = useState<Set<string>>(new Set());
  const [isAlumni, setIsAlumni] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const checkAlumniStatus = useCallback(async (prn: string) => {
    try {
      const alumniRef = doc(db, 'alumni', prn);
      const alumniDoc = await getDoc(alumniRef);
      setIsAlumni(alumniDoc.exists());
    } catch (error) {
      console.error('Error checking alumni status:', error);
      setIsAlumni(false);
    }
  }, []);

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
            // Check if user is alumni
            if (data.prnOrStudentId) {
              await checkAlumniStatus(data.prnOrStudentId);
            }
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [checkAlumniStatus]);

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
            const aTime = a.createdAt instanceof Timestamp 
              ? a.createdAt.toDate().getTime()
              : a.createdAt instanceof Date
              ? a.createdAt.getTime()
              : new Date(a.createdAt as string).getTime();
            
            const bTime = b.createdAt instanceof Timestamp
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
              const aTime = a.createdAt instanceof Timestamp 
                ? a.createdAt.toDate().getTime()
                : a.createdAt instanceof Date
                ? a.createdAt.getTime()
                : new Date(a.createdAt as string).getTime();
              
              const bTime = b.createdAt instanceof Timestamp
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
        const aTime = a.createdAt instanceof Timestamp ? a.createdAt.toDate().getTime() : new Date(a.createdAt).getTime();
        const bTime = b.createdAt instanceof Timestamp ? b.createdAt.toDate().getTime() : new Date(b.createdAt).getTime();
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
        createdAt: Timestamp.now(),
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

  const formatDate = (date: Timestamp | Date | string) => {
    let dateObj: Date;
    if (date instanceof Timestamp) {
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
        return <Heart className="w-4 h-4 text-red-500 fill-red-500" />;
      case 'comment':
        return <MessageCircle className="w-4 h-4 text-indigo-500" />;
      case 'connection_request':
        return <UserPlus className="w-4 h-4 text-blue-500" />;
      case 'connection_accepted':
        return <UserCheck className="w-4 h-4 text-green-500" />;
      default:
        return <Bell className="w-4 h-4 text-gray-500" />;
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
      <div className="space-y-5">
        <div className="bg-white rounded-2xl shadow-md border border-gray-200 p-4">
          <div className="animate-pulse space-y-3">
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            <div className="h-20 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`transition-all duration-300 ${isCollapsed ? 'w-20 overflow-hidden' : 'w-full'}`}>
      <div className={`space-y-5 ${isCollapsed ? 'overflow-hidden' : ''}`}>
        {/* Collapse/Expand Button - Always Visible */}
        <div className={`flex ${isCollapsed ? 'justify-center' : 'justify-end'} mb-2 ${isCollapsed ? 'px-0' : 'px-2'}`}>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={`flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors z-10 ${
              isCollapsed ? 'w-12 h-12 bg-white shadow-md border border-gray-200' : 'w-8 h-8'
            }`}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-6 h-6 transition-transform text-orange-600" />
            ) : (
              <PanelLeftClose className="w-5 h-5 transition-transform" />
            )}
          </button>
        </div>

      {/* Latest Updates Section */}
      {!isCollapsed && (
      <div className="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 bg-orange-600">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5" />
            Latest Updates
          </h3>
        </div>
        <div className="p-4 space-y-3">
          {latestUpdates.length > 0 ? (
            <>
              {latestUpdates.map((update) => (
                <div
                  key={update.id}
                  onClick={() => navigate('/latest-updates')}
                    className="p-3 rounded-xl hover:bg-orange-50 transition-all cursor-pointer group border border-transparent hover:border-orange-100"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
                      update.priority === 'high' ? 'bg-red-500' :
                      update.priority === 'medium' ? 'bg-yellow-500' :
                      'bg-blue-500'
                    }`}></div>
          <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-gray-900 group-hover:text-orange-600 transition-colors line-clamp-1 mb-1">
                        {update.title}
                      </h4>
                      <p className="text-xs text-gray-600 line-clamp-2 mb-1">
                        {update.content}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                          <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full">
                          {update.category}
                        </span>
                        <span>{formatDate(update.createdAt)}</span>
          </div>
              </div>
              </div>
            </div>
              ))}
              <button
                onClick={() => navigate('/latest-updates')}
                  className="w-full text-sm font-semibold text-orange-600 hover:text-orange-700 transition-colors text-center pt-2 border-t border-gray-200"
              >
                View All Updates →
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-500 text-center py-4">No updates available</p>
          )}
              </div>
            </div>
      )}

      {/* Notifications Section */}
      {!isCollapsed && (
      <div className="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 bg-orange-50">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Bell className="w-5 h-5 text-orange-600" />
            Notifications
          </h3>
        </div>
        <div className="p-4 space-y-2">
          {notifications.length > 0 ? (
            <>
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  onClick={() => navigate('/notifications')}
                  className={`p-3 rounded-xl hover:bg-gray-50 transition-all cursor-pointer group border ${
                      !notification.read ? 'border-orange-200 bg-orange-50/30' : 'border-transparent'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-0.5">
                      {getNotificationIcon(notification.type)}
              </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-gray-900 line-clamp-2 mb-1">
                        {getNotificationMessage(notification)}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatDate(notification.createdAt)}
                </p>
              </div>
                    {!notification.read && (
                        <div className="w-2 h-2 bg-orange-600 rounded-full flex-shrink-0 mt-1"></div>
                    )}
                  </div>
                </div>
              ))}
              <button
                onClick={() => navigate('/notifications')}
                  className="w-full text-sm font-semibold text-orange-600 hover:text-orange-700 transition-colors text-center pt-2 border-t border-gray-200"
              >
                View All Notifications →
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-500 text-center py-4">No notifications</p>
          )}
        </div>
      </div>
      )}

      {/* Campaigns Section - Only for Alumni */}
      {isAlumni && !isCollapsed && (
        <div className="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 bg-orange-50">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-orange-600" />
                Funding Campaigns
              </h3>
          </div>
            <div className="p-4">
              <button
                onClick={() => navigate('/campaigns')}
                className="w-full px-4 py-3 bg-orange-600 text-white rounded-xl hover:bg-orange-700 transition-colors text-sm font-semibold flex items-center justify-center gap-2 shadow-sm hover:shadow-md"
              >
                <DollarSign className="w-4 h-4" />
                View All Campaigns
              </button>
              <p className="text-xs text-gray-500 text-center mt-2">
                Support fundraising initiatives
              </p>
            </div>
        </div>
      )}

      {/* Suggested Network Section */}
      {!isCollapsed && (
      <div className="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 bg-orange-50">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-orange-600" />
            Suggested Network
          </h3>
        </div>
        <div className="p-4 space-y-3">
          {suggestedUsers.length > 0 ? (
            <>
              {suggestedUsers.map((user) => {
                const isConnected = connectedUserIds.has(user.userPrn) || connectedUserIds.has(user.userId);
                const hasSentRequest = sentRequestUserIds.has(user.userPrn) || sentRequestUserIds.has(user.userId);

                return (
                  <div
                    key={user.userPrn}
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50 transition-all border border-transparent hover:border-gray-200"
                  >
                    <div
                      onClick={() => navigate(`/user/${user.userPrn}`)}
                        className="w-10 h-10 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100 cursor-pointer"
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
                        <h4 className="text-sm font-semibold text-gray-900 truncate hover:text-orange-600 transition-colors">
                        {user.userName}
                      </h4>
                      {user.department && (
                        <p className="text-xs text-gray-500 truncate">{user.department}</p>
                      )}
                    </div>
                    {isConnected ? (
                      <div className="flex-shrink-0">
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      </div>
                    ) : hasSentRequest ? (
                      <div className="flex-shrink-0">
                        <Clock className="w-4 h-4 text-blue-600" />
            </div>
                    ) : (
                      <button
                        onClick={() => handleConnect(user)}
                          className="flex-shrink-0 p-1.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                        title="Connect"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
          </div>
                );
              })}
              <button
                onClick={() => navigate('/network')}
                  className="w-full text-sm font-semibold text-orange-600 hover:text-orange-700 transition-colors text-center pt-2 border-t border-gray-200"
              >
                View All Suggestions →
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-500 text-center py-4">No suggestions available</p>
          )}
        </div>
      </div>
      )}
      </div>
    </div>
  );
};

export default LeftSidebar;
