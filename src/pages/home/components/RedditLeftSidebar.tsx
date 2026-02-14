import { auth, db } from "@/config/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  Bell,
  Briefcase,
  Calendar,
  ChevronDown,
  DollarSign,
  Home,
  LogOut,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  TrendingUp,
  User as UserIcon,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

interface RedditLeftSidebarProps {
  isCollapsed?: boolean;
  onToggle?: () => void;
}

const RedditLeftSidebar = ({
  isCollapsed = false,
  onToggle,
}: RedditLeftSidebarProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("home");
  const [userData, setUserData] = useState<{
    profileImage?: string;
    fullName?: string;
  } | null>(null);
  const [showMeMenu, setShowMeMenu] = useState(false);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [pendingApplicationsCount, setPendingApplicationsCount] = useState(0);
  const [isAlumni, setIsAlumni] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const conversationsUnsubscribeRef = useRef<(() => void) | null>(null);
  const notificationsUnsubscribeRef = useRef<(() => void) | null>(null);

  // Close menu when sidebar collapses
  useEffect(() => {
    if (isCollapsed) {
      setShowMeMenu(false);
    }
  }, [isCollapsed]);

  const navItems = [
    { id: "home", label: "Home", path: "/", icon: Home },
    { id: "network", label: "My Network", path: "/network", icon: Users },
    { id: "jobs", label: "Jobs", path: "/jobs", icon: Briefcase },
    { id: "mentor", label: "Mentor", path: "/mentor", icon: UserIcon },
    { id: "event", label: "Events", path: "/event", icon: Calendar },
    {
      id: "campaigns",
      label: "Campaigns",
      path: "/campaigns",
      icon: DollarSign,
    },
    {
      id: "latest-updates",
      label: "Latest Updates",
      path: "/latest-updates",
      icon: TrendingUp,
    },
  ];

  const quickActions = [
    {
      id: "messaging",
      label: "Messaging",
      path: "/messaging",
      icon: MessageCircle,
      badge: unreadMessageCount > 0 ? unreadMessageCount : undefined,
    },
    {
      id: "notifications",
      label: "Notifications",
      path: "/notifications",
      icon: Bell,
      badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
    },
  ];

  useEffect(() => {
    const currentPath = location.pathname;
    if (currentPath === "/") {
      setActiveTab("home");
    } else if (currentPath === "/profile") {
      setActiveTab("me");
    } else {
      const items = [
        { id: "home", path: "/" },
        { id: "network", path: "/network" },
        { id: "jobs", path: "/jobs" },
        { id: "mentor", path: "/mentor" },
        { id: "event", path: "/event" },
        { id: "campaigns", path: "/campaigns" },
        { id: "latest-updates", path: "/latest-updates" },
        { id: "messaging", path: "/messaging" },
        { id: "notifications", path: "/notifications" },
      ];
      const item = items.find((item) => item.path === currentPath);
      if (item) {
        setActiveTab(item.id);
      }
    }
  }, [location.pathname]);

  // Hide sidebar on donation page
  const isDonationPage = location.pathname.startsWith("/campaigns/donate/");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setCurrentUserId(currentUser.uid);
        try {
          const userDocRef = doc(db, "users", currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            setUserData({
              profileImage:
                data.profileImage || currentUser.photoURL || undefined,
              fullName: data.fullName || currentUser.displayName || undefined,
            });

            // Check if user is alumni
            if (data.prnOrStudentId) {
              const alumniRef = doc(db, "alumni", data.prnOrStudentId);
              const alumniDoc = await getDoc(alumniRef);
              setIsAlumni(alumniDoc.exists());
            } else {
              setIsAlumni(false);
            }
          } else {
            setUserData({
              profileImage: currentUser.photoURL || undefined,
              fullName: currentUser.displayName || undefined,
            });
            setIsAlumni(false);
          }
        } catch (error) {
          console.error("Error fetching user data:", error);
          setIsAlumni(false);
        }
      } else {
        setCurrentUserId(null);
        setIsAlumni(false);
        setPendingApplicationsCount(0);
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
        const conversationsRef = collection(db, "conversations");
        const allConversationsMap = new Map<
          string,
          {
            participant1Id: string;
            participant2Id: string;
            unreadCount1: number;
            unreadCount2: number;
          }
        >();

        const calculateUnreadCount = () => {
          let totalUnread = 0;
          allConversationsMap.forEach((conv) => {
            const isParticipant1 = conv.participant1Id === currentUser.uid;
            const unreadCount = isParticipant1
              ? conv.unreadCount1 || 0
              : conv.unreadCount2 || 0;
            totalUnread += unreadCount;
          });
          return totalUnread;
        };

        const updateUnreadCount = () => {
          const totalUnread = calculateUnreadCount();
          setUnreadMessageCount(totalUnread);
        };

        const conversations1Query = query(
          conversationsRef,
          where("participant1Id", "==", currentUser.uid)
        );

        const conversations2Query = query(
          conversationsRef,
          where("participant2Id", "==", currentUser.uid)
        );

        const unsubscribe1 = onSnapshot(conversations1Query, (snapshot) => {
          snapshot.forEach((doc) => {
            const data = doc.data();
            allConversationsMap.set(doc.id, {
              participant1Id: data.participant1Id || "",
              participant2Id: data.participant2Id || "",
              unreadCount1: data.unreadCount1 || 0,
              unreadCount2: data.unreadCount2 || 0,
            });
          });
          updateUnreadCount();
        });

        const unsubscribe2 = onSnapshot(conversations2Query, (snapshot) => {
          snapshot.forEach((doc) => {
            const data = doc.data();
            allConversationsMap.set(doc.id, {
              participant1Id: data.participant1Id || "",
              participant2Id: data.participant2Id || "",
              unreadCount1: data.unreadCount1 || 0,
              unreadCount2: data.unreadCount2 || 0,
            });
          });
          updateUnreadCount();
        });

        conversationsUnsubscribeRef.current = () => {
          unsubscribe1();
          unsubscribe2();
        };
      } catch (error) {
        console.error("Error fetching unread count:", error);
      }
    };

    fetchUnreadCount();

    return () => {
      if (conversationsUnsubscribeRef.current) {
        conversationsUnsubscribeRef.current();
        conversationsUnsubscribeRef.current = null;
      }
    };
  }, []);

  // Fetch unread notification count
  useEffect(() => {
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
        const notificationsRef = collection(db, "notifications");
        const notificationsQuery = query(
          notificationsRef,
          where("recipientId", "==", currentUser.uid),
          where("read", "==", false)
        );

        const unsubscribe = onSnapshot(notificationsQuery, (snapshot) => {
          setUnreadNotificationCount(snapshot.size);
        });

        notificationsUnsubscribeRef.current = unsubscribe;
      } catch (error) {
        console.error("Error fetching unread notification count:", error);
      }
    };

    fetchUnreadNotificationCount();

    return () => {
      if (notificationsUnsubscribeRef.current) {
        notificationsUnsubscribeRef.current();
        notificationsUnsubscribeRef.current = null;
      }
    };
  }, []);

  // Fetch pending applications count for alumni
  useEffect(() => {
    if (!currentUserId || !isAlumni) {
      setPendingApplicationsCount(0);
      return;
    }

    const fetchPendingApplicationsCount = async () => {
      try {
        // First, get all jobs posted by this user
        const jobsRef = collection(db, "jobs");
        const jobsQuery = query(
          jobsRef,
          where("postedBy", "==", currentUserId)
        );

        const jobsSnapshot = await getDocs(jobsQuery);
        const jobIds = jobsSnapshot.docs.map((doc) => doc.id);

        if (jobIds.length === 0) {
          setPendingApplicationsCount(0);
          return;
        }

        // Firestore 'in' query limit is 10, so we need to batch if there are more jobs
        let totalPending = 0;

        for (let i = 0; i < jobIds.length; i += 10) {
          const batch = jobIds.slice(i, i + 10);
          try {
            const applicationsRef = collection(db, "jobApplications");
            const applicationsQuery = query(
              applicationsRef,
              where("jobId", "in", batch),
              where("status", "==", "pending")
            );
            const applicationsSnapshot = await getDocs(applicationsQuery);
            totalPending += applicationsSnapshot.size;
          } catch (error) {
            console.error("Error fetching pending applications count:", error);
          }
        }

        setPendingApplicationsCount(totalPending);
      } catch (error) {
        console.error("Error fetching pending applications count:", error);
        setPendingApplicationsCount(0);
      }
    };

    // Fetch initially
    fetchPendingApplicationsCount();

    // Set up real-time listener for job applications
    const applicationsRef = collection(db, "jobApplications");
    const unsubscribe = onSnapshot(
      query(applicationsRef, where("status", "==", "pending")),
      () => {
        // Refetch count when any pending application changes
        fetchPendingApplicationsCount();
      },
      (error) => {
        console.error("Error in applications snapshot:", error);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUserId, isAlumni]);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const handleNavClick = (path: string) => {
    navigate(path);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/login");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  // Don't render sidebar on donation page
  if (isDonationPage) {
    return null;
  }

  return (
    <aside
      className={`bg-white border-r border-gray-200 fixed left-0 top-0 bottom-0 overflow-y-auto z-40 transition-all duration-300 ease-in-out ${
        isCollapsed ? "w-20" : "w-64"
      }`}
    >
      <div className="flex flex-col h-full relative">
        {/* Logo Section */}
        <div className="flex items-center gap-2 px-3 py-3 border-b border-gray-200">
          <button
            onClick={() => navigate("/")}
            className={`flex items-center gap-2 hover:opacity-80 transition-opacity flex-1 min-w-0 ${
              isCollapsed ? "justify-center" : ""
            }`}
          >
            <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-red-600 rounded flex items-center justify-center shadow-sm flex-shrink-0">
              <span className="text-white font-bold text-lg">A</span>
            </div>
            {!isCollapsed && (
              <span className="text-xl font-bold text-gray-900 whitespace-nowrap">
                Allumino
              </span>
            )}
          </button>
          {/* Toggle Button */}
          <button
            onClick={onToggle}
            className="flex items-center justify-center w-7 h-7 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors flex-shrink-0"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4 transition-transform" />
            ) : (
              <PanelLeftClose className="w-4 h-4 transition-transform" />
            )}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-2 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showBadge =
              item.id === "jobs" && isAlumni && pendingApplicationsCount > 0;

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.path)}
                className={`w-full flex items-center ${
                  isCollapsed ? "justify-center" : "gap-3"
                } px-3 py-2.5 rounded-md transition-all ${
                  isCollapsed ? "" : "text-left"
                } group relative ${
                  isActive
                    ? "bg-orange-50 text-orange-600 font-semibold"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <Icon
                  className={`w-5 h-5 flex-shrink-0 ${
                    isActive ? "text-orange-600" : "text-gray-500"
                  }`}
                />
                {!isCollapsed && (
                  <span className="text-sm flex-1">{item.label}</span>
                )}
                {showBadge && (
                  <span
                    className={`bg-orange-600 text-white text-xs font-semibold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center ${
                      isCollapsed ? "absolute -top-1 -right-1" : ""
                    }`}
                  >
                    {pendingApplicationsCount > 99
                      ? "99+"
                      : pendingApplicationsCount}
                  </span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                    {item.label}
                    {showBadge && ` (${pendingApplicationsCount})`}
                  </div>
                )}
              </button>
            );
          })}

          <div className="border-t border-gray-200 my-2"></div>

          {quickActions.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.path)}
                className={`w-full flex items-center ${
                  isCollapsed ? "justify-center" : "gap-3"
                } px-3 py-2.5 rounded-md transition-all ${
                  isCollapsed ? "" : "text-left"
                } relative group ${
                  isActive
                    ? "bg-orange-50 text-orange-600 font-semibold"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <Icon
                  className={`w-5 h-5 flex-shrink-0 ${
                    isActive ? "text-orange-600" : "text-gray-500"
                  }`}
                />
                {!isCollapsed && (
                  <span className="text-sm flex-1">{item.label}</span>
                )}
                {item.badge && item.badge > 0 && (
                  <span
                    className={`bg-orange-600 text-white text-xs font-semibold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center ${
                      isCollapsed ? "absolute -top-1 -right-1" : ""
                    }`}
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                    {item.label}
                    {item.badge && item.badge > 0 && ` (${item.badge})`}
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Profile Section */}
        <div className="p-4 border-t border-gray-200">
          <div className="relative">
            <button
              onClick={() => setShowMeMenu(!showMeMenu)}
              className={`w-full flex items-center ${
                isCollapsed ? "justify-center" : "gap-3"
              } px-3 py-2.5 rounded-md hover:bg-gray-100 transition-colors group`}
              title={isCollapsed ? userData?.fullName || "Profile" : undefined}
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center overflow-hidden ring-2 ring-orange-200 flex-shrink-0">
                {userData?.profileImage ? (
                  <img
                    src={userData.profileImage}
                    alt={userData.fullName || "User"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-white font-semibold text-xs">
                    {userData?.fullName ? getInitials(userData.fullName) : "U"}
                  </span>
                )}
              </div>
              {!isCollapsed && (
                <>
                  <div className="flex-1 min-w-0 text-left">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {userData?.fullName || "User"}
                    </p>
                    <p className="text-xs text-gray-500">Profile</p>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-500 transition-transform ${
                      showMeMenu ? "rotate-180" : ""
                    }`}
                  />
                </>
              )}
              {isCollapsed && (
                <div className="absolute left-full ml-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                  {userData?.fullName || "Profile"}
                </div>
              )}
            </button>

            {/* Dropdown Menu */}
            {showMeMenu && !isCollapsed && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowMeMenu(false)}
                ></div>
                <div className="absolute bottom-full left-0 mb-2 w-full bg-white rounded-lg shadow-xl border border-gray-200 py-2 z-50">
                  <button
                    onClick={() => {
                      navigate("/profile");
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
    </aside>
  );
};

export default RedditLeftSidebar;
