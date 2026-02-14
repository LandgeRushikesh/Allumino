import { Activity, Award, Briefcase, Building2, Shield, TrendingUp, User, UserPlus, Users } from 'lucide-react';

interface DashboardStatsProps {
  stats: {
    totalUsers: number;
    students: number;
    alumni?: number;
    staff: number;
    admins: number;
    recruiters?: number;
    employers?: number;
    newUsersToday: number;
  };
}

const DashboardStats = ({ stats }: DashboardStatsProps) => {
  const statCards = [
    {
      label: 'Total Users',
      value: stats.totalUsers,
      icon: Users,
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-600',
      trend: { label: 'All users', color: 'text-blue-600', icon: TrendingUp },
    },
    {
      label: 'Students',
      value: stats.students,
      icon: User,
      iconBg: 'bg-indigo-50',
      iconColor: 'text-indigo-600',
      trend: { label: 'Current students', color: 'text-indigo-600', icon: Activity },
    },
    {
      label: 'Alumni',
      value: stats.alumni || 0,
      icon: Award,
      iconBg: 'bg-orange-50',
      iconColor: 'text-orange-600',
      trend: { label: 'Graduates', color: 'text-orange-600', icon: Award },
    },
    {
      label: 'Staff',
      value: stats.staff,
      icon: Briefcase,
      iconBg: 'bg-purple-50',
      iconColor: 'text-purple-600',
      trend: { label: 'Staff members', color: 'text-purple-600', icon: Briefcase },
    },
    {
      label: 'Recruiters',
      value: stats.recruiters || 0,
      icon: Users,
      iconBg: 'bg-cyan-50',
      iconColor: 'text-cyan-600',
      trend: { label: 'Recruiters', color: 'text-cyan-600', icon: Users },
    },
    {
      label: 'Employers',
      value: stats.employers || 0,
      icon: Building2,
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-600',
      trend: { label: 'Employers', color: 'text-emerald-600', icon: Building2 },
    },
    {
      label: 'Admins',
      value: stats.admins,
      icon: Shield,
      iconBg: 'bg-red-50',
      iconColor: 'text-red-600',
      trend: { label: 'Admin accounts', color: 'text-red-600', icon: Shield },
    },
    {
      label: 'New Today',
      value: stats.newUsersToday,
      icon: UserPlus,
      iconBg: 'bg-green-50',
      iconColor: 'text-green-600',
      trend: { label: 'Today', color: 'text-green-600', icon: TrendingUp },
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {statCards.map((card, index) => {
        const Icon = card.icon;
        const TrendIcon = card.trend.icon;
        
        return (
          <div
            key={index}
            className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex-1">
                <p className="text-sm text-gray-600 mb-1">{card.label}</p>
                <p className="text-3xl font-bold text-gray-900">{card.value.toLocaleString()}</p>
              </div>
              <div className={`w-14 h-14 ${card.iconBg} rounded-lg flex items-center justify-center flex-shrink-0`}>
                <Icon className={`w-7 h-7 ${card.iconColor}`} />
              </div>
            </div>
            <div className={`flex items-center text-xs font-medium ${card.trend.color}`}>
              <TrendIcon className="w-3.5 h-3.5 mr-1.5" />
              <span>{card.trend.label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default DashboardStats;

