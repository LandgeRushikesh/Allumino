import { Timestamp, collection, getDocs, orderBy, query } from 'firebase/firestore';
import { Calendar, DollarSign, Target, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
    Bar,
    BarChart,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

import { db } from '@/config/firebase';

interface FundingCampaign {
  id: string;
  title: string;
  description: string;
  targetAmount: number;
  currentAmount: number;
  deadline: Timestamp | Date;
  fundingType: string;
  imageUrl?: string;
  documentUrl?: string;
  createdAt: Timestamp | Date;
  status?: 'active' | 'completed' | 'cancelled';
}

const CampaignAnalyticsContent = () => {
  const [campaigns, setCampaigns] = useState<FundingCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const fetchCampaigns = async () => {
    try {
      setLoading(true);
      const campaignsRef = collection(db, 'fundingCampaigns');
      let campaignsQuery;
      
      try {
        campaignsQuery = query(campaignsRef, orderBy('createdAt', 'desc'));
      } catch (error) {
        campaignsQuery = campaignsRef;
      }

      const campaignsSnapshot = await getDocs(campaignsQuery);
      const campaignsList: FundingCampaign[] = [];

      campaignsSnapshot.forEach((doc) => {
        const data = doc.data();
        campaignsList.push({
          id: doc.id,
          title: data.title || '',
          description: data.description || '',
          targetAmount: data.targetAmount || 0,
          currentAmount: data.currentAmount || 0,
          deadline: data.deadline || new Date(),
          fundingType: data.fundingType || data.category || 'Un pre village student',
          imageUrl: data.imageUrl,
          documentUrl: data.documentUrl,
          createdAt: data.createdAt || new Date(),
          status: data.status || 'active',
        });
      });

      setCampaigns(campaignsList);
    } catch (error) {
      console.error('Error fetching campaigns:', error);
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    const totalCampaigns = campaigns.length;
    const totalTarget = campaigns.reduce((sum, c) => sum + (c.targetAmount || 0), 0);
    const totalRaised = campaigns.reduce((sum, c) => sum + (c.currentAmount || 0), 0);
    const activeCampaigns = campaigns.filter(c => {
      const progress = c.targetAmount > 0 ? (c.currentAmount / c.targetAmount) * 100 : 0;
      const isDeadlinePassed = c.deadline instanceof Timestamp 
        ? c.deadline.toDate() < new Date()
        : new Date(c.deadline) < new Date();
      return c.status === 'active' && progress < 100 && !isDeadlinePassed;
    }).length;
    const completedCampaigns = campaigns.filter(c => {
      const progress = c.targetAmount > 0 ? (c.currentAmount / c.targetAmount) * 100 : 0;
      return progress >= 100;
    }).length;
    const expiredCampaigns = campaigns.filter(c => {
      const isDeadlinePassed = c.deadline instanceof Timestamp 
        ? c.deadline.toDate() < new Date()
        : new Date(c.deadline) < new Date();
      const progress = c.targetAmount > 0 ? (c.currentAmount / c.targetAmount) * 100 : 0;
      return isDeadlinePassed && progress < 100;
    }).length;
    const overallProgress = totalTarget > 0 ? (totalRaised / totalTarget) * 100 : 0;
    const averageDonation = totalCampaigns > 0 ? totalRaised / totalCampaigns : 0;

    return {
      totalCampaigns,
      totalTarget,
      totalRaised,
      activeCampaigns,
      completedCampaigns,
      expiredCampaigns,
      overallProgress,
      averageDonation,
    };
  }, [campaigns]);

  const fundingTypeData = useMemo(() => {
    const typeMap = new Map<string, { count: number; raised: number; target: number }>();
    
    campaigns.forEach(campaign => {
      const type = campaign.fundingType || 'Other';
      const existing = typeMap.get(type) || { count: 0, raised: 0, target: 0 };
      typeMap.set(type, {
        count: existing.count + 1,
        raised: existing.raised + (campaign.currentAmount || 0),
        target: existing.target + (campaign.targetAmount || 0),
      });
    });

    return Array.from(typeMap.entries()).map(([name, data]) => ({
      name,
      campaigns: data.count,
      raised: data.raised,
      target: data.target,
      progress: data.target > 0 ? (data.raised / data.target) * 100 : 0,
    })).sort((a, b) => b.raised - a.raised);
  }, [campaigns]);

  const statusData = useMemo(() => {
    return [
      {
        name: 'Active',
        value: stats.activeCampaigns,
        color: '#f97316',
      },
      {
        name: 'Completed',
        value: stats.completedCampaigns,
        color: '#22c55e',
      },
      {
        name: 'Expired',
        value: stats.expiredCampaigns,
        color: '#6b7280',
      },
    ];
  }, [stats]);

  const topCampaigns = useMemo(() => {
    return campaigns
      .map(c => ({
        name: c.title.length > 20 ? c.title.substring(0, 20) + '...' : c.title,
        raised: c.currentAmount || 0,
        target: c.targetAmount || 0,
        progress: c.targetAmount > 0 ? (c.currentAmount / c.targetAmount) * 100 : 0,
      }))
      .sort((a, b) => b.raised - a.raised)
      .slice(0, 10);
  }, [campaigns]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading campaign analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <DollarSign className="w-6 h-6 text-orange-600" />
              Campaign Analytics
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Comprehensive statistics and insights about funding campaigns
            </p>
          </div>
        </div>
      </div>

      {/* Overview Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Total Campaigns</p>
              <p className="text-3xl font-bold text-gray-900">{stats.totalCampaigns}</p>
            </div>
            <div className="w-14 h-14 bg-orange-50 rounded-lg flex items-center justify-center">
              <Target className="w-7 h-7 text-orange-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-orange-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            <span>All funding campaigns</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Total Raised</p>
              <p className="text-3xl font-bold text-gray-900">
                ₹{stats.totalRaised.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="w-14 h-14 bg-green-50 rounded-lg flex items-center justify-center">
              <DollarSign className="w-7 h-7 text-green-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-green-600">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            <span>From all campaigns</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Total Target</p>
              <p className="text-3xl font-bold text-gray-900">
                ₹{stats.totalTarget.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <Target className="w-7 h-7 text-blue-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-blue-600">
            <span>{Math.round(stats.overallProgress)}% achieved</span>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Active Campaigns</p>
              <p className="text-3xl font-bold text-gray-900">{stats.activeCampaigns}</p>
            </div>
            <div className="w-14 h-14 bg-purple-50 rounded-lg flex items-center justify-center">
              <Calendar className="w-7 h-7 text-purple-600" />
            </div>
          </div>
          <div className="flex items-center text-xs font-medium text-purple-600">
            <span>
              {stats.completedCampaigns} completed, {stats.expiredCampaigns} expired
            </span>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Campaign Status Pie Chart */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Campaign Status</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={statusData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, value, percent }) => 
                  value > 0 && percent ? `${name}: ${value} (${(percent * 100).toFixed(0)}%)` : ''
                }
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {statusData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Funding Type Performance */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Funding Type Performance</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={fundingTypeData}>
              <XAxis 
                dataKey="name" 
                angle={-45}
                textAnchor="end"
                height={100}
                interval={0}
                fontSize={12}
              />
              <YAxis />
              <Tooltip 
                formatter={(value: number, name: string) => {
                  if (name === 'raised' || name === 'target') {
                    return `₹${value.toLocaleString('en-IN')}`;
                  }
                  return value;
                }}
              />
              <Legend />
              <Bar dataKey="raised" fill="#f97316" name="Raised (₹)" />
              <Bar dataKey="target" fill="#3b82f6" name="Target (₹)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Funding Type Details Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Funding Type Breakdown</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Funding Type</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Campaigns</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Raised</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Target</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Progress</th>
              </tr>
            </thead>
            <tbody>
              {fundingTypeData.map((type, index) => (
                <tr key={index} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 text-sm text-gray-900 font-medium">{type.name}</td>
                  <td className="py-3 px-4 text-sm text-gray-700 text-right">{type.campaigns}</td>
                  <td className="py-3 px-4 text-sm text-gray-700 text-right">
                    ₹{type.raised.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-sm text-gray-700 text-right">
                    ₹{type.target.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-24 bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${
                            type.progress >= 100 ? 'bg-green-500' : 'bg-orange-500'
                          }`}
                          style={{ width: `${Math.min(type.progress, 100)}%` }}
                        ></div>
                      </div>
                      <span className="text-sm font-medium text-gray-700 w-12 text-right">
                        {Math.round(type.progress)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top Campaigns */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Campaigns by Funds Raised</h3>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={topCampaigns} layout="vertical">
            <XAxis type="number" />
            <YAxis 
              dataKey="name" 
              type="category" 
              width={150}
              fontSize={12}
            />
            <Tooltip 
              formatter={(value: number) => `₹${value.toLocaleString('en-IN')}`}
            />
            <Legend />
            <Bar dataKey="raised" fill="#f97316" name="Raised (₹)" />
            <Bar dataKey="target" fill="#3b82f6" name="Target (₹)" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default CampaignAnalyticsContent;

