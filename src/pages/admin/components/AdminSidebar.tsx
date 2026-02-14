import {
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  DollarSign,
  GraduationCap,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

interface AdminSidebarProps {
  isOpen: boolean;
  isCollapsed: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser: {
    fullName?: string;
    email?: string;
  } | null;
  onLogout: () => void;
  getInitials: (name: string) => string;
}

interface NavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subsections?: Array<{
    id: string;
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
  }>;
}

const AdminSidebar = ({
  isOpen,
  isCollapsed,
  onClose,
  onToggleCollapse,
  activeSection,
  onSectionChange,
  currentUser,
  onLogout,
  getInitials,
}: AdminSidebarProps) => {
  const navSections: NavSection[] = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
    },
    {
      id: "analytics",
      label: "Analytics",
      icon: BarChart3,
      subsections: [
        {
          id: "analytics-alumni-locator",
          label: "Alumni Locator",
          icon: MapPin,
        },
        {
          id: "analytics-department-placement",
          label: "Department Wise Placement",
          icon: Briefcase,
        },
        {
          id: "analytics-active-platform",
          label: "Active on Platform",
          icon: TrendingUp,
        },
        {
          id: "analytics-campaign",
          label: "Campaign Analytics",
          icon: DollarSign,
        },
      ],
    },
    {
      id: "users",
      label: "Users",
      icon: Users,
      subsections: [
        {
          id: "users-students",
          label: "Students",
          icon: GraduationCap,
        },
        {
          id: "users-alumni",
          label: "Alumni",
          icon: Award,
        },
        {
          id: "users-staff",
          label: "Staff",
          icon: UserCheck,
        },
      ],
    },
    {
      id: "logins",
      label: "Logins",
      icon: LogIn,
      subsections: [
        {
          id: "add-staff",
          label: "Add Staff",
          icon: UserPlus,
        },
      ],
    },
    {
      id: "institute-details",
      label: "Institute Details",
      icon: Building2,
    },
    {
      id: "event-approvals",
      label: "Event Management",
      icon: Calendar,
    },
    {
      id: "latest-updates",
      label: "Latest Updates",
      icon: Bell,
    },
    {
      id: "funding-campaign",
      label: "Funding Campaign",
      icon: DollarSign,
    },
    {
      id: "newsletters",
      label: "Newsletters",
      icon: Mail,
    },
  ];

  // Track which sections are expanded
  // Auto-expand sections that have active subsections
  const getInitialExpandedSections = () => {
    const expanded = new Set<string>(["users"]); // Users section expanded by default
    navSections.forEach((section) => {
      if (section.subsections?.some((sub) => sub.id === activeSection)) {
        expanded.add(section.id);
      }
    });
    return expanded;
  };

  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    getInitialExpandedSections()
  );

  // Auto-expand section when a subsection becomes active
  useEffect(() => {
    navSections.forEach((section) => {
      if (section.subsections?.some((sub) => sub.id === activeSection)) {
        setExpandedSections((prev) => {
          const newSet = new Set(prev);
          newSet.add(section.id);
          return newSet;
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  const toggleSection = (sectionId: string) => {
    if (isCollapsed) return;
    setExpandedSections((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(sectionId)) {
        newSet.delete(sectionId);
      } else {
        newSet.add(sectionId);
      }
      return newSet;
    });
  };

  const handleSectionClick = (sectionId: string, subsectionId?: string) => {
    const targetId = subsectionId || sectionId;
    onSectionChange(targetId);
    if (subsectionId && !isCollapsed) {
      const parentSection = navSections.find((s) =>
        s.subsections?.some((sub) => sub.id === subsectionId)
      );
      if (parentSection && !expandedSections.has(parentSection.id)) {
        setExpandedSections((prev) => new Set(prev).add(parentSection.id));
      }
    }
    onClose();
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden transition-opacity"
          onClick={onClose}
        ></div>
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full bg-white border-r border-gray-200 z-50 transform transition-all duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 ${isCollapsed ? "w-20" : "w-64"}`}
      >
        <div className="flex flex-col h-full">
          {/* Logo Section */}
          <div className="flex items-center justify-between p-3 lg:p-4 border-b border-gray-200 h-[60px]">
            {!isCollapsed && (
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-red-600 rounded flex items-center justify-center flex-shrink-0 shadow-sm">
                  <span className="text-white font-bold text-lg">A</span>
                </div>
                <div>
                  <h1 className="text-base font-bold text-gray-900">
                    Allumino
                  </h1>
                  <p className="text-xs text-gray-500">Admin Panel</p>
                </div>
              </div>
            )}
            {isCollapsed && (
              <div className="w-8 h-8 bg-gradient-to-br from-orange-500 to-red-600 rounded flex items-center justify-center mx-auto shadow-sm">
                <span className="text-white font-bold text-lg">A</span>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <button
                onClick={onToggleCollapse}
                className="hidden lg:flex items-center justify-center w-7 h-7 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4 transition-transform" />
                ) : (
                  <PanelLeftClose className="w-4 h-4 transition-transform" />
                )}
              </button>
              <button
                onClick={onClose}
                className="lg:hidden text-gray-500 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-4 overflow-y-auto">
            {navSections.map((section) => {
              const Icon = section.icon;
              const hasSubsections =
                section.subsections && section.subsections.length > 0;
              const isExpanded = expandedSections.has(section.id);
              const isSectionActive = activeSection === section.id;
              const isSubsectionActive = section.subsections?.some(
                (sub) => sub.id === activeSection
              );

              return (
                <div key={section.id} className="space-y-2">
                  {/* Section Name - Left Aligned */}
                  {!isCollapsed && (
                    <div className="flex items-center gap-2 px-2">
                      <Icon className="w-4 h-4 text-gray-500 flex-shrink-0" />
                      <button
                        onClick={() => {
                          if (hasSubsections) {
                            toggleSection(section.id);
                          } else {
                            handleSectionClick(section.id);
                          }
                        }}
                        className={`text-left text-xs font-semibold uppercase tracking-wider transition-colors ${
                          isSectionActive || isSubsectionActive
                            ? "text-orange-600"
                            : "text-gray-500 hover:text-gray-700"
                        }`}
                      >
                        {section.label}
                      </button>
                    </div>
                  )}

                  {/* Menu Items Below Section Name */}
                  {!isCollapsed ? (
                    <div className="space-y-1">
                      {hasSubsections ? (
                        isExpanded && (
                          <>
                            {section.subsections?.map((subsection) => {
                              const SubIcon = subsection.icon || Icon;
                              const isActive = activeSection === subsection.id;

                              return (
                                <button
                                  key={subsection.id}
                                  onClick={() =>
                                    handleSectionClick(
                                      section.id,
                                      subsection.id
                                    )
                                  }
                                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all text-left ${
                                    isActive
                                      ? "bg-orange-50 text-orange-600 font-semibold shadow-sm"
                                      : "text-gray-700 hover:bg-gray-50"
                                  }`}
                                >
                                  <SubIcon
                                    className={`w-5 h-5 flex-shrink-0 ${
                                      isActive
                                        ? "text-orange-600"
                                        : "text-gray-500"
                                    }`}
                                  />
                                  <span className="text-sm">
                                    {subsection.label}
                                  </span>
                                </button>
                              );
                            })}
                          </>
                        )
                      ) : (
                        <button
                          onClick={() => handleSectionClick(section.id)}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all text-left ${
                            isSectionActive
                              ? "bg-orange-50 text-orange-600 font-semibold shadow-sm"
                              : "text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          <Icon
                            className={`w-5 h-5 flex-shrink-0 ${
                              isSectionActive
                                ? "text-orange-600"
                                : "text-gray-500"
                            }`}
                          />
                          <span className="text-sm">{section.label}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    // Collapsed view - show icon only
                    <button
                      onClick={() => {
                        if (hasSubsections) {
                          toggleSection(section.id);
                        } else {
                          handleSectionClick(section.id);
                        }
                      }}
                      className={`w-full flex items-center justify-center p-3 rounded-lg transition-all ${
                        isSectionActive || isSubsectionActive
                          ? "bg-orange-50 text-orange-600"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                      title={section.label}
                    >
                      <Icon
                        className={`w-5 h-5 ${
                          isSectionActive || isSubsectionActive
                            ? "text-orange-600"
                            : "text-gray-600"
                        }`}
                      />
                    </button>
                  )}
                </div>
              );
            })}
          </nav>

          {/* User Info & Logout */}
          <div className="p-4 border-t border-gray-200">
            {!isCollapsed ? (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-600 flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-semibold text-sm">
                    {currentUser?.fullName
                      ? getInitials(currentUser.fullName)
                      : "A"}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {currentUser?.fullName || "Admin"}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {currentUser?.email || "admin@trinetraa.site"}
                  </p>
                </div>
                <button
                  onClick={onLogout}
                  className="flex items-center justify-center p-2 rounded-lg text-orange-600 hover:bg-orange-50 transition-colors flex-shrink-0"
                  title="Logout"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-600 flex items-center justify-center mx-auto">
                  <span className="text-white font-semibold text-sm">
                    {currentUser?.fullName
                      ? getInitials(currentUser.fullName)
                      : "A"}
                  </span>
                </div>
                <button
                  onClick={onLogout}
                  className="w-full flex items-center justify-center p-3 rounded-lg text-orange-600 hover:bg-orange-50 transition-colors"
                  title="Logout"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

export default AdminSidebar;