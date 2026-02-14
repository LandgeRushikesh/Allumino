import { Activity } from 'lucide-react';
import DashboardStats from './DashboardStats';

interface DashboardContentProps {
  stats: {
    totalUsers: number;
    students: number;
    alumni?: number;
    admins: number;
    staff: number;
    recruiters?: number;
    employers?: number;
    newUsersToday: number;
  };
}

const DashboardContent = ({ stats }: DashboardContentProps) => {
  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <DashboardStats stats={stats} />

      {/* Recent Activity */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h3>
        <div className="text-center py-8">
          <Activity className="w-12 h-12 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-500">No recent activity to display</p>
        </div>
      </div>
    </div>
  );
};

export default DashboardContent;

