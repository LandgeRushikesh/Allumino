import { Award, Briefcase, Building2, Users } from 'lucide-react';

import { useState } from 'react';

interface RoleBasedAlumni {
  role: string;
  count: number;
  percentage: number;
  alumni: Array<{
    prnOrStudentId: string;
    fullName: string;
    department: string;
    graduationYear: string;
  }>;
}

const RoleBasedAlumniContent = () => {
  const [selectedRole, setSelectedRole] = useState<string | null>(null);

  // Static data for demonstration
  const roleBasedData: RoleBasedAlumni[] = [
    {
      role: 'Employed',
      count: 45,
      percentage: 60,
      alumni: [
        { prnOrStudentId: 'PRN001', fullName: 'John Doe', department: 'Computer Science', graduationYear: '2020' },
        { prnOrStudentId: 'PRN002', fullName: 'Jane Smith', department: 'Electronics', graduationYear: '2019' },
        { prnOrStudentId: 'PRN003', fullName: 'Robert Johnson', department: 'Mechanical', graduationYear: '2021' },
      ],
    },
    {
      role: 'Self Employed',
      count: 15,
      percentage: 20,
      alumni: [
        { prnOrStudentId: 'PRN004', fullName: 'Emily Davis', department: 'Computer Science', graduationYear: '2022' },
        { prnOrStudentId: 'PRN005', fullName: 'Michael Wilson', department: 'Civil', graduationYear: '2020' },
      ],
    },
    {
      role: 'Startup Founder',
      count: 10,
      percentage: 13.33,
      alumni: [
        { prnOrStudentId: 'PRN006', fullName: 'Sarah Brown', department: 'Computer Science', graduationYear: '2019' },
        { prnOrStudentId: 'PRN007', fullName: 'David Lee', department: 'Electronics', graduationYear: '2021' },
      ],
    },
    {
      role: 'Unemployed',
      count: 5,
      percentage: 6.67,
      alumni: [
        { prnOrStudentId: 'PRN008', fullName: 'Lisa Anderson', department: 'Mechanical', graduationYear: '2022' },
      ],
    },
  ];

  const totalAlumni = roleBasedData.reduce((sum, role) => sum + role.count, 0);
  const selectedRoleData = roleBasedData.find((r) => r.role === selectedRole);

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'Employed':
        return Briefcase;
      case 'Self Employed':
        return Users;
      case 'Startup Founder':
        return Building2;
      default:
        return Award;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'Employed':
        return { bg: 'bg-green-50', text: 'text-green-600', border: 'border-green-200' };
      case 'Self Employed':
        return { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-200' };
      case 'Startup Founder':
        return { bg: 'bg-purple-50', text: 'text-purple-600', border: 'border-purple-200' };
      default:
        return { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Users className="w-6 h-6 text-orange-600" />
              Role Based Alumni
            </h2>
            <p className="text-sm text-gray-600 mt-1">View alumni distribution by employment roles</p>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {roleBasedData.map((roleData) => {
          const Icon = getRoleIcon(roleData.role);
          const colors = getRoleColor(roleData.role);
          return (
            <div
              key={roleData.role}
              onClick={() => setSelectedRole(selectedRole === roleData.role ? null : roleData.role)}
              className={`bg-white rounded-lg shadow-sm border-2 ${colors.border} p-6 cursor-pointer hover:shadow-md transition-all ${
                selectedRole === roleData.role ? 'ring-2 ring-orange-500' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm text-gray-600 mb-1">{roleData.role}</p>
                  <p className="text-3xl font-bold text-gray-900">{roleData.count}</p>
                </div>
                <div className={`w-14 h-14 ${colors.bg} rounded-lg flex items-center justify-center`}>
                  <Icon className={`w-7 h-7 ${colors.text}`} />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex-1 bg-gray-200 rounded-full h-2 mr-2">
                  <div
                    className={`h-2 rounded-full ${colors.bg.replace('50', '500')}`}
                    style={{ width: `${roleData.percentage}%` }}
                  ></div>
                </div>
                <span className={`text-xs font-medium ${colors.text}`}>{roleData.percentage.toFixed(1)}%</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Total Summary */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-600 mb-1">Total Alumni Tracked</p>
            <p className="text-3xl font-bold text-gray-900">{totalAlumni}</p>
          </div>
          <div className="w-14 h-14 bg-orange-50 rounded-lg flex items-center justify-center">
            <Award className="w-7 h-7 text-orange-600" />
          </div>
        </div>
      </div>

      {/* Selected Role Details */}
      {selectedRoleData && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-6 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              {selectedRoleData.role} Alumni ({selectedRoleData.count})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">PRN</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Department</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Graduation Year</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {selectedRoleData.alumni.map((alumni) => (
                  <tr key={alumni.prnOrStudentId} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {alumni.prnOrStudentId}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {alumni.fullName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alumni.department}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {alumni.graduationYear}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoleBasedAlumniContent;

