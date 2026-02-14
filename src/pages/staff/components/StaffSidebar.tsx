import { Briefcase, Database, FileText, GraduationCap, LayoutDashboard, LogOut, MapPin, PanelLeftClose, PanelLeftOpen, Rocket, School, Tag, User, Users, Wallet, X } from 'lucide-react';

import { useState } from 'react';

interface StaffSidebarProps {
  isOpen: boolean;
  isCollapsed: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser: {
    fullName?: string;
    email?: string;
    department?: string;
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

const StaffSidebar = ({
  isOpen,
  isCollapsed,
  onClose,
  onToggleCollapse,
  activeSection,
  onSectionChange,
  currentUser,
  onLogout,
  getInitials,
}: StaffSidebarProps) => {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['database-management', 'employment-details']));

  const navSections: NavSection[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'students',
      label: 'Students',
      icon: Users,
    },
    {
      id: 'alumni',
      label: 'Alumni',
      icon: GraduationCap,
    },
    {
      id: 'employment-details',
      label: 'Professional Details',
      icon: Briefcase,
      subsections: [
        { id: 'employment-type', label: 'Employment Type', icon: Tag },
        { id: 'startup-details', label: 'Start Up Details', icon: Rocket },
        { id: 'professional-details', label: 'Employment Details', icon: Briefcase },
        { id: 'self-employed', label: 'Self Employed', icon: User },
      ],
    },
    {
      id: 'database-management',
      label: 'Database Management',
      icon: Database,
      subsections: [
        { id: 'student-family-details', label: 'Student Family Details', icon: Users },
        { id: 'documents', label: 'Documents', icon: FileText },
        { id: 'bank-details', label: 'Bank Details', icon: Wallet },
        { id: 'file-management', label: 'File Management', icon: FileText },
        { id: 'admission-details', label: 'Admission Details', icon: FileText },
        { id: 'previous-schooling', label: 'Previous Schooling', icon: School },
        { id: 'academic-records', label: 'Academic Records', icon: GraduationCap },
        { id: 'alumni-location', label: 'Current Location of Alumni', icon: MapPin },
      ],
    },
  ];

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
      const parentSection = navSections.find((s) => s.subsections?.some((sub) => sub.id === subsectionId));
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
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo Section */}
          <div className="flex items-center justify-between p-3 lg:p-4 border-b border-gray-200 h-[60px]">
            {!isCollapsed && (
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-gradient-to-br from-orange-600 via-orange-700 to-amber-700 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold text-sm">A</span>
                </div>
                <div>
                  <h1 className="text-base font-bold text-gray-900">Allumino</h1>
                  <p className="text-xs text-gray-500">Staff Panel</p>
                </div>
              </div>
            )}
            {isCollapsed && (
              <div className="w-8 h-8 bg-gradient-to-br from-orange-600 via-orange-700 to-amber-700 rounded-lg flex items-center justify-center mx-auto">
                <span className="text-white font-bold text-sm">A</span>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <button
                onClick={onToggleCollapse}
                className="hidden lg:flex items-center justify-center w-7 h-7 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
                title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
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
              const hasSubsections = section.subsections && section.subsections.length > 0;
              const isExpanded = expandedSections.has(section.id);
              const isSectionActive = activeSection === section.id;
              const isSubsectionActive = section.subsections?.some((sub) => sub.id === activeSection);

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
                            ? 'text-orange-600'
                            : 'text-gray-500 hover:text-gray-700'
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
                                  onClick={() => handleSectionClick(section.id, subsection.id)}
                                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all text-left ${
                                    isActive
                                      ? 'bg-orange-50 text-orange-600 font-semibold shadow-sm'
                                      : 'text-gray-700 hover:bg-gray-50'
                                  }`}
                                >
                                  <SubIcon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-orange-600' : 'text-gray-500'}`} />
                                  <span className="text-sm">{subsection.label}</span>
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
                              ? 'bg-orange-50 text-orange-600 font-semibold shadow-sm'
                              : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          <Icon className={`w-5 h-5 flex-shrink-0 ${isSectionActive ? 'text-orange-600' : 'text-gray-500'}`} />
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
                          ? 'bg-orange-50 text-orange-600'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                      title={section.label}
                    >
                      <Icon className={`w-5 h-5 ${isSectionActive || isSubsectionActive ? 'text-orange-600' : 'text-gray-600'}`} />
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
                      {currentUser?.fullName ? getInitials(currentUser.fullName) : 'S'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {currentUser?.fullName || 'Staff'}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {currentUser?.department || 'Department'}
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
                    {currentUser?.fullName ? getInitials(currentUser.fullName) : 'S'}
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

export default StaffSidebar;

