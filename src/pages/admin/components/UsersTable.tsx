import { CheckCircle2, Filter, MoreVertical, Search, Trash2, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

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

interface UsersTableProps {
  users: UserData[];
  loading: boolean;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  getInitials: (name: string) => string;
  activeSection?: string;
  onDeleteStaff?: (uid: string, name: string) => void;
  onRevokeStaff?: (uid: string, name: string) => void;
  onRestoreStaff?: (uid: string, name: string) => void;
}

const UsersTable = ({
  users,
  loading,
  searchTerm,
  onSearchChange,
  getInitials,
  activeSection,
  onDeleteStaff,
  onRevokeStaff,
  onRestoreStaff,
}: UsersTableProps) => {
  const [showActionsMenu, setShowActionsMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowActionsMenu(null);
      }
    };

    if (showActionsMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showActionsMenu]);

  return (
    <div className="space-y-6">
      {/* Search and Filter */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search users by name, email, or ID..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all"
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
            <Filter className="w-5 h-5 text-gray-600" />
            <span className="text-sm text-gray-700">Filter</span>
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Phone
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Department
                </th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-gray-500">
                    {loading ? 'Loading users...' : 'No users found'}
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.uid} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-600 flex items-center justify-center flex-shrink-0">
                          <span className="text-white font-semibold text-sm">
                            {getInitials(user.fullName)}
                          </span>
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {user.fullName}
                          </div>
                          {user.prnOrStudentId && (
                            <div className="text-sm text-gray-500">
                              ID: {user.prnOrStudentId}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{user.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {user.phoneNumber || 'N/A'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      <div className="flex items-center gap-2">
                        <span>{user.department || '-'}</span>
                        {user.status === 'revoked' && (
                          <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                            Revoked
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-2 relative">
                        {activeSection === 'users-staff' && (onDeleteStaff || onRevokeStaff || onRestoreStaff) ? (
                          <div className="relative" ref={menuRef}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setShowActionsMenu(showActionsMenu === user.uid ? null : user.uid);
                              }}
                              className="p-2 text-gray-400 hover:text-orange-600 hover:bg-gray-50 rounded-lg transition-colors"
                              title="Actions"
                            >
                              <MoreVertical className="w-5 h-5" />
                            </button>
                            {showActionsMenu === user.uid && (
                              <div 
                                className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-50 overflow-hidden"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {user.status === 'revoked' ? (
                                  onRestoreStaff && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (onRestoreStaff) {
                                          onRestoreStaff(user.uid, user.fullName);
                                        }
                                        setShowActionsMenu(null);
                                      }}
                                      className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm text-green-600 hover:bg-green-50 transition-colors"
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                      <span>Restore Access</span>
                                    </button>
                                  )
                                ) : (
                                  onRevokeStaff && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (onRevokeStaff) {
                                          onRevokeStaff(user.uid, user.fullName);
                                        }
                                        setShowActionsMenu(null);
                                      }}
                                      className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm text-orange-600 hover:bg-orange-50 transition-colors"
                                    >
                                      <XCircle className="w-4 h-4" />
                                      <span>Revoke Access</span>
                                    </button>
                                  )
                                )}
                                {onDeleteStaff && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (onDeleteStaff) {
                                        onDeleteStaff(user.uid, user.fullName);
                                      }
                                      setShowActionsMenu(null);
                                    }}
                                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <button className="text-gray-400 hover:text-orange-600 transition-colors">
                            <MoreVertical className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default UsersTable;

