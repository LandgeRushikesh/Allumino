import { Bell, Check, Heart, MessageCircle, UserCheck, UserPlus } from 'lucide-react';
import { Timestamp, collection, doc, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { useEffect, useRef, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface Notification {
  id: string;
  recipientId: string;
  type: 'like' | 'comment' | 'connection_request' | 'connection_accepted' | 'post_shared' | 'job_application';
  actorId: string;
  actorName: string;
  actorImage?: string;
  postId?: string;
  postType?: string;
  commentId?: string;
  connectionRequestId?: string;
  jobId?: string;
  read: boolean;
  createdAt: Timestamp | Date | string;
}

const NotificationsPage = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const notificationsUnsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        navigate('/login');
      }
    });

    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (!currentUser) return;

    // Cleanup previous listener
    if (notificationsUnsubscribeRef.current) {
      notificationsUnsubscribeRef.current();
      notificationsUnsubscribeRef.current = null;
    }

    const fetchNotifications = async () => {
      try {
        const notificationsRef = collection(db, 'notifications');
        
        // Try to fetch with orderBy first, fallback to without if index is missing
        const notificationsQuery = query(
          notificationsRef,
          where('recipientId', '==', currentUser.uid),
          orderBy('createdAt', 'desc')
        );

        const unsubscribe = onSnapshot(
          notificationsQuery,
          (snapshot) => {
            const notificationsData: Notification[] = [];
            snapshot.forEach((doc) => {
              const data = doc.data();
              notificationsData.push({
                id: doc.id,
                recipientId: data.recipientId || '',
                type: data.type || 'like',
                actorId: data.actorId || '',
                actorName: data.actorName || 'Someone',
                actorImage: data.actorImage,
                postId: data.postId,
                postType: data.postType,
                commentId: data.commentId,
                connectionRequestId: data.connectionRequestId,
                jobId: data.jobId,
                read: data.read || false,
                createdAt: data.createdAt || new Date(),
              });
            });

            // Sort by createdAt descending (newest first)
            notificationsData.sort((a, b) => {
              const dateA = a.createdAt instanceof Timestamp 
                ? a.createdAt.toDate().getTime()
                : a.createdAt instanceof Date
                ? a.createdAt.getTime()
                : new Date(a.createdAt as string).getTime();
              
              const dateB = b.createdAt instanceof Timestamp
                ? b.createdAt.toDate().getTime()
                : b.createdAt instanceof Date
                ? b.createdAt.getTime()
                : new Date(b.createdAt as string).getTime();
              
              return dateB - dateA;
            });

            console.log('Notifications updated:', notificationsData.length, 'notifications');
            setNotifications(notificationsData);
            setLoading(false);
          },
          (error) => {
            console.error('Error in notifications snapshot:', error);
            // Fallback: try without orderBy
            try {
              const fallbackQuery = query(
                notificationsRef,
                where('recipientId', '==', currentUser.uid)
              );
              const fallbackUnsubscribe = onSnapshot(
                fallbackQuery,
                (snapshot) => {
                  const notificationsData: Notification[] = [];
                  snapshot.forEach((doc) => {
                    const data = doc.data();
                    notificationsData.push({
                      id: doc.id,
                      recipientId: data.recipientId || '',
                      type: data.type || 'like',
                      actorId: data.actorId || '',
                      actorName: data.actorName || 'Someone',
                      actorImage: data.actorImage,
                      postId: data.postId,
                      postType: data.postType,
                      commentId: data.commentId,
                      connectionRequestId: data.connectionRequestId,
                      jobId: data.jobId,
                      read: data.read || false,
                      createdAt: data.createdAt || new Date(),
                    });
                  });

                  // Sort by createdAt descending
                  notificationsData.sort((a, b) => {
                    const dateA = a.createdAt instanceof Timestamp 
                      ? a.createdAt.toDate().getTime()
                      : a.createdAt instanceof Date
                      ? a.createdAt.getTime()
                      : new Date(a.createdAt as string).getTime();
                    
                    const dateB = b.createdAt instanceof Timestamp
                      ? b.createdAt.toDate().getTime()
                      : b.createdAt instanceof Date
                      ? b.createdAt.getTime()
                      : new Date(b.createdAt as string).getTime();
                    
                    return dateB - dateA;
                  });

                  console.log('Notifications updated (fallback):', notificationsData.length, 'notifications');
                  setNotifications(notificationsData);
                  setLoading(false);
                }
              );
              notificationsUnsubscribeRef.current = fallbackUnsubscribe;
            } catch (fallbackError) {
              console.error('Error in fallback query:', fallbackError);
              setLoading(false);
            }
          }
        );

        notificationsUnsubscribeRef.current = unsubscribe;
      } catch (error) {
        console.error('Error fetching notifications:', error);
        setLoading(false);
      }
    };

    fetchNotifications();

    return () => {
      if (notificationsUnsubscribeRef.current) {
        notificationsUnsubscribeRef.current();
        notificationsUnsubscribeRef.current = null;
      }
    };
  }, [currentUser]);

  const markAsRead = async (notificationId: string) => {
    if (!currentUser) return;

    try {
      const notificationRef = doc(db, 'notifications', notificationId);
      await updateDoc(notificationRef, { read: true });
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    if (!currentUser) return;

    try {
      const unreadNotifications = notifications.filter(n => !n.read);
      const updatePromises = unreadNotifications.map(notification => {
        const notificationRef = doc(db, 'notifications', notification.id);
        return updateDoc(notificationRef, { read: true });
      });
      await Promise.all(updatePromises);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    // Mark as read
    if (!notification.read) {
      await markAsRead(notification.id);
    }

    // Navigate based on notification type
    if (notification.type === 'like' || notification.type === 'comment') {
      // Navigate to the post (you might need to create a post detail page)
      navigate('/');
    } else if (notification.type === 'connection_request' || notification.type === 'connection_accepted') {
      navigate('/network');
    } else if (notification.type === 'job_application') {
      navigate('/jobs');
    } else if (notification.type === 'post_shared') {
      navigate('/messaging');
    }
  };

  const formatTimeAgo = (date: Timestamp | Date | string) => {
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
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'like':
        return <Heart className="w-5 h-5 text-red-500 fill-red-500" />;
      case 'comment':
        return <MessageCircle className="w-5 h-5 text-indigo-500" />;
      case 'connection_request':
        return <UserPlus className="w-5 h-5 text-blue-500" />;
      case 'connection_accepted':
        return <UserCheck className="w-5 h-5 text-green-500" />;
      case 'post_shared':
        return <MessageCircle className="w-5 h-5 text-purple-500" />;
      case 'job_application':
        return <Bell className="w-5 h-5 text-orange-500" />;
      default:
        return <Bell className="w-5 h-5 text-gray-500" />;
    }
  };

  const getNotificationMessage = (notification: Notification) => {
    const actorName = notification.actorName || 'Someone';
    const postTypeText = notification.postType === 'photo' ? 'photo' 
      : notification.postType === 'video' ? 'video'
      : notification.postType === 'event' ? 'event'
      : 'post';

    switch (notification.type) {
      case 'like':
        return `${actorName} liked your ${postTypeText}`;
      case 'comment':
        return `${actorName} commented on your ${postTypeText}`;
      case 'connection_request':
        return `${actorName} sent you a connection request`;
      case 'connection_accepted':
        return `${actorName} accepted your connection request`;
      case 'post_shared':
        return `${actorName} shared a post with you`;
      case 'job_application':
        return `${actorName} applied for your job posting`;
      default:
        return 'New notification';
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

  const unreadCount = notifications.filter(n => !n.read).length;

  if (loading) {
    return (
      <RedditLayout>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading notifications...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Header */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
                <p className="text-sm text-gray-600 mt-1">
                  {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : 'All caught up!'}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="px-4 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Mark all as read
                </button>
              )}
            </div>
          </div>

          {/* Notifications List */}
          {notifications.length > 0 ? (
            <div className="space-y-2">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={`bg-white rounded-lg shadow-sm border border-gray-200 p-4 hover:shadow-md transition-all cursor-pointer ${
                    !notification.read ? 'bg-indigo-50/30 border-indigo-200' : ''
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {/* Actor Avatar */}
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-400 via-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {notification.actorImage ? (
                        <img 
                          src={notification.actorImage} 
                          alt={notification.actorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-white font-semibold text-sm">
                          {getInitials(notification.actorName)}
                        </span>
                      )}
                    </div>

                    {/* Notification Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            {getNotificationIcon(notification.type)}
                            <p className="text-sm font-semibold text-gray-900">
                              {getNotificationMessage(notification)}
                            </p>
                          </div>
                          <p className="text-xs text-gray-500">
                            {formatTimeAgo(notification.createdAt)}
                          </p>
                        </div>
                        {!notification.read && (
                          <div className="w-2 h-2 bg-indigo-600 rounded-full flex-shrink-0 mt-1"></div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12">
              <div className="text-center">
                <Bell className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h2 className="text-xl font-semibold text-gray-900 mb-2">No notifications yet</h2>
                <p className="text-gray-600">You're all caught up! New notifications will appear here.</p>
              </div>
            </div>
          )}
        </div>
      </RedditLayout>
  );
};

export default NotificationsPage;
