import { ChevronDown, LogOut, Search, User as UserIcon, X } from 'lucide-react';
import { auth, db } from '@/config/firebase';
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState('home');
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [userData, setUserData] = useState<{ profileImage?: string; fullName?: string } | null>(null);
  const [showMeMenu, setShowMeMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{
    prnOrStudentId: string;
    fullName: string;
    email: string;
    department?: string;
    status: 'current' | 'alumni';
    profileImage?: string;
  }>>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searching, setSearching] = useState(false);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const conversationsUnsubscribeRef = useRef<(() => void) | null>(null);
  const notificationsUnsubscribeRef = useRef<(() => void) | null>(null);

  const navItems = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'network', label: 'My Network', path: '/network' },
    { id: 'jobs', label: 'Jobs', path: '/jobs' },
    { id: 'mentor', label: 'Mentor', path: '/mentor' },
    { id: 'event', label: 'Event', path: '/event' },
    { id: 'latest-updates', label: 'Latest Updates', path: '/latest-updates' },
    { id: 'messaging', label: 'Messaging', path: '/messaging', badge: unreadMessageCount > 0 ? unreadMessageCount : undefined },
    { id: 'notifications', label: 'Notifications', path: '/notifications', badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined },
  ];

  useEffect(() => {
    // Set active tab based on current route
    const currentPath = location.pathname;
    if (currentPath === '/') {
      setActiveTab('home');
    } else if (currentPath === '/profile') {
      setActiveTab('me');
    } else {
      const items = [
        { id: 'home', path: '/' },
        { id: 'network', path: '/network' },
        { id: 'jobs', path: '/jobs' },
        { id: 'mentor', path: '/mentor' },
        { id: 'event', path: '/event' },
        { id: 'latest-updates', path: '/latest-updates' },
        { id: 'messaging', path: '/messaging' },
        { id: 'notifications', path: '/notifications' },
      ];
      const item = items.find(item => item.path === currentPath);
      if (item) {
        setActiveTab(item.id);
      }
    }
  }, [location.pathname]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);
          
          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            setUserData({
              profileImage: data.profileImage || currentUser.photoURL || undefined,
              fullName: data.fullName || currentUser.displayName || undefined,
            });
          } else {
            setUserData({
              profileImage: currentUser.photoURL || undefined,
              fullName: currentUser.displayName || undefined,
            });
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      } else {
        setUnreadMessageCount(0);
        setUnreadNotificationCount(0);
        if (conversationsUnsubscribeRef.current) {
          conversationsUnsubscribeRef.current();
          conversationsUnsubscribeRef.current = null;
        }
        if (notificationsUnsubscribeRef.current) {
          notificationsUnsubscribeRef.current();
          notificationsUnsubscribeRef.current = null;
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Fetch unread message count
  useEffect(() => {
    // Cleanup previous listener
    if (conversationsUnsubscribeRef.current) {
      conversationsUnsubscribeRef.current();
      conversationsUnsubscribeRef.current = null;
    }

    const fetchUnreadCount = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setUnreadMessageCount(0);
        return;
      }

      try {
        const conversationsRef = collection(db, 'conversations');
        
        interface ConversationData {
          id: string;
          participant1Id: string;
          participant2Id: string;
          unreadCount1: number;
          unreadCount2: number;
        }

        // Use a Map to track conversations across both listeners
        const allConversationsMap = new Map<string, ConversationData>();

        const calculateUnreadCount = () => {
          let totalUnread = 0;
          allConversationsMap.forEach((conv) => {
            const isParticipant1 = conv.participant1Id === currentUser.uid;
            const unreadCount = isParticipant1 ? (conv.unreadCount1 || 0) : (conv.unreadCount2 || 0);
            totalUnread += unreadCount;
          });
          return totalUnread;
        };

        const updateUnreadCount = () => {
          const totalUnread = calculateUnreadCount();
          setUnreadMessageCount(totalUnread);
        };

        // Set up real-time listeners
        const setupListeners = () => {
          // Try to fetch with orderBy first, fallback to without if index is missing
          const conversations1Query = query(
            conversationsRef,
            where('participant1Id', '==', currentUser.uid),
            orderBy('updatedAt', 'desc')
          );
          
          const conversations2Query = query(
            conversationsRef,
            where('participant2Id', '==', currentUser.uid),
            orderBy('updatedAt', 'desc')
          );

          const unsubscribe1 = onSnapshot(
            conversations1Query,
            (snapshot) => {
              snapshot.forEach((doc) => {
                const data = doc.data();
                const conv: ConversationData = {
                  id: doc.id,
                  participant1Id: data.participant1Id || '',
                  participant2Id: data.participant2Id || '',
                  unreadCount1: data.unreadCount1 || 0,
                  unreadCount2: data.unreadCount2 || 0,
                };
                allConversationsMap.set(doc.id, conv);
              });
              updateUnreadCount();
            },
            (error) => {
              console.error('Error in conversations1 snapshot:', error);
              // Fallback: try without orderBy
              try {
                const fallbackQuery1 = query(
                  conversationsRef,
                  where('participant1Id', '==', currentUser.uid)
                );
                const unsubscribe1Fallback = onSnapshot(
                  fallbackQuery1,
                  (snapshot) => {
                    snapshot.forEach((doc) => {
                      const data = doc.data();
                      const conv: ConversationData = {
                        id: doc.id,
                        participant1Id: data.participant1Id || '',
                        participant2Id: data.participant2Id || '',
                        unreadCount1: data.unreadCount1 || 0,
                        unreadCount2: data.unreadCount2 || 0,
                      };
                      allConversationsMap.set(doc.id, conv);
                    });
                    updateUnreadCount();
                  }
                );
                return () => unsubscribe1Fallback();
              } catch (fallbackError) {
                console.error('Error in fallback query:', fallbackError);
              }
            }
          );

          const unsubscribe2 = onSnapshot(
            conversations2Query,
            (snapshot) => {
              snapshot.forEach((doc) => {
                const data = doc.data();
                const conv: ConversationData = {
                  id: doc.id,
                  participant1Id: data.participant1Id || '',
                  participant2Id: data.participant2Id || '',
                  unreadCount1: data.unreadCount1 || 0,
                  unreadCount2: data.unreadCount2 || 0,
                };
                allConversationsMap.set(doc.id, conv);
              });
              updateUnreadCount();
            },
            (error) => {
              console.error('Error in conversations2 snapshot:', error);
              // Fallback: try without orderBy
              try {
                const fallbackQuery2 = query(
                  conversationsRef,
                  where('participant2Id', '==', currentUser.uid)
                );
                const unsubscribe2Fallback = onSnapshot(
                  fallbackQuery2,
                  (snapshot) => {
                    snapshot.forEach((doc) => {
                      const data = doc.data();
                      const conv: ConversationData = {
                        id: doc.id,
                        participant1Id: data.participant1Id || '',
                        participant2Id: data.participant2Id || '',
                        unreadCount1: data.unreadCount1 || 0,
                        unreadCount2: data.unreadCount2 || 0,
                      };
                      allConversationsMap.set(doc.id, conv);
                    });
                    updateUnreadCount();
                  }
                );
                return () => unsubscribe2Fallback();
              } catch (fallbackError) {
                console.error('Error in fallback query:', fallbackError);
              }
            }
          );

          return () => {
            unsubscribe1();
            unsubscribe2();
          };
        };

        conversationsUnsubscribeRef.current = setupListeners();
      } catch (error) {
        console.error('Error fetching unread count:', error);
      }
    };

    fetchUnreadCount();

    // Cleanup on unmount
    return () => {
      if (conversationsUnsubscribeRef.current) {
        conversationsUnsubscribeRef.current();
        conversationsUnsubscribeRef.current = null;
      }
    };
  }, []);

  // Fetch unread notification count
  useEffect(() => {
    // Cleanup previous listener
    if (notificationsUnsubscribeRef.current) {
      notificationsUnsubscribeRef.current();
      notificationsUnsubscribeRef.current = null;
    }

    const fetchUnreadNotificationCount = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setUnreadNotificationCount(0);
        return;
      }

      try {
        const notificationsRef = collection(db, 'notifications');
        
        // Try to fetch with orderBy first, fallback to without if index is missing
        const notificationsQuery = query(
          notificationsRef,
          where('recipientId', '==', currentUser.uid),
          where('read', '==', false),
          orderBy('createdAt', 'desc')
        );

        const unsubscribe = onSnapshot(
          notificationsQuery,
          (snapshot) => {
            setUnreadNotificationCount(snapshot.size);
          },
          (error) => {
            console.error('Error in notifications count snapshot:', error);
            // Fallback: try without orderBy
            try {
              const fallbackQuery = query(
                notificationsRef,
                where('recipientId', '==', currentUser.uid),
                where('read', '==', false)
              );
              const fallbackUnsubscribe = onSnapshot(
                fallbackQuery,
                (snapshot) => {
                  setUnreadNotificationCount(snapshot.size);
                }
              );
              notificationsUnsubscribeRef.current = fallbackUnsubscribe;
            } catch (fallbackError) {
              console.error('Error in fallback notifications query:', fallbackError);
            }
          }
        );

        notificationsUnsubscribeRef.current = unsubscribe;
      } catch (error) {
        console.error('Error fetching unread notification count:', error);
      }
    };

    fetchUnreadNotificationCount();

    // Cleanup on unmount
    return () => {
      if (notificationsUnsubscribeRef.current) {
        notificationsUnsubscribeRef.current();
        notificationsUnsubscribeRef.current = null;
      }
    };
  }, []);

  // Handle click outside search results
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSearchResults(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Search functionality
  useEffect(() => {
    const searchStudents = async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        setShowSearchResults(false);
        return;
      }

      setSearching(true);
      try {
        const queryLower = searchQuery.toLowerCase().trim();
        const results: Array<{
          prnOrStudentId: string;
          fullName: string;
          email: string;
          department?: string;
          status: 'current' | 'alumni';
          profileImage?: string;
        }> = [];

        // Search in current students
        const currentStudentsRef = collection(db, 'currentStudents');
        const currentStudentsSnapshot = await getDocs(currentStudentsRef);
        
        currentStudentsSnapshot.forEach((doc) => {
          const data = doc.data();
          const fullName = (data.fullName || '').toLowerCase();
          const prn = (data.prnOrStudentId || '').toLowerCase();
          const email = (data.email || '').toLowerCase();
          
          if (fullName.includes(queryLower) || prn.includes(queryLower) || email.includes(queryLower)) {
            // Get user profile image if available
            results.push({
              prnOrStudentId: data.prnOrStudentId,
              fullName: data.fullName,
              email: data.email || '',
              department: data.department,
              status: 'current',
            });
          }
        });

        // Search in alumni
        const alumniRef = collection(db, 'alumni');
        const alumniSnapshot = await getDocs(alumniRef);
        
        alumniSnapshot.forEach((doc) => {
          const data = doc.data();
          const fullName = (data.fullName || '').toLowerCase();
          const prn = (data.prnOrStudentId || '').toLowerCase();
          const email = (data.email || '').toLowerCase();
          
          if (fullName.includes(queryLower) || prn.includes(queryLower) || email.includes(queryLower)) {
            results.push({
              prnOrStudentId: data.prnOrStudentId,
              fullName: data.fullName,
              email: data.email || '',
              department: data.department,
              status: 'alumni',
            });
          }
        });

        // Try to get profile images from users collection
        for (let i = 0; i < results.length; i++) {
          try {
            const usersRef = collection(db, 'users');
            const usersQuery = query(
              usersRef,
              where('prnOrStudentId', '==', results[i].prnOrStudentId),
              limit(1)
            );
            const usersSnapshot = await getDocs(usersQuery);
            if (!usersSnapshot.empty) {
              const userData = usersSnapshot.docs[0].data();
              results[i].profileImage = userData.profileImage;
            }
          } catch (err) {
            // Ignore errors for profile image lookup
          }
        }

        // Sort by relevance (exact matches first, then by name)
        results.sort((a, b) => {
          const aNameLower = a.fullName.toLowerCase();
          const bNameLower = b.fullName.toLowerCase();
          const queryLower = searchQuery.toLowerCase();
          
          const aExact = aNameLower === queryLower || a.prnOrStudentId.toLowerCase() === queryLower;
          const bExact = bNameLower === queryLower || b.prnOrStudentId.toLowerCase() === queryLower;
          
          if (aExact && !bExact) return -1;
          if (!aExact && bExact) return 1;
          
          return a.fullName.localeCompare(b.fullName);
        });

        setSearchResults(results.slice(0, 10)); // Limit to 10 results
        setShowSearchResults(results.length > 0);
      } catch (error) {
        console.error('Error searching:', error);
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    };

    const debounceTimer = setTimeout(() => {
      searchStudents();
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [searchQuery]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const handleSearchResultClick = (prnOrStudentId: string) => {
    navigate(`/user/${prnOrStudentId}`);
    setSearchQuery('');
    setShowSearchResults(false);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setShowSearchResults(false);
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handleNavClick = (path: string) => {
    navigate(path);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  // SVG Icons with outline and filled versions
  const HomeIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      {filled ? (
        <path d="M11.47 3.84a.75.75 0 011.06 0l8.69 8.69a.75.75 0 101.06-1.06l-8.689-8.69a2.25 2.25 0 00-3.182 0l-8.69 8.69a.75.75 0 001.061 1.06l8.69-8.69z" />
      ) : null}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M12 5.432l8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 01-.75-.75v-4.5a.75.75 0 00-.75-.75h-3a.75.75 0 00-.75.75V21a.75.75 0 01-.75.75H5.625a1.875 1.875 0 01-1.875-1.875v-6.198a2.29 2.29 0 00.091-.086L12 5.43z'
            : 'm3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'
        }
      />
      {!filled && <path strokeLinecap="round" strokeLinejoin="round" d="M9 22V12h6v10" />}
    </svg>
  );

  const NetworkIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M4.5 6.375a4.125 4.125 0 118.25 0 4.125 4.125 0 01-8.25 0zM14.25 8.625a3.375 3.375 0 116.75 0 3.375 3.375 0 01-6.75 0zM1.5 19.125a7.125 7.125 0 0114.25 0v.003l-.001.119a.75.75 0 01-.363.63 13.067 13.067 0 01-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 01-.364-.63l-.001-.122zM17.25 19.128l-.001.144a2.25 2.25 0 01-.233.96 10.088 10.088 0 005.06-1.01.75.75 0 00.42-.643 4.875 4.875 0 00-6.957-4.611 8.586 8.586 0 011.71 5.157v.003z'
            : 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z'
        }
      />
    </svg>
  );

  const JobsIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 01-2.25 2.25M16.5 7.5V18a2.25 2.25 0 002.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 002.25 2.25h13.5M6 7.5h3v3H6v-3z'
            : 'M20 7h-4V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM10 5h4v2h-4V5zm0 0'
        }
      />
    </svg>
  );

  const MessagingIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M4.913 2.658c2.075-.27 4.19-.408 6.337-.408 2.147 0 4.262.139 6.337.408 1.922.25 3.291 1.861 3.405 3.727a4.403 4.403 0 00-1.032-.211 50.89 50.89 0 00-8.42 0c-2.358.196-4.04 2.19-4.04 4.434v4.286a4.47 4.47 0 002.433 3.984L7.28 21.53A.75.75 0 016 21v-4.03a48.527 48.527 0 01-1.087-.128C2.905 16.58 1.5 14.833 1.5 12.862V6.638c0-1.97 1.405-3.718 3.413-3.979z'
            : 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z'
        }
      />
      {filled && (
        <path d="M7.5 3.375c0-1.036.84-1.875 1.875-1.875h.375a3.75 3.75 0 013.75 3.75v1.875C13.5 8.161 14.34 9 15.375 9h1.875A3.75 3.75 0 0121 12.75v3.375C21 17.16 20.16 18 19.125 18h-9.75A1.875 1.875 0 017.5 16.125V3.375z" />
      )}
    </svg>
  );

  const NotificationsIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M5.85 3.5a.75.75 0 00-1.117-1 9.719 9.719 0 00-2.348 4.876.75.75 0 001.479.248A8.219 8.219 0 015.85 3.5zM19.267 2.5a.75.75 0 10-1.118 1 8.22 8.22 0 011.987 4.124.75.75 0 001.48-.248A9.72 9.72 0 0019.266 2.5z M12 2.25A6.75 6.75 0 005.25 9v.75a8.217 8.217 0 01-2.119 5.52.75.75 0 00.298 1.206c1.544.57 3.16.99 4.831 1.243a3.75 3.75 0 107.48 0 24.583 24.583 0 004.83-1.244.75.75 0 00.298-1.205 8.217 8.217 0 01-2.118-5.52V9A6.75 6.75 0 0012 2.25zM9.75 18c0-.034 0-.067.002-.1a25.05 25.05 0 004.496 0l.002.1a2.25 2.25 0 11-4.5 0z'
            : 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9'
        }
      />
    </svg>
  );

  const MentorIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443a55.381 55.381 0 015.25 2.882V15m-9 0v-1.5c0-1.66 1.343-3 3-3s3 1.34 3 3V15m-9 0h9'
            : 'M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443a55.381 55.381 0 015.25 2.882V15m-9 0v-1.5c0-1.66 1.343-3 3-3s3 1.34 3 3V15m-9 0h9'
        }
      />
    </svg>
  );

  const EventIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5m-9-6h.008v.008H12v-.008zM12 15h.008v.008H12V15zm0 2.25h.008v.008H12v-.008zM9.75 15h.008v.008H9.75V15zm0 2.25h.008v.008H9.75v-.008zM7.5 15h.008v.008H7.5V15zm0 2.25h.008v.008H7.5v-.008zm6.75-4.5h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V15zm0 2.25h.008v.008h-.008v-.008zm2.25-4.5h.008v.008H16.5v-.008zm0 2.25h.008v.008H16.5V15z'
            : 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5m-9-6h.008v.008H12v-.008zM12 15h.008v.008H12V15zm0 2.25h.008v.008H12v-.008zM9.75 15h.008v.008H9.75V15zm0 2.25h.008v.008H9.75v-.008zM7.5 15h.008v.008H7.5V15zm0 2.25h.008v.008H7.5v-.008zm6.75-4.5h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V15zm0 2.25h.008v.008h-.008v-.008zm2.25-4.5h.008v.008H16.5v-.008zm0 2.25h.008v.008H16.5V15z'
        }
      />
    </svg>
  );

  const LatestUpdatesIcon = ({ filled }: { filled: boolean }) => (
    <svg
      className="w-6 h-6"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={
          filled
            ? 'M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 01-2.25 2.25M16.5 7.5V18a2.25 2.25 0 002.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 002.25 2.25h13.5M6 7.5h3v3H6v-3z'
            : 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
        }
      />
    </svg>
  );

  const iconMap: { [key: string]: ({ filled }: { filled: boolean }) => JSX.Element } = {
    home: HomeIcon,
    network: NetworkIcon,
    jobs: JobsIcon,
    mentor: MentorIcon,
    event: EventIcon,
    'latest-updates': LatestUpdatesIcon,
    messaging: MessagingIcon,
    notifications: NotificationsIcon,
  };

  return (
    <nav className="bg-white border-b border-gray-200 fixed top-0 left-0 right-0 z-50 shadow-sm">
      <div className="max-w-[1128px] mx-auto px-6">
        <div className="flex items-center justify-between h-[52px]">
          {/* Left Section - Logo and Search */}
          <div className="flex items-center gap-2">
            {/* Logo */}
            <div className="flex-shrink-0 mr-1">
              <button
                onClick={() => navigate('/')}
                className="w-[34px] h-[34px] bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-700 rounded-[6px] flex items-center justify-center shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer hover:scale-105 hover:from-indigo-700 hover:via-indigo-800 hover:to-purple-800"
              >
                <span className="text-white font-bold text-lg">T</span>
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative" ref={searchRef}>
              <div className={`flex items-center bg-gradient-to-r from-indigo-50 to-purple-50 rounded-[6px] px-3 py-1.5 w-[280px] hover:from-indigo-100 hover:to-purple-100 transition-all duration-200 border ${
                showSearchResults ? 'border-indigo-300 shadow-md' : 'border-indigo-100/50'
              }`}>
                <Search className="w-4 h-4 text-indigo-600 mr-2 flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Search students..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  onFocus={() => searchQuery && setShowSearchResults(true)}
                  className="bg-transparent outline-none text-[14px] text-gray-900 placeholder-indigo-400 w-full font-normal"
                />
                {searchQuery && (
                  <button
                    onClick={clearSearch}
                    className="ml-2 p-0.5 hover:bg-indigo-200 rounded-full transition-colors"
                  >
                    <X className="w-3 h-3 text-indigo-600" />
                  </button>
                )}
                {searching && (
                  <div className="ml-2 w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                )}
              </div>

              {/* Search Results Dropdown */}
              {showSearchResults && searchResults.length > 0 && (
                <div className="absolute top-full left-0 mt-2 w-[400px] bg-white rounded-lg shadow-xl border border-gray-200 max-h-[500px] overflow-y-auto z-50">
                  <div className="p-2">
                    <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      Search Results
                    </div>
                    {searchResults.map((result) => (
                      <button
                        key={`${result.status}-${result.prnOrStudentId}`}
                        onClick={() => handleSearchResultClick(result.prnOrStudentId)}
                        className="w-full flex items-center gap-3 px-3 py-2 hover:bg-indigo-50 rounded-lg transition-colors text-left group"
                      >
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-400 via-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {result.profileImage ? (
                            <img 
                              src={result.profileImage} 
                              alt={result.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-white font-semibold text-sm">
                              {getInitials(result.fullName)}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-gray-900 truncate group-hover:text-indigo-600">
                              {result.fullName}
                            </p>
                            {result.status === 'current' && (
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium flex-shrink-0">
                                Current
                              </span>
                            )}
                            {result.status === 'alumni' && (
                              <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-xs font-medium flex-shrink-0">
                                Alumni
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 truncate">{result.email}</p>
                          {result.department && (
                            <p className="text-xs text-gray-400 truncate">{result.department}</p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showSearchResults && searchQuery && !searching && searchResults.length === 0 && (
                <div className="absolute top-full left-0 mt-2 w-[400px] bg-white rounded-lg shadow-xl border border-gray-200 p-4 z-50">
                  <p className="text-sm text-gray-500 text-center">No students found</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Section - Navigation Items */}
          <div className="flex items-center">
            {navItems.map((item) => {
              const Icon = iconMap[item.id];
              const isActive = activeTab === item.id;
              const isHovered = hoveredTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.path)}
                  onMouseEnter={() => setHoveredTab(item.id)}
                  onMouseLeave={() => setHoveredTab(null)}
                  className={`relative flex flex-col items-center justify-center min-w-[80px] h-[52px] transition-all duration-200 group ${
                    isHovered && !isActive ? 'bg-gradient-to-b from-indigo-50/50 to-purple-50/50' : ''
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <div className={`transition-all duration-200 ${
                      isActive 
                        ? 'text-indigo-600' 
                        : isHovered 
                        ? 'text-indigo-500 scale-105' 
                        : 'text-gray-600'
                    }`}>
                      <Icon filled={isActive || isHovered} />
                    </div>
                    {item.badge && (
                      <span className="absolute -top-1 -right-1 bg-gradient-to-br from-rose-500 to-pink-600 text-white text-[10px] rounded-full min-w-[16px] h-[16px] flex items-center justify-center font-semibold px-1 border-2 border-white shadow-sm">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[12px] font-normal mt-0.5 transition-all duration-200 ${
                      isActive 
                        ? 'text-indigo-600 font-semibold' 
                        : isHovered 
                        ? 'text-indigo-500 font-medium' 
                        : 'text-gray-600'
                    }`}
                  >
                    {item.label}
                  </span>
                  {isActive && (
                    <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 rounded-t-full"></div>
                  )}
                </button>
              );
            })}
            <div className="w-[1px] h-[52px] bg-gradient-to-b from-transparent via-gray-200 to-transparent mx-2"></div>
            <div className="relative">
              <button
                onClick={() => setShowMeMenu(!showMeMenu)}
                onMouseEnter={() => setHoveredTab('me')}
                onMouseLeave={() => {
                  if (!showMeMenu) setHoveredTab(null);
                }}
                className={`relative flex flex-col items-center justify-center min-w-[80px] h-[52px] transition-all duration-200 group ${
                  hoveredTab === 'me' && activeTab !== 'me' ? 'bg-gradient-to-b from-indigo-50/50 to-purple-50/50' : ''
                }`}
              >
                <div className="relative">
                  <div
                    className={`w-6 h-6 rounded-full bg-gradient-to-br from-indigo-400 via-indigo-500 to-purple-600 flex items-center justify-center text-white text-[10px] font-semibold transition-all duration-200 overflow-hidden ${
                      activeTab === 'me' 
                        ? 'ring-2 ring-indigo-600 ring-offset-2 shadow-md' 
                        : hoveredTab === 'me' 
                        ? 'ring-2 ring-indigo-400 ring-offset-1 scale-110 shadow-sm' 
                        : ''
                    }`}
                  >
                    {userData?.profileImage ? (
                      <img 
                        src={userData.profileImage} 
                        alt={userData.fullName || 'User'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>
                        {userData?.fullName ? getInitials(userData.fullName) : 'U'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 mt-0.5">
                  <span
                    className={`text-[12px] font-normal transition-all duration-200 ${
                      activeTab === 'me' 
                        ? 'text-indigo-600 font-semibold' 
                        : hoveredTab === 'me' 
                        ? 'text-indigo-500 font-medium' 
                        : 'text-gray-600'
                    }`}
                  >
                    Me
                  </span>
                  <ChevronDown
                    className={`w-3 h-3 transition-all duration-200 ${
                      activeTab === 'me' 
                        ? 'text-indigo-600' 
                        : hoveredTab === 'me' || showMeMenu
                        ? 'text-indigo-500 rotate-180' 
                        : 'text-gray-600'
                    }`}
                  />
                </div>
                {activeTab === 'me' && (
                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 rounded-t-full"></div>
                )}
              </button>

              {/* Dropdown Menu */}
              {showMeMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowMeMenu(false)}
                  ></div>
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                    <button
                      onClick={() => {
                        navigate('/profile');
                        setShowMeMenu(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-gray-50 transition-colors text-sm text-gray-700"
                    >
                      <UserIcon className="w-4 h-4" />
                      <span>View Profile</span>
                    </button>
                    <div className="border-t border-gray-200 my-2"></div>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-gray-50 transition-colors text-sm text-red-600"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;