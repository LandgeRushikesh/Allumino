import { auth, db } from "@/config/firebase";
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  Award,
  Bell,
  Calendar,
  Clock,
  DollarSign,
  MapPin,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import ActivePlatformContent from "../components/ActivePlatformContent";
import AddRecruitersContent from "../components/AddRecruitersContent";
import AddStaffContent from "../components/AddStaffContent";
import AdminHeader from "../components/AdminHeader";
import AdminSidebar from "../components/AdminSidebar";
import AlumniLocatorContent from "../components/AlumniLocatorContent";
import AnalyticsContent from "../components/AnalyticsContent";
import CampaignAnalyticsContent from "../components/CampaignAnalyticsContent";
import DashboardContent from "../components/DashboardContent";
import DepartmentPlacementContent from "../components/DepartmentPlacementContent";
import FundingCampaignContent from "../components/FundingCampaignContent";
import InstituteDetailsContent from "../components/InstituteDetailsContent";
import NewsletterContent from "../components/NewsletterContent";
import RoleBasedAlumniContent from "../components/RoleBasedAlumniContent";
import SettingsContent from "../components/SettingsContent";
import UsersTable from "../components/UsersTable";

interface UserData {
  fullName: string;
  email: string;
  phoneNumber: string;
  prnOrStudentId?: string;
  role: string;
  department?: string;
  createdAt: string;
  uid: string;
  status?: string;
}

interface EventData {
  id: string;
  title: string;
  description: string;
  date: Timestamp | Date;
  time: string;
  location: string;
  organizer: string;
  organizerId?: string;
  organizerPrn?: string;
  organizerEmail?: string;
  category?: string;
  eventType?: "sponsorship" | "judges" | "general";
  imageUrl?: string;
  createdAt: Timestamp | Date;
  approvalStatus?: "pending" | "approved" | "rejected";
  lookingForSponsorship?: boolean;
  targetAmount?: number;
  totalFundsRaised?: number;
  sponsors?: Array<{
    sponsorId: string;
    sponsorPrn: string;
    sponsorName: string;
    sponsorImage?: string;
    sponsorRole?: "admin" | "alumni";
    amount: number;
    donatedAt: Timestamp | Date;
  }>;
  lookingForJudges?: boolean;
  judgesNeeded?: number;
  judges?: Array<{
    judgeId: string;
    judgePrn: string;
    judgeName: string;
    judgeImage?: string;
    judgeRole?: "admin" | "alumni";
    appliedAt: Timestamp;
    status?: "pending" | "accepted" | "rejected";
  }>;
  maxAttendees?: number;
  registeredAttendees?: Array<{
    attendeeId: string;
    attendeePrn: string;
    attendeeName: string;
    attendeeImage?: string;
    registeredAt: Timestamp;
  }>;
}

const AdminDashboardPage = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [currentUser, setCurrentUser] = useState<UserData | null>(null);
  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [pendingEvents, setPendingEvents] = useState<EventData[]>([]);
  const [approvedEvents, setApprovedEvents] = useState<EventData[]>([]);
  const [allEvents, setAllEvents] = useState<EventData[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [editingEvent, setEditingEvent] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    maxAttendees?: string;
    targetAmount?: string;
    judgesNeeded?: string;
  }>({});
  const [eventManagementTab, setEventManagementTab] = useState<
    "pending" | "approved" | "all"
  >("pending");
  const [selectedEventForDetails, setSelectedEventForDetails] =
    useState<EventData | null>(null);
  const [showEventDetailsModal, setShowEventDetailsModal] = useState(false);
  const [updates, setUpdates] = useState<
    Array<{
      id: string;
      title: string;
      content: string;
      category: string;
      author: string;
      authorId?: string;
      createdAt: Timestamp | Date;
      updatedAt?: Timestamp | Date;
      imageUrl?: string;
      priority?: "high" | "medium" | "low";
      tags?: string[];
    }>
  >([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [editingUpdate, setEditingUpdate] = useState<string | null>(null);
  const [updateForm, setUpdateForm] = useState({
    title: "",
    content: "",
    category: "College Activities",
    priority: "medium" as "high" | "medium" | "low",
    imageUrl: "",
    tags: "",
  });
  const [dashboardStats, setDashboardStats] = useState({
    totalUsers: 0,
    students: 0,
    alumni: 0,
    staff: 0,
    admins: 0,
    recruiters: 0,
    employers: 0,
    newUsersToday: 0,
  });
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    const checkAdminAccess = async () => {
      const user = auth.currentUser;
      if (!user) {
        navigate("/admin/login");
        return;
      }

      try {
        const userDocRef = doc(db, "users", user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const userData = userDocSnap.data() as UserData;
          if (userData.role !== "admin") {
            await signOut(auth);
            navigate("/admin/login");
            return;
          }
          setCurrentUser(userData);
        } else {
          await signOut(auth);
          navigate("/admin/login");
          return;
        }
      } catch (error) {
        console.error("Error checking admin access:", error);
        navigate("/admin/login");
      }
    };

    checkAdminAccess();
  }, [navigate]);

  // Fetch dashboard statistics from all collections
  useEffect(() => {
    const fetchDashboardStats = async () => {
      if (!currentUser) return;

      try {
        setStatsLoading(true);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const stats = {
          totalUsers: 0,
          students: 0,
          alumni: 0,
          staff: 0,
          admins: 0,
          recruiters: 0,
          employers: 0,
          newUsersToday: 0,
        };

        // Count students from currentStudents collection
        const studentsRef = collection(db, "currentStudents");
        const studentsSnapshot = await getDocs(studentsRef);
        stats.students = studentsSnapshot.size;
        studentsSnapshot.forEach((doc) => {
          const data = doc.data();
          const createdAt = data.createdAt
            ? new Date(data.createdAt)
            : new Date();
          if (createdAt >= today) {
            stats.newUsersToday++;
          }
        });

        // Count alumni from alumni collection
        const alumniRef = collection(db, "alumni");
        const alumniSnapshot = await getDocs(alumniRef);
        stats.alumni = alumniSnapshot.size;
        alumniSnapshot.forEach((doc) => {
          const data = doc.data();
          const createdAt = data.createdAt
            ? new Date(data.createdAt)
            : new Date();
          if (createdAt >= today) {
            stats.newUsersToday++;
          }
        });

        // Count staff, admins from users collection
        const usersRef = collection(db, "users");
        const usersSnapshot = await getDocs(usersRef);
        usersSnapshot.forEach((doc) => {
          const data = doc.data();
          const role = data.role || "";
          const createdAt = data.createdAt
            ? new Date(data.createdAt)
            : new Date();

          if (role === "staff") {
            stats.staff++;
          } else if (role === "admin") {
            stats.admins++;
          }

          if (createdAt >= today) {
            stats.newUsersToday++;
          }
        });

        // Count recruiters from recruiters collection
        const recruitersRef = collection(db, "recruiters");
        const recruitersSnapshot = await getDocs(recruitersRef);
        stats.recruiters = recruitersSnapshot.size;
        recruitersSnapshot.forEach((doc) => {
          const data = doc.data();
          const createdAt = data.createdAt
            ? new Date(data.createdAt)
            : new Date();
          if (createdAt >= today) {
            stats.newUsersToday++;
          }
        });

        // Count employers from employers collection
        const employersRef = collection(db, "employers");
        const employersSnapshot = await getDocs(employersRef);
        stats.employers = employersSnapshot.size;
        employersSnapshot.forEach((doc) => {
          const data = doc.data();
          const createdAt = data.createdAt
            ? new Date(data.createdAt)
            : new Date();
          if (createdAt >= today) {
            stats.newUsersToday++;
          }
        });

        // Calculate total users
        stats.totalUsers =
          stats.students +
          stats.alumni +
          stats.staff +
          stats.admins +
          stats.recruiters +
          stats.employers;

        setDashboardStats(stats);
      } catch (error) {
        console.error("Error fetching dashboard stats:", error);
      } finally {
        setStatsLoading(false);
      }
    };

    if (currentUser && activeSection === "dashboard") {
      fetchDashboardStats();
    }
  }, [currentUser, activeSection]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setLoading(true);
        const usersData: UserData[] = [];

        // Determine which collection to fetch based on activeSection
        if (activeSection === "users-students") {
          // Fetch from currentStudents collection
          const studentsCollection = collection(db, "currentStudents");
          const studentsSnapshot = await getDocs(studentsCollection);
          studentsSnapshot.forEach((doc) => {
            const data = doc.data();
            usersData.push({
              fullName: data.fullName || "",
              email: data.email || "",
              phoneNumber: data.phoneNumber || "",
              prnOrStudentId: data.prnOrStudentId || "",
              department: data.department || "",
              role: "student",
              createdAt: data.createdAt || new Date().toISOString(),
              uid: doc.id,
            });
          });
        } else if (activeSection === "users-alumni") {
          // Fetch from alumni collection
          const alumniCollection = collection(db, "alumni");
          const alumniSnapshot = await getDocs(alumniCollection);
          alumniSnapshot.forEach((doc) => {
            const data = doc.data();
            usersData.push({
              fullName: data.fullName || "",
              email: data.email || "",
              phoneNumber: data.phoneNumber || "",
              prnOrStudentId: data.prnOrStudentId || "",
              department: data.department || "",
              role: "alumni",
              createdAt: data.createdAt || new Date().toISOString(),
              uid: doc.id,
            });
          });
        } else if (activeSection === "users-staff") {
          // Fetch from users collection where role is 'staff' (including revoked)
          const usersCollection = collection(db, "users");
          const usersQuery = query(
            usersCollection,
            where("role", "==", "staff")
          );
          const staffSnapshot = await getDocs(usersQuery);
          staffSnapshot.forEach((doc) => {
            const data = doc.data();
            usersData.push({
              fullName: data.fullName || "",
              email: data.email || "",
              phoneNumber: data.phoneNumber || "",
              prnOrStudentId: data.prnOrStudentId || data.staffId || "",
              department: data.department || "",
              role: "staff",
              status: data.status || "active",
              createdAt: data.createdAt || new Date().toISOString(),
              uid: doc.id,
            });
          });
        } else if (activeSection === "users-recruiters") {
          // Fetch from recruiters collection
          const recruitersCollection = collection(db, "recruiters");
          const recruitersSnapshot = await getDocs(recruitersCollection);
          recruitersSnapshot.forEach((doc) => {
            const data = doc.data();
            usersData.push({
              fullName: data.fullName || data.companyName || "",
              email: data.email || "",
              phoneNumber: data.phoneNumber || "",
              prnOrStudentId: data.recruiterId || "",
              role: "recruiter",
              createdAt: data.createdAt || new Date().toISOString(),
              uid: doc.id,
            });
          });
        } else if (activeSection === "users-employers") {
          // Fetch from employers collection
          const employersCollection = collection(db, "employers");
          const employersSnapshot = await getDocs(employersCollection);
          employersSnapshot.forEach((doc) => {
            const data = doc.data();
            usersData.push({
              fullName: data.fullName || data.companyName || "",
              email: data.email || "",
              phoneNumber: data.phoneNumber || "",
              prnOrStudentId: data.employerId || "",
              role: "employer",
              createdAt: data.createdAt || new Date().toISOString(),
              uid: doc.id,
            });
          });
        } else if (activeSection === "users") {
          // Default: fetch from users collection (general users)
          const usersCollection = collection(db, "users");
          const usersSnapshot = await getDocs(usersCollection);
          usersSnapshot.forEach((doc) => {
            usersData.push(doc.data() as UserData);
          });
        }

        setUsers(usersData);
      } catch (error) {
        console.error("Error fetching users:", error);
      } finally {
        setLoading(false);
      }
    };

    if (
      currentUser &&
      (activeSection === "users" || activeSection.startsWith("users-"))
    ) {
      fetchUsers();
    }
  }, [currentUser, activeSection]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/admin/login");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const handleRevokeStaff = async (staffUid: string, staffName: string) => {
    if (
      !confirm(
        `Are you sure you want to revoke access for staff member "${staffName}"? They will no longer be able to access the system.`
      )
    ) {
      return;
    }

    try {
      setLoading(true);

      // Update user status to revoked/disabled
      const staffDocRef = doc(db, "users", staffUid);
      await updateDoc(staffDocRef, {
        status: "revoked",
        revokedAt: Timestamp.now(),
        revokedBy: currentUser?.uid || "admin",
      });

      // Update local state to mark as revoked
      setUsers((prevUsers) =>
        prevUsers.map((user) =>
          user.uid === staffUid ? { ...user, status: "revoked" } : user
        )
      );

      alert(`Access revoked for staff member "${staffName}" successfully.`);
    } catch (error) {
      console.error("Error revoking staff access:", error);
      alert(
        `Failed to revoke staff access. Error: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreStaff = async (staffUid: string, staffName: string) => {
    if (
      !confirm(
        `Are you sure you want to restore access for staff member "${staffName}"? They will be able to access the system again.`
      )
    ) {
      return;
    }

    try {
      setLoading(true);

      // Update user status to active
      const staffDocRef = doc(db, "users", staffUid);
      await updateDoc(staffDocRef, {
        status: "active",
        restoredAt: Timestamp.now(),
        restoredBy: currentUser?.uid || "admin",
      });

      // Update local state to mark as active
      setUsers((prevUsers) =>
        prevUsers.map((user) =>
          user.uid === staffUid ? { ...user, status: "active" } : user
        )
      );

      alert(`Access restored for staff member "${staffName}" successfully.`);
    } catch (error) {
      console.error("Error restoring staff access:", error);
      alert(
        `Failed to restore staff access. Error: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStaff = async (staffUid: string, staffName: string) => {
    if (
      !confirm(
        `Are you sure you want to delete staff member "${staffName}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      setLoading(true);

      // Delete from users collection
      const staffDocRef = doc(db, "users", staffUid);
      await deleteDoc(staffDocRef);

      // Remove from local state
      setUsers((prevUsers) =>
        prevUsers.filter((user) => user.uid !== staffUid)
      );

      alert(`Staff member "${staffName}" has been deleted successfully.`);
    } catch (error) {
      console.error("Error deleting staff member:", error);
      alert(
        `Failed to delete staff member. Error: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    } finally {
      setLoading(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const filteredUsers = users.filter(
    (user) =>
      user.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.prnOrStudentId &&
        user.prnOrStudentId.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const getSectionTitle = () => {
    switch (activeSection) {
      case "dashboard":
        return "Dashboard Overview";
      case "analytics":
        return "College Analytics";
      case "analytics-alumni-locator":
        return "Alumni Locator";
      case "analytics-role-based-alumni":
        return "Role Based Alumni";
      case "analytics-department-placement":
        return "Department Wise Placement";
      case "analytics-active-platform":
        return "Active on Platform";
      case "analytics-campaign":
        return "Campaign Analytics";
      case "users":
        return "User Management";
      case "users-students":
        return "Students Management";
      case "users-alumni":
        return "Alumni Management";
      case "users-staff":
        return "Staff Management";
      case "users-recruiters":
        return "T.P.O Management";
      case "users-employers":
        return "Employers Management";
      case "add-staff":
        return "Add Staff Member";
      case "add-recruiters":
        return "Add Recruiter";
      case "institute-details":
        return "Institute Details";
      case "event-approvals":
        return "Event Management";
      case "latest-updates":
        return "Latest Updates Management";
      case "funding-campaign":
        return "Funding Campaign Management";
      case "newsletters":
        return "Newsletter Management";
      case "settings":
        return "Settings";
      default:
        return activeSection;
    }
  };

  useEffect(() => {
    if (activeSection === "event-approvals" && currentUser) {
      fetchPendingEvents();
      fetchApprovedEvents();
      fetchAllEvents();
    }
    if (activeSection === "latest-updates" && currentUser) {
      fetchUpdates();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, currentUser]);

  const fetchUpdates = async () => {
    try {
      setUpdatesLoading(true);
      const updatesRef = collection(db, "updates");
      let updatesQuery;

      try {
        updatesQuery = query(updatesRef, orderBy("createdAt", "desc"));
      } catch (error) {
        updatesQuery = updatesRef;
      }

      const updatesSnapshot = await getDocs(updatesQuery);
      const updatesList: Array<{
        id: string;
        title: string;
        content: string;
        category: string;
        author: string;
        authorId?: string;
        createdAt: Timestamp | Date;
        updatedAt?: Timestamp | Date;
        imageUrl?: string;
        priority?: "high" | "medium" | "low";
        tags?: string[];
      }> = [];

      updatesSnapshot.forEach((doc) => {
        const data = doc.data();
        updatesList.push({
          id: doc.id,
          title: data.title || "",
          content: data.content || "",
          category: data.category || "General",
          author: data.author || "Admin",
          authorId: data.authorId,
          createdAt: data.createdAt || new Date(),
          updatedAt: data.updatedAt,
          imageUrl: data.imageUrl,
          priority: data.priority || "medium",
          tags: data.tags || [],
        });
      });

      setUpdates(updatesList);
    } catch (error) {
      console.error("Error fetching updates:", error);
    } finally {
      setUpdatesLoading(false);
    }
  };

  const fetchEventData = async (eventDoc: {
    id: string;
    data: () => Record<string, unknown>;
  }): Promise<EventData> => {
    const data = eventDoc.data();
    let organizerEmail = "";

    // Fetch organizer email if organizerId exists
    if (data.organizerId) {
      try {
        const organizerDocRef = doc(db, "users", data.organizerId as string);
        const organizerDocSnap = await getDoc(organizerDocRef);
        if (organizerDocSnap.exists()) {
          const organizerData = organizerDocSnap.data();
          organizerEmail = (organizerData?.email as string) || "";
        }
      } catch (error) {
        console.error("Error fetching organizer email:", error);
      }
    }

    return {
      id: eventDoc.id,
      title: (data.title as string) || "",
      description: (data.description as string) || "",
      date: (data.date as Timestamp | Date) || new Date(),
      time: (data.time as string) || "",
      location: (data.location as string) || "",
      organizer: (data.organizer as string) || "",
      organizerId: data.organizerId as string | undefined,
      organizerPrn: data.organizerPrn as string | undefined,
      organizerEmail: organizerEmail,
      category: data.category as string | undefined,
      eventType: data.eventType as
        | "sponsorship"
        | "judges"
        | "general"
        | undefined,
      imageUrl: data.imageUrl as string | undefined,
      createdAt: (data.createdAt as Timestamp | Date) || new Date(),
      approvalStatus:
        (data.approvalStatus as "pending" | "approved" | "rejected") ||
        "pending",
      lookingForSponsorship: data.lookingForSponsorship as boolean | undefined,
      targetAmount: data.targetAmount as number | undefined,
      totalFundsRaised: data.totalFundsRaised as number | undefined,
      sponsors: (data.sponsors as EventData["sponsors"]) || [],
      lookingForJudges: data.lookingForJudges as boolean | undefined,
      judgesNeeded: data.judgesNeeded as number | undefined,
      judges: (data.judges as EventData["judges"]) || [],
      maxAttendees: data.maxAttendees as number | undefined,
      registeredAttendees:
        (data.registeredAttendees as EventData["registeredAttendees"]) || [],
    };
  };

  const fetchPendingEvents = async () => {
    try {
      setEventsLoading(true);
      const eventsRef = collection(db, "events");
      const eventsQuery = query(
        eventsRef,
        where("approvalStatus", "==", "pending")
      );
      const eventsSnapshot = await getDocs(eventsQuery);
      const eventsList: EventData[] = [];

      for (const eventDoc of eventsSnapshot.docs) {
        const eventData = await fetchEventData(eventDoc);
        eventsList.push(eventData);
      }

      // Sort by creation date (oldest first)
      eventsList.sort((a, b) => {
        const aDate =
          a.createdAt instanceof Timestamp
            ? a.createdAt.toDate()
            : new Date(a.createdAt);
        const bDate =
          b.createdAt instanceof Timestamp
            ? b.createdAt.toDate()
            : new Date(b.createdAt);
        return aDate.getTime() - bDate.getTime();
      });

      setPendingEvents(eventsList);
    } catch (error) {
      console.error("Error fetching pending events:", error);
    } finally {
      setEventsLoading(false);
    }
  };

  const fetchApprovedEvents = async () => {
    try {
      const eventsRef = collection(db, "events");
      const eventsQuery = query(
        eventsRef,
        where("approvalStatus", "==", "approved")
      );
      const eventsSnapshot = await getDocs(eventsQuery);
      const eventsList: EventData[] = [];

      for (const eventDoc of eventsSnapshot.docs) {
        const eventData = await fetchEventData(eventDoc);
        eventsList.push(eventData);
      }

      // Sort by date (upcoming first)
      eventsList.sort((a, b) => {
        const aDate =
          a.date instanceof Timestamp ? a.date.toDate() : new Date(a.date);
        const bDate =
          b.date instanceof Timestamp ? b.date.toDate() : new Date(b.date);
        return aDate.getTime() - bDate.getTime();
      });

      setApprovedEvents(eventsList);
    } catch (error) {
      console.error("Error fetching approved events:", error);
    }
  };

  const fetchAllEvents = async () => {
    try {
      const eventsRef = collection(db, "events");
      const eventsSnapshot = await getDocs(eventsRef);
      const eventsList: EventData[] = [];

      for (const eventDoc of eventsSnapshot.docs) {
        const eventData = await fetchEventData(eventDoc);
        eventsList.push(eventData);
      }

      // Sort by creation date (newest first)
      eventsList.sort((a, b) => {
        const aDate =
          a.createdAt instanceof Timestamp
            ? a.createdAt.toDate()
            : new Date(a.createdAt);
        const bDate =
          b.createdAt instanceof Timestamp
            ? b.createdAt.toDate()
            : new Date(b.createdAt);
        return bDate.getTime() - aDate.getTime();
      });

      setAllEvents(eventsList);
    } catch (error) {
      console.error("Error fetching all events:", error);
    }
  };

  const handleEditEvent = (event: EventData) => {
    setEditingEvent(event.id);
    setEditForm({
      maxAttendees: event.maxAttendees?.toString() || "",
      targetAmount: event.targetAmount?.toString() || "",
      judgesNeeded: event.judgesNeeded?.toString() || "",
    });
  };

  const handleSaveEdit = async (eventId: string) => {
    if (!currentUser) return;

    try {
      const eventRef = doc(db, "events", eventId);
      const updateData: {
        approvalStatus?: "approved";
        approvedAt?: Timestamp;
        approvedBy?: string;
        maxAttendees?: number;
        targetAmount?: number;
        judgesNeeded?: number;
      } = {};

      if (editForm.maxAttendees) {
        updateData.maxAttendees = parseInt(editForm.maxAttendees);
      }
      if (editForm.targetAmount) {
        updateData.targetAmount = parseFloat(editForm.targetAmount);
      }
      if (editForm.judgesNeeded) {
        updateData.judgesNeeded = parseInt(editForm.judgesNeeded);
      }

      await updateDoc(eventRef, updateData);

      // Update local state
      setPendingEvents(
        pendingEvents.map((e) => {
          if (e.id === eventId) {
            return {
              ...e,
              maxAttendees:
                updateData.maxAttendees !== undefined
                  ? updateData.maxAttendees
                  : e.maxAttendees,
              targetAmount:
                updateData.targetAmount !== undefined
                  ? updateData.targetAmount
                  : e.targetAmount,
              judgesNeeded:
                updateData.judgesNeeded !== undefined
                  ? updateData.judgesNeeded
                  : e.judgesNeeded,
            };
          }
          return e;
        })
      );

      setEditingEvent(null);
      setEditForm({});
      alert("Event details updated successfully!");
    } catch (error) {
      console.error("Error updating event:", error);
      alert("Failed to update event. Please try again.");
    }
  };

  const handleCancelEdit = () => {
    setEditingEvent(null);
    setEditForm({});
  };

  const handleApproveEvent = async (eventId: string) => {
    if (!currentUser) return;

    try {
      const eventRef = doc(db, "events", eventId);
      await updateDoc(eventRef, {
        approvalStatus: "approved",
        approvedAt: Timestamp.now(),
        approvedBy: currentUser.uid,
      });

      setPendingEvents(pendingEvents.filter((e) => e.id !== eventId));
      fetchAllEvents();
    } catch (error) {
      console.error("Error approving event:", error);
      alert("Failed to approve event. Please try again.");
    }
  };

  const handleRejectEvent = async (eventId: string) => {
    if (!currentUser) return;

    try {
      const eventRef = doc(db, "events", eventId);
      await updateDoc(eventRef, {
        approvalStatus: "rejected",
        approvedAt: Timestamp.now(),
        approvedBy: currentUser.uid,
      });

      setPendingEvents(pendingEvents.filter((e) => e.id !== eventId));
      fetchAllEvents();
    } catch (error) {
      console.error("Error rejecting event:", error);
      alert("Failed to reject event. Please try again.");
    }
  };

  const formatEventDate = (date: Timestamp | Date) => {
    const dateObj = date instanceof Timestamp ? date.toDate() : new Date(date);
    return dateObj.toLocaleDateString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const renderEventCard = (event: EventData, showActions: boolean = true) => (
    <div
      key={event.id}
      className="bg-white rounded-lg shadow-sm border border-gray-200 hover:border-orange-300 hover:shadow-md transition-all duration-200"
    >
      <div className="p-4">
        {/* Header Section */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h3 className="text-lg font-bold text-gray-900 truncate">
                {event.title}
              </h3>
              {event.approvalStatus === "pending" && (
                <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-full text-xs font-semibold uppercase tracking-wide whitespace-nowrap">
                  Pending
                </span>
              )}
              {event.approvalStatus === "approved" && (
                <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-semibold uppercase tracking-wide whitespace-nowrap">
                  Approved
                </span>
              )}
              {event.approvalStatus === "rejected" && (
                <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-semibold uppercase tracking-wide whitespace-nowrap">
                  Rejected
                </span>
              )}
              {event.category && (
                <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-medium whitespace-nowrap">
                  {event.category}
                </span>
              )}
              {event.eventType && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${
                    event.eventType === "sponsorship"
                      ? "bg-yellow-100 text-yellow-700"
                      : event.eventType === "judges"
                      ? "bg-purple-100 text-purple-700"
                      : "bg-blue-100 text-blue-700"
                  }`}
                >
                  {event.eventType === "sponsorship"
                    ? "💰 Sponsorship"
                    : event.eventType === "judges"
                    ? "🏆 Judges"
                    : "📅 General"}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-600 line-clamp-2 mb-3">
              {event.description}
            </p>
          </div>
        </div>

        {/* Event Details Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-3">
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-gray-500">Date</p>
              <p className="text-sm font-semibold text-gray-900 truncate">
                {formatEventDate(event.date)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Clock className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-gray-500">Time</p>
              <p className="text-sm font-semibold text-gray-900">
                {event.time || "N/A"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <MapPin className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-gray-500">Location</p>
              <p className="text-sm font-semibold text-gray-900 truncate">
                {event.location}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-gray-500">Organizer</p>
              <p className="text-sm font-semibold text-gray-900 truncate">
                {event.organizer}
              </p>
            </div>
          </div>
          {event.organizerEmail && (
            <div className="flex items-center gap-2 text-sm">
              <svg
                className="w-4 h-4 text-gray-400 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                />
              </svg>
              <div className="min-w-0">
                <p className="text-xs text-gray-500">Email</p>
                <p className="text-sm font-semibold text-gray-900 truncate">
                  {event.organizerEmail}
                </p>
              </div>
            </div>
          )}
          {event.organizerPrn && (
            <div className="flex items-center gap-2 text-sm">
              <svg
                className="w-4 h-4 text-gray-400 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"
                />
              </svg>
              <div className="min-w-0">
                <p className="text-xs text-gray-500">PRN</p>
                <p className="text-sm font-semibold text-gray-900 truncate">
                  {event.organizerPrn}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Additional Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-3">
          {event.lookingForSponsorship && event.targetAmount && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-yellow-600" />
                  <span className="text-xs font-semibold text-yellow-800">
                    Sponsorship
                  </span>
                </div>
                {editingEvent === event.id && showActions && (
                  <button
                    onClick={() => handleSaveEdit(event.id)}
                    className="px-2 py-0.5 bg-green-600 text-white rounded text-xs font-medium hover:bg-green-700"
                  >
                    Save
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">Target:</span>
                  {editingEvent === event.id && showActions ? (
                    <input
                      type="number"
                      value={editForm.targetAmount || ""}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          targetAmount: e.target.value,
                        })
                      }
                      className="w-24 px-2 py-1 border border-gray-300 rounded text-xs"
                      placeholder="Amount"
                      min="0"
                      step="0.01"
                    />
                  ) : (
                    <span className="font-semibold text-gray-900">
                      ₹{event.targetAmount.toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">Raised:</span>
                  <span className="font-semibold text-green-700">
                    ₹{(event.totalFundsRaised || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                {event.targetAmount && (
                  <div className="mt-2">
                    <div className="w-full bg-yellow-200 rounded-full h-1.5">
                      <div
                        className="bg-yellow-600 h-1.5 rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            ((event.totalFundsRaised || 0) /
                              event.targetAmount) *
                              100,
                            100
                          )}%`,
                        }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-600 mt-1 text-center">
                      {Math.round(
                        ((event.totalFundsRaised || 0) / event.targetAmount) *
                          100
                      )}
                      %
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {event.lookingForJudges && event.judgesNeeded && (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-semibold text-purple-800">
                    Judges
                  </span>
                </div>
                {editingEvent === event.id && showActions && (
                  <button
                    onClick={() => handleSaveEdit(event.id)}
                    className="px-2 py-0.5 bg-green-600 text-white rounded text-xs font-medium hover:bg-green-700"
                  >
                    Save
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">Needed:</span>
                  {editingEvent === event.id && showActions ? (
                    <input
                      type="number"
                      value={editForm.judgesNeeded || ""}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          judgesNeeded: e.target.value,
                        })
                      }
                      className="w-16 px-2 py-1 border border-gray-300 rounded text-xs"
                      placeholder="Count"
                      min="1"
                    />
                  ) : (
                    <span className="font-semibold text-gray-900">
                      {event.judgesNeeded}
                    </span>
                  )}
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">Applied:</span>
                  <span className="font-semibold text-purple-700">
                    {event.judges?.length || 0}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">Accepted:</span>
                  <span className="font-semibold text-green-700">
                    {event.judges?.filter((j) => j.status === "accepted")
                      .length || 0}
                  </span>
                </div>
              </div>
            </div>
          )}

          {(event.eventType === "general" || event.maxAttendees) && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-semibold text-blue-800">
                    Attendees
                  </span>
                </div>
                {editingEvent === event.id && showActions && (
                  <button
                    onClick={() => handleSaveEdit(event.id)}
                    className="px-2 py-0.5 bg-green-600 text-white rounded text-xs font-medium hover:bg-green-700"
                  >
                    Save
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-600">Max:</span>
                  {editingEvent === event.id && showActions ? (
                    <input
                      type="number"
                      value={editForm.maxAttendees || ""}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          maxAttendees: e.target.value,
                        })
                      }
                      className="w-16 px-2 py-1 border border-gray-300 rounded text-xs"
                      placeholder="Count"
                      min="1"
                    />
                  ) : (
                    <span className="font-semibold text-gray-900">
                      {event.maxAttendees ? event.maxAttendees : "Unlimited"}
                    </span>
                  )}
                </div>
                {event.registeredAttendees && (
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-600">Registered:</span>
                    <span className="font-semibold text-blue-700">
                      {event.registeredAttendees.length}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        {showActions && (
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
            {event.approvalStatus === "pending" ? (
              <>
                {editingEvent === event.id ? (
                  <>
                    <button
                      onClick={handleCancelEdit}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleSaveEdit(event.id)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                      Save
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleEditEvent(event)}
                      className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                        />
                      </svg>
                      Edit
                    </button>
                    <button
                      onClick={() => handleRejectEvent(event.id)}
                      className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
                    >
                      <X className="w-4 h-4" />
                      Reject
                    </button>
                    <button
                      onClick={() => handleApproveEvent(event.id)}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                      Approve
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setSelectedEventForDetails(event);
                    setShowEventDetailsModal(true);
                  }}
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
                >
                  View Details
                </button>
              </>
            )}
          </div>
        )}
        {!showActions && (
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
            <button
              onClick={() => {
                setSelectedEventForDetails(event);
                setShowEventDetailsModal(true);
              }}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all duration-200 font-medium text-xs shadow-sm hover:shadow-md flex items-center gap-1.5"
            >
              View Details
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // Use dashboardStats for dashboard section, otherwise use filtered users for other sections
  const stats =
    activeSection === "dashboard"
      ? dashboardStats
      : {
          totalUsers: users.length,
          students: users.filter((u) => u.role === "student").length,
          alumni: users.filter((u) => u.role === "alumni").length,
          staff: users.filter((u) => u.role === "staff").length,
          admins: users.filter((u) => u.role === "admin").length,
          recruiters: users.filter((u) => u.role === "recruiter").length,
          employers: users.filter((u) => u.role === "employer").length,
          newUsersToday: users.filter((u) => {
            const userDate = new Date(u.createdAt);
            const today = new Date();
            return userDate.toDateString() === today.toDateString();
          }).length,
        };

  if (loading && !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminSidebar
        isOpen={sidebarOpen}
        isCollapsed={sidebarCollapsed}
        onClose={() => setSidebarOpen(false)}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        currentUser={currentUser}
        onLogout={handleLogout}
        getInitials={getInitials}
      />

      {/* Main Content */}
      <div
        className={`transition-all duration-300 ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <AdminHeader
          onMenuClick={() => setSidebarOpen(true)}
          title={getSectionTitle()}
        />

        {/* Content Area */}
        <main className="p-4 lg:p-6">
          {activeSection === "dashboard" &&
            (statsLoading ? (
              <div className="flex items-center justify-center h-64">
                <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
                <p className="ml-3 text-gray-600">
                  Loading dashboard statistics...
                </p>
              </div>
            ) : (
              <DashboardContent stats={stats} />
            ))}

          {activeSection === "analytics" && <AnalyticsContent />}

          {activeSection === "analytics-alumni-locator" && (
            <AlumniLocatorContent />
          )}

          {activeSection === "analytics-role-based-alumni" && (
            <RoleBasedAlumniContent />
          )}

          {activeSection === "analytics-department-placement" && (
            <DepartmentPlacementContent />
          )}

          {activeSection === "analytics-active-platform" && (
            <ActivePlatformContent />
          )}

          {activeSection === "analytics-campaign" && (
            <CampaignAnalyticsContent />
          )}

          {(activeSection === "users" ||
            activeSection === "users-students" ||
            activeSection === "users-alumni" ||
            activeSection === "users-staff" ||
            activeSection === "users-recruiters" ||
            activeSection === "users-employers") && (
            <UsersTable
              users={filteredUsers}
              loading={loading}
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              getInitials={getInitials}
              activeSection={activeSection}
              onRevokeStaff={
                activeSection === "users-staff" ? handleRevokeStaff : undefined
              }
              onRestoreStaff={
                activeSection === "users-staff" ? handleRestoreStaff : undefined
              }
              onDeleteStaff={
                activeSection === "users-staff" ? handleDeleteStaff : undefined
              }
            />
          )}

          {activeSection === "add-staff" && <AddStaffContent />}

          {activeSection === "add-recruiters" && <AddRecruitersContent />}

          {activeSection === "institute-details" && <InstituteDetailsContent />}

          {activeSection === "event-approvals" && (
            <div className="space-y-6">
              {/* Header */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-orange-600" />
                      Event Management
                    </h2>
                    <p className="text-xs text-gray-600 mt-1">
                      Manage all events: review pending requests, view approved
                      events, and access comprehensive event details.
                    </p>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-1">
                <div className="flex gap-2">
                  <button
                    onClick={() => setEventManagementTab("pending")}
                    className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-colors relative ${
                      eventManagementTab === "pending"
                        ? "bg-orange-50 text-orange-600"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                    }`}
                  >
                    Pending Requests
                    {pendingEvents.length > 0 && (
                      <span className="ml-2 px-2 py-0.5 bg-yellow-600 text-white rounded-full text-xs">
                        {pendingEvents.length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setEventManagementTab("approved")}
                    className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-colors ${
                      eventManagementTab === "approved"
                        ? "bg-green-50 text-green-600"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                    }`}
                  >
                    Approved Events
                    {approvedEvents.length > 0 && (
                      <span className="ml-2 px-2 py-0.5 bg-green-600 text-white rounded-full text-xs">
                        {approvedEvents.length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setEventManagementTab("all")}
                    className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-colors ${
                      eventManagementTab === "all"
                        ? "bg-orange-50 text-orange-600"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                    }`}
                  >
                    All Events
                    {allEvents.length > 0 && (
                      <span className="ml-2 px-2 py-0.5 bg-orange-600 text-white rounded-full text-xs">
                        {allEvents.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Tab Content */}
              {eventsLoading ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
                  <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
                    <p className="mt-4 text-gray-600 font-medium">
                      Loading events...
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Pending Requests Tab */}
                  {eventManagementTab === "pending" && (
                    <div className="space-y-4">
                      {pendingEvents.length === 0 ? (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
                          <div className="text-center">
                            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                              <svg
                                className="w-10 h-10 text-green-600"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                              </svg>
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 mb-2">
                              All caught up!
                            </h3>
                            <p className="text-gray-600">
                              There are no pending event approvals at the
                              moment.
                            </p>
                          </div>
                        </div>
                      ) : (
                        pendingEvents.map((event) =>
                          renderEventCard(event, true)
                        )
                      )}
                    </div>
                  )}

                  {/* Approved Events Tab */}
                  {eventManagementTab === "approved" && (
                    <div className="space-y-4">
                      {approvedEvents.length === 0 ? (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
                          <div className="text-center">
                            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                              <Calendar className="w-10 h-10 text-gray-400" />
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 mb-2">
                              No approved events
                            </h3>
                            <p className="text-gray-600">
                              There are no approved events at the moment.
                            </p>
                          </div>
                        </div>
                      ) : (
                        approvedEvents.map((event) =>
                          renderEventCard(event, false)
                        )
                      )}
                    </div>
                  )}

                  {/* All Events Tab */}
                  {eventManagementTab === "all" && (
                    <div className="space-y-4">
                      {allEvents.length === 0 ? (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
                          <div className="text-center">
                            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                              <Calendar className="w-10 h-10 text-gray-400" />
                            </div>
                            <h3 className="text-xl font-semibold text-gray-900 mb-2">
                              No events found
                            </h3>
                            <p className="text-gray-600">
                              There are no events in the system.
                            </p>
                          </div>
                        </div>
                      ) : (
                        allEvents.map((event) => renderEventCard(event, false))
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Event Details Modal */}
              {showEventDetailsModal && selectedEventForDetails && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                  <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                    <div className="p-6 border-b border-gray-200">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold text-gray-900">
                          {selectedEventForDetails.title}
                        </h3>
                        <button
                          onClick={() => {
                            setShowEventDetailsModal(false);
                            setSelectedEventForDetails(null);
                          }}
                          className="text-gray-400 hover:text-gray-600"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                    <div className="p-6 space-y-6">
                      {selectedEventForDetails.imageUrl && (
                        <div className="h-64 bg-gradient-to-r from-orange-500 to-amber-600 rounded-lg overflow-hidden">
                          <img
                            src={selectedEventForDetails.imageUrl}
                            alt={selectedEventForDetails.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div>
                        <h4 className="text-sm font-semibold text-gray-700 mb-2">
                          Description
                        </h4>
                        <p className="text-sm text-gray-600 whitespace-pre-line">
                          {selectedEventForDetails.description}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">
                            Date & Time
                          </h4>
                          <div className="space-y-1 text-sm text-gray-600">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4" />
                              <span>
                                {formatEventDate(selectedEventForDetails.date)}
                              </span>
                            </div>
                            {selectedEventForDetails.time && (
                              <div className="flex items-center gap-2">
                                <Clock className="w-4 h-4" />
                                <span>{selectedEventForDetails.time}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">
                            Location
                          </h4>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <MapPin className="w-4 h-4" />
                            <span>{selectedEventForDetails.location}</span>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">
                            Organizer
                          </h4>
                          <div className="text-sm text-gray-600">
                            <p className="font-medium">
                              {selectedEventForDetails.organizer}
                            </p>
                            {selectedEventForDetails.organizerPrn && (
                              <p className="text-xs text-gray-500 mt-1">
                                PRN: {selectedEventForDetails.organizerPrn}
                              </p>
                            )}
                            {selectedEventForDetails.organizerEmail && (
                              <p className="text-xs text-gray-500 mt-1">
                                {selectedEventForDetails.organizerEmail}
                              </p>
                            )}
                          </div>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">
                            Event Type
                          </h4>
                          <div className="text-sm text-gray-600">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                selectedEventForDetails.eventType ===
                                "sponsorship"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : selectedEventForDetails.eventType ===
                                    "judges"
                                  ? "bg-purple-100 text-purple-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {selectedEventForDetails.eventType ===
                              "sponsorship"
                                ? "Seeking Sponsorship"
                                : selectedEventForDetails.eventType === "judges"
                                ? "Seeking Judges"
                                : "General Event"}
                            </span>
                            {selectedEventForDetails.category && (
                              <span className="ml-2 px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                                {selectedEventForDetails.category}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {selectedEventForDetails.lookingForSponsorship &&
                        selectedEventForDetails.targetAmount && (
                          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                            <h4 className="text-sm font-semibold text-yellow-800 mb-3 flex items-center gap-2">
                              <DollarSign className="w-5 h-5" />
                              Sponsorship Status
                            </h4>
                            <div className="space-y-2 text-sm">
                              <div className="flex justify-between">
                                <span className="text-gray-700">
                                  Target Amount:
                                </span>
                                <span className="font-semibold text-gray-900">
                                  ₹
                                  {selectedEventForDetails.targetAmount.toLocaleString(
                                    "en-IN"
                                  )}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-700">
                                  Funds Raised:
                                </span>
                                <span className="font-semibold text-green-700">
                                  ₹
                                  {(
                                    selectedEventForDetails.totalFundsRaised ||
                                    0
                                  ).toLocaleString("en-IN")}
                                </span>
                              </div>
                              {selectedEventForDetails.targetAmount && (
                                <>
                                  <div className="w-full bg-yellow-200 rounded-full h-3 mt-2">
                                    <div
                                      className="bg-yellow-600 h-3 rounded-full transition-all"
                                      style={{
                                        width: `${Math.min(
                                          ((selectedEventForDetails.totalFundsRaised ||
                                            0) /
                                            selectedEventForDetails.targetAmount) *
                                            100,
                                          100
                                        )}%`,
                                      }}
                                    ></div>
                                  </div>
                                  <div className="text-xs text-gray-600 text-center">
                                    {Math.round(
                                      ((selectedEventForDetails.totalFundsRaised ||
                                        0) /
                                        selectedEventForDetails.targetAmount) *
                                        100
                                    )}
                                    % of target reached
                                  </div>
                                </>
                              )}
                            </div>
                            {selectedEventForDetails.sponsors &&
                              selectedEventForDetails.sponsors.length > 0 && (
                                <div className="mt-4 pt-4 border-t border-yellow-200">
                                  <h5 className="text-xs font-semibold text-gray-700 mb-2">
                                    Sponsors & Donors (
                                    {selectedEventForDetails.sponsors.length})
                                  </h5>
                                  <div className="space-y-2 max-h-60 overflow-y-auto">
                                    {selectedEventForDetails.sponsors
                                      .sort(
                                        (
                                          a: { amount: number },
                                          b: { amount: number }
                                        ) => b.amount - a.amount
                                      )
                                      .map(
                                        (
                                          sponsor: {
                                            sponsorId: string;
                                            sponsorPrn: string;
                                            sponsorName: string;
                                            sponsorImage?: string;
                                            sponsorRole?: "admin" | "alumni";
                                            amount: number;
                                            donatedAt: Timestamp | Date;
                                          },
                                          index: number
                                        ) => (
                                          <div
                                            key={index}
                                            className="flex items-center justify-between p-2 bg-white rounded border border-gray-200"
                                          >
                                            <div className="flex items-center gap-2">
                                              {sponsor.sponsorImage ? (
                                                <img
                                                  src={sponsor.sponsorImage}
                                                  alt={sponsor.sponsorName}
                                                  className="w-8 h-8 rounded-full object-cover"
                                                />
                                              ) : (
                                                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center">
                                                  <span className="text-xs font-semibold text-orange-600">
                                                    {sponsor.sponsorName
                                                      .split(" ")
                                                      .map((n: string) => n[0])
                                                      .join("")
                                                      .toUpperCase()
                                                      .slice(0, 2)}
                                                  </span>
                                                </div>
                                              )}
                                              <div className="flex flex-col">
                                                <span className="text-sm text-gray-700 font-medium">
                                                  {sponsor.sponsorName}
                                                </span>
                                                {sponsor.sponsorRole && (
                                                  <span className="text-xs text-gray-500">
                                                    {sponsor.sponsorRole ===
                                                    "admin"
                                                      ? "Admin"
                                                      : "Alumni"}
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                            <span className="text-sm font-semibold text-green-700">
                                              ₹
                                              {sponsor.amount.toLocaleString(
                                                "en-IN"
                                              )}
                                            </span>
                                          </div>
                                        )
                                      )}
                                  </div>
                                </div>
                              )}
                          </div>
                        )}

                      {selectedEventForDetails.lookingForJudges && (
                        <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
                          <h4 className="text-sm font-semibold text-purple-800 mb-3 flex items-center gap-2">
                            <Award className="w-5 h-5" />
                            Judges Status
                          </h4>
                          <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-gray-700">
                                Judges Needed:
                              </span>
                              <span className="font-semibold text-gray-900">
                                {selectedEventForDetails.judgesNeeded || 0}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-gray-700">Applied:</span>
                              <span className="font-semibold text-purple-700">
                                {selectedEventForDetails.judges?.length || 0}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-gray-700">Accepted:</span>
                              <span className="font-semibold text-green-700">
                                {selectedEventForDetails.judges?.filter(
                                  (j) => j.status === "accepted"
                                ).length || 0}
                              </span>
                            </div>
                          </div>
                          {selectedEventForDetails.judges &&
                            selectedEventForDetails.judges.length > 0 && (
                              <div className="mt-4 pt-4 border-t border-purple-200">
                                <h5 className="text-xs font-semibold text-gray-700 mb-2">
                                  Judges (
                                  {selectedEventForDetails.judges.length})
                                </h5>
                                <div className="space-y-2 max-h-60 overflow-y-auto">
                                  {selectedEventForDetails.judges.map(
                                    (judge, index: number) => (
                                      <div
                                        key={index}
                                        className="flex items-center justify-between p-2 bg-white rounded border border-gray-200"
                                      >
                                        <div className="flex items-center gap-2">
                                          {judge.judgeImage ? (
                                            <img
                                              src={judge.judgeImage}
                                              alt={judge.judgeName}
                                              className="w-8 h-8 rounded-full object-cover"
                                            />
                                          ) : (
                                            <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">
                                              <span className="text-xs font-semibold text-purple-600">
                                                {judge.judgeName
                                                  .split(" ")
                                                  .map((n: string) => n[0])
                                                  .join("")
                                                  .toUpperCase()
                                                  .slice(0, 2)}
                                              </span>
                                            </div>
                                          )}
                                          <div className="flex flex-col">
                                            <span className="text-sm text-gray-700 font-medium">
                                              {judge.judgeName}
                                            </span>
                                            {judge.judgeRole && (
                                              <span className="text-xs text-gray-500">
                                                {judge.judgeRole === "admin"
                                                  ? "Admin"
                                                  : "Alumni"}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <span
                                          className={`text-xs px-2 py-1 rounded-full font-semibold ${
                                            judge.status === "accepted"
                                              ? "bg-green-100 text-green-700"
                                              : judge.status === "rejected"
                                              ? "bg-red-100 text-red-700"
                                              : "bg-yellow-100 text-yellow-700"
                                          }`}
                                        >
                                          {judge.status || "pending"}
                                        </span>
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            )}
                        </div>
                      )}

                      {selectedEventForDetails.eventType === "general" &&
                        selectedEventForDetails.registeredAttendees &&
                        selectedEventForDetails.registeredAttendees.length >
                          0 && (
                          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                            <h4 className="text-sm font-semibold text-blue-800 mb-3 flex items-center gap-2">
                              <Users className="w-5 h-5" />
                              Registered Attendees (
                              {
                                selectedEventForDetails.registeredAttendees
                                  .length
                              }
                              {selectedEventForDetails.maxAttendees
                                ? ` / ${selectedEventForDetails.maxAttendees}`
                                : ""}
                              )
                            </h4>
                            <div className="space-y-2 max-h-60 overflow-y-auto">
                              {selectedEventForDetails.registeredAttendees.map(
                                (attendee, index: number) => (
                                  <div
                                    key={index}
                                    className="flex items-center gap-2 p-2 bg-white rounded border border-gray-200"
                                  >
                                    {attendee.attendeeImage ? (
                                      <img
                                        src={attendee.attendeeImage}
                                        alt={attendee.attendeeName}
                                        className="w-8 h-8 rounded-full object-cover"
                                      />
                                    ) : (
                                      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                                        <span className="text-xs font-semibold text-blue-600">
                                          {attendee.attendeeName
                                            .split(" ")
                                            .map((n: string) => n[0])
                                            .join("")
                                            .toUpperCase()
                                            .slice(0, 2)}
                                        </span>
                                      </div>
                                    )}
                                    <span className="text-sm text-gray-700 font-medium">
                                      {attendee.attendeeName}
                                    </span>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}

                      <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                        <div className="text-sm text-gray-600">
                          <span className="font-medium">Created on:</span>{" "}
                          {selectedEventForDetails.createdAt instanceof
                          Timestamp
                            ? formatEventDate(selectedEventForDetails.createdAt)
                            : formatEventDate(
                                new Date(selectedEventForDetails.createdAt)
                              )}
                        </div>
                        {selectedEventForDetails.approvalStatus && (
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              selectedEventForDetails.approvalStatus ===
                              "approved"
                                ? "bg-green-100 text-green-700"
                                : selectedEventForDetails.approvalStatus ===
                                  "rejected"
                                ? "bg-red-100 text-red-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            {selectedEventForDetails.approvalStatus.toUpperCase()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeSection === "latest-updates" && (
            <div className="space-y-6">
              {/* Header */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                      <Bell className="w-5 h-5 text-orange-600" />
                      Latest Updates Management
                    </h2>
                    <p className="text-xs text-gray-600 mt-1">
                      Create and manage college updates, announcements,
                      achievements, and events.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setShowUpdateForm(true);
                      setEditingUpdate(null);
                      setUpdateForm({
                        title: "",
                        content: "",
                        category: "College Activities",
                        priority: "medium",
                        imageUrl: "",
                        tags: "",
                      });
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    Create Update
                  </button>
                </div>
              </div>

              {/* Updates List */}
              {updatesLoading ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
                  <div className="text-center">
                    <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
                    <p className="mt-4 text-gray-600 font-medium">
                      Loading updates...
                    </p>
                  </div>
                </div>
              ) : updates.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
                  <div className="text-center">
                    <Bell className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">
                      No updates yet
                    </h3>
                    <p className="text-gray-600 mb-4">
                      Create your first update to share with the community.
                    </p>
                    <button
                      onClick={() => {
                        setShowUpdateForm(true);
                        setEditingUpdate(null);
                        setUpdateForm({
                          title: "",
                          content: "",
                          category: "College Activities",
                          priority: "medium",
                          imageUrl: "",
                          tags: "",
                        });
                      }}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                    >
                      Create Update
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {updates.map((update) => (
                    <div
                      key={update.id}
                      className="bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow"
                    >
                      <div className="p-4">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                                {update.category}
                              </span>
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-medium ${
                                  update.priority === "high"
                                    ? "bg-red-100 text-red-700"
                                    : update.priority === "medium"
                                    ? "bg-yellow-100 text-yellow-700"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {(update.priority || "medium")
                                  .charAt(0)
                                  .toUpperCase() +
                                  (update.priority || "medium").slice(1)}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 mb-1">
                              {update.title}
                            </h3>
                            <p className="text-sm text-gray-600 line-clamp-2 mb-2">
                              {update.content}
                            </p>
                            <div className="text-xs text-gray-500">
                              Created: {formatEventDate(update.createdAt)}
                              {update.updatedAt &&
                                update.updatedAt !== update.createdAt && (
                                  <span className="ml-2">
                                    • Updated:{" "}
                                    {formatEventDate(update.updatedAt)}
                                  </span>
                                )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
                          <button
                            onClick={() => {
                              setEditingUpdate(update.id);
                              setUpdateForm({
                                title: update.title,
                                content: update.content,
                                category: update.category,
                                priority: update.priority || "medium",
                                imageUrl: update.imageUrl || "",
                                tags: update.tags?.join(", ") || "",
                              });
                              setShowUpdateForm(true);
                            }}
                            className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-xs font-medium"
                          >
                            Edit
                          </button>
                          <button
                            onClick={async () => {
                              if (
                                confirm(
                                  "Are you sure you want to delete this update?"
                                )
                              ) {
                                try {
                                  await deleteDoc(
                                    doc(db, "updates", update.id)
                                  );
                                  setUpdates(
                                    updates.filter((u) => u.id !== update.id)
                                  );
                                } catch (error) {
                                  console.error(
                                    "Error deleting update:",
                                    error
                                  );
                                  alert("Failed to delete update");
                                }
                              }
                            }}
                            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-xs font-medium flex items-center gap-1"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Create/Edit Update Modal */}
              {showUpdateForm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                  <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                    <div className="p-6 border-b border-gray-200">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                          <Bell className="w-5 h-5 text-orange-600" />
                          {editingUpdate ? "Edit Update" : "Create Update"}
                        </h3>
                        <button
                          onClick={() => {
                            setShowUpdateForm(false);
                            setEditingUpdate(null);
                            setUpdateForm({
                              title: "",
                              content: "",
                              category: "College Activities",
                              priority: "medium",
                              imageUrl: "",
                              tags: "",
                            });
                          }}
                          className="text-gray-400 hover:text-gray-600"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!currentUser) return;

                        try {
                          const updateData = {
                            title: updateForm.title.trim(),
                            content: updateForm.content.trim(),
                            category: updateForm.category,
                            priority: updateForm.priority,
                            author: currentUser.fullName || "Admin",
                            authorId: currentUser.uid,
                            createdAt: editingUpdate
                              ? updates.find((u) => u.id === editingUpdate)
                                  ?.createdAt || Timestamp.now()
                              : Timestamp.now(),
                            updatedAt: Timestamp.now(),
                            imageUrl: updateForm.imageUrl.trim() || null,
                            tags: updateForm.tags
                              .split(",")
                              .map((t) => t.trim())
                              .filter((t) => t.length > 0),
                          };

                          if (editingUpdate) {
                            await updateDoc(
                              doc(db, "updates", editingUpdate),
                              updateData
                            );
                          } else {
                            await addDoc(collection(db, "updates"), updateData);
                          }

                          setShowUpdateForm(false);
                          setEditingUpdate(null);
                          setUpdateForm({
                            title: "",
                            content: "",
                            category: "College Activities",
                            priority: "medium",
                            imageUrl: "",
                            tags: "",
                          });
                          fetchUpdates();
                          alert(
                            editingUpdate
                              ? "Update updated successfully!"
                              : "Update created successfully!"
                          );
                        } catch (error) {
                          console.error("Error saving update:", error);
                          alert("Failed to save update. Please try again.");
                        }
                      }}
                      className="p-6 space-y-4"
                    >
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Title <span className="text-orange-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={updateForm.title}
                          onChange={(e) =>
                            setUpdateForm({
                              ...updateForm,
                              title: e.target.value,
                            })
                          }
                          className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                          placeholder="e.g., Annual Alumni Gathering 2024"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Content <span className="text-orange-500">*</span>
                        </label>
                        <textarea
                          required
                          value={updateForm.content}
                          onChange={(e) =>
                            setUpdateForm({
                              ...updateForm,
                              content: e.target.value,
                            })
                          }
                          rows={8}
                          className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-all resize-none"
                          placeholder="Write the update content here..."
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="relative">
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Category <span className="text-orange-500">*</span>
                          </label>
                          <div className="relative group">
                            <select
                              required
                              value={updateForm.category}
                              onChange={(e) =>
                                setUpdateForm({
                                  ...updateForm,
                                  category: e.target.value,
                                })
                              }
                              className="w-full px-4 py-2 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-all appearance-none bg-white"
                            >
                              <option value="College Activities">
                                College Activities
                              </option>
                              <option value="Alumni Gathering">
                                Alumni Gathering
                              </option>
                              <option value="Upcoming Events">
                                Upcoming Events
                              </option>
                              <option value="Achievements">Achievements</option>
                              <option value="Announcements">
                                Announcements
                              </option>
                              <option value="News">News</option>
                              <option value="General">General</option>
                            </select>
                            <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none">
                              <svg
                                className="w-5 h-5 text-gray-500"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2.5}
                                  d="M19 9l-7 7-7-7"
                                />
                              </svg>
                            </div>
                          </div>
                        </div>
                        <div className="relative">
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Priority <span className="text-orange-500">*</span>
                          </label>
                          <div className="relative group">
                            <select
                              required
                              value={updateForm.priority}
                              onChange={(e) =>
                                setUpdateForm({
                                  ...updateForm,
                                  priority: e.target.value as
                                    | "high"
                                    | "medium"
                                    | "low",
                                })
                              }
                              className="w-full px-4 py-2 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-all appearance-none bg-white"
                            >
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                            <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none">
                              <svg
                                className="w-5 h-5 text-gray-500"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2.5}
                                  d="M19 9l-7 7-7-7"
                                />
                              </svg>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Image URL
                        </label>
                        <input
                          type="url"
                          value={updateForm.imageUrl}
                          onChange={(e) =>
                            setUpdateForm({
                              ...updateForm,
                              imageUrl: e.target.value,
                            })
                          }
                          className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                          placeholder="https://..."
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Tags (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={updateForm.tags}
                          onChange={(e) =>
                            setUpdateForm({
                              ...updateForm,
                              tags: e.target.value,
                            })
                          }
                          className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                          placeholder="e.g., alumni, event, achievement"
                        />
                      </div>
                      <div className="flex gap-3 pt-4 border-t border-gray-200">
                        <button
                          type="button"
                          onClick={() => {
                            setShowUpdateForm(false);
                            setEditingUpdate(null);
                            setUpdateForm({
                              title: "",
                              content: "",
                              category: "College Activities",
                              priority: "medium",
                              imageUrl: "",
                              tags: "",
                            });
                          }}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
                        >
                          {editingUpdate ? "Update" : "Create"}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeSection === "funding-campaign" && <FundingCampaignContent />}

          {activeSection === "newsletters" && <NewsletterContent />}

          {activeSection === "settings" && <SettingsContent />}
        </main>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
