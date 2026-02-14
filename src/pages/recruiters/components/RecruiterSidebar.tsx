import { Briefcase, Building2, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen, Shield, UserPlus, X } from 'lucide-react';

interface RecruiterSidebarProps {
  isOpen: boolean;
  isCollapsed: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  activeSection: string;
  onSectionChange: (section: string) => void;
  currentUser: {
    fullName?: string;
    email?: string;
    companyName?: string;
  } | null;
  onLogout: () => void;
  getInitials: (name: string) => string;
}

interface NavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const RecruiterSidebar = ({
  isOpen,
  isCollapsed,
  onClose,
  onToggleCollapse,
  activeSection,
  onSectionChange,
  currentUser,
  onLogout,
  getInitials,
}: RecruiterSidebarProps) => {
  const navSections: NavSection[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'company-details',
      label: 'Company Details',
      icon: Building2,
    },
    {
      id: 'jobs-posting',
      label: 'Jobs Posting',
      icon: Briefcase,
    },
    {
      id: 'add-employers',
      label: 'Add Employers',
      icon: UserPlus,
    },
  ];

  const handleSectionClick = (sectionId: string) => {
    onSectionChange(sectionId);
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
                  <Shield className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-base font-bold text-gray-900">TrinetraGuard</h1>
                  <p className="text-xs text-gray-500">Recruiter Panel</p>
                </div>
              </div>
            )}
            {isCollapsed && (
              <div className="w-8 h-8 bg-gradient-to-br from-orange-600 via-orange-700 to-amber-700 rounded-lg flex items-center justify-center mx-auto">
                <Shield className="w-5 h-5 text-white" />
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
              const isSectionActive = activeSection === section.id;

              return (
                <div key={section.id} className="space-y-2">
                  {/* Section Name - Left Aligned */}
                  {!isCollapsed && (
                    <div className="flex items-center gap-2 px-2">
                      <Icon className="w-4 h-4 text-gray-500 flex-shrink-0" />
                      <button
                        onClick={() => handleSectionClick(section.id)}
                        className={`text-left text-xs font-semibold uppercase tracking-wider transition-colors ${
                          isSectionActive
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
                    </div>
                  ) : (
                    // Collapsed view - show icon only
                    <button
                      onClick={() => handleSectionClick(section.id)}
                      className={`w-full flex items-center justify-center p-3 rounded-lg transition-all ${
                        isSectionActive
                          ? 'bg-orange-50 text-orange-600'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                      title={section.label}
                    >
                      <Icon className={`w-5 h-5 ${isSectionActive ? 'text-orange-600' : 'text-gray-600'}`} />
                    </button>
                  )}
                </div>
              );
            })}
          </nav>

          {/* User Info & Logout */}
          <div className="p-4 border-t border-gray-200">
            {!isCollapsed ? (
              <>
                <div className="flex items-center gap-3 mb-3 p-3 rounded-lg bg-gray-50">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-600 flex items-center justify-center flex-shrink-0">
                    <span className="text-white font-semibold text-sm">
                      {currentUser?.fullName ? getInitials(currentUser.fullName) : 'R'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {currentUser?.fullName || 'Recruiter'}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {currentUser?.email || 'recruiter@example.com'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-orange-600 hover:bg-orange-50 transition-colors"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-600 flex items-center justify-center mx-auto">
                  <span className="text-white font-semibold text-sm">
                    {currentUser?.fullName ? getInitials(currentUser.fullName) : 'R'}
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

export default RecruiterSidebar;

