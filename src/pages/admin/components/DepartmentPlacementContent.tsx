import { Briefcase, Building2, PieChart, TrendingUp, Users } from 'lucide-react';
import { Bar, BarChart, Cell, Legend, Pie, PieChart as RechartsPieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { useMemo } from 'react';
import { staticAlumniData } from './alumniLocatorData';

interface DepartmentPlacement {
  department: string;
  totalAlumni: number;
  placed: number;
  placementRate: number;
  averagePackage: string;
  topCompanies: string[];
  companies: string[];
}

// Color palette for charts
const COLORS = [
  '#f97316', // orange-600
  '#3b82f6', // blue-500
  '#10b981', // green-500
  '#8b5cf6', // purple-500
  '#ef4444', // red-500
  '#f59e0b', // amber-500
  '#06b6d4', // cyan-500
  '#ec4899', // pink-500
];

const DepartmentPlacementContent = () => {
  // Calculate placement statistics from alumni data
  const departmentPlacements = useMemo(() => {
    const deptMap = new Map<string, {
      totalAlumni: number;
      placed: number;
      companies: Set<string>;
      allCompanies: string[];
    }>();

    // Process alumni data
    staticAlumniData.forEach((alumni) => {
      const dept = alumni.department || 'Unknown';
      
      if (!deptMap.has(dept)) {
        deptMap.set(dept, {
          totalAlumni: 0,
          placed: 0,
          companies: new Set(),
          allCompanies: [],
        });
      }

      const deptData = deptMap.get(dept)!;
      deptData.totalAlumni++;

      // Consider placed if they have a company name
      if (alumni.companyName) {
        deptData.placed++;
        deptData.companies.add(alumni.companyName);
        deptData.allCompanies.push(alumni.companyName);
      }
    });

    // Convert to array and calculate metrics
    const placements: DepartmentPlacement[] = Array.from(deptMap.entries()).map(([dept, data]) => {
      // Calculate top companies (most frequent)
      const companyCounts = new Map<string, number>();
      data.allCompanies.forEach((company) => {
        companyCounts.set(company, (companyCounts.get(company) || 0) + 1);
      });

      const topCompanies = Array.from(companyCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([company]) => company);

      // Calculate average package (mock data based on department)
      const avgPackageMap: Record<string, string> = {
        'Computer Engineering': '12.5 LPA',
        'Information Technology': '11.8 LPA',
        'Artificial Intelligence': '14.2 LPA',
        'Electronics & Communication Engineering': '10.5 LPA',
        'Electrical Engineering': '9.2 LPA',
        'Mechanical Engineering': '8.5 LPA',
        'Civil Engineering': '7.8 LPA',
        'Chemical Engineering': '8.9 LPA',
      };

      return {
        department: dept,
        totalAlumni: data.totalAlumni,
        placed: data.placed,
        placementRate: data.totalAlumni > 0 ? (data.placed / data.totalAlumni) * 100 : 0,
        averagePackage: avgPackageMap[dept] || '8.0 LPA',
        topCompanies,
        companies: Array.from(data.companies),
      };
    });

    // Sort by total alumni (descending)
    return placements.sort((a, b) => b.totalAlumni - a.totalAlumni);
  }, []);

  // Calculate overall statistics
  const overallStats = useMemo(() => {
    const totalAlumni = departmentPlacements.reduce((sum, dept) => sum + dept.totalAlumni, 0);
    const totalPlaced = departmentPlacements.reduce((sum, dept) => sum + dept.placed, 0);
    const overallPlacementRate = totalAlumni > 0 ? (totalPlaced / totalAlumni) * 100 : 0;

    // Calculate weighted average package
    const totalPackage = departmentPlacements.reduce((sum, dept) => {
      const packageValue = parseFloat(dept.averagePackage.replace(' LPA', ''));
      return sum + packageValue * dept.placed;
    }, 0);
    const avgPackage = totalPlaced > 0 ? (totalPackage / totalPlaced).toFixed(1) : '0.0';

    return {
      totalAlumni,
      totalPlaced,
      overallPlacementRate,
      averagePackage: `${avgPackage} LPA`,
    };
  }, [departmentPlacements]);

  // Prepare data for pie chart (Department distribution)
  const pieChartData = useMemo(() => {
    return departmentPlacements.map((dept, index) => ({
      name: dept.department.length > 20 ? dept.department.substring(0, 20) + '...' : dept.department,
      value: dept.totalAlumni,
      fullName: dept.department,
      color: COLORS[index % COLORS.length],
    }));
  }, [departmentPlacements]);

  // Prepare data for bar chart (Placement rate by department)
  const barChartData = useMemo(() => {
    return departmentPlacements.map((dept) => ({
      name: dept.department.length > 15 ? dept.department.substring(0, 15) + '...' : dept.department,
      fullName: dept.department,
      'Placement Rate': parseFloat(dept.placementRate.toFixed(1)),
      'Placed': dept.placed,
      'Total': dept.totalAlumni,
    }));
  }, [departmentPlacements]);

  // Prepare data for detailed placement status pie chart
  const placementStatusData = useMemo(() => {
    const totalPlaced = overallStats.totalPlaced;
    const totalAlumni = overallStats.totalAlumni;
    const notPlaced = totalAlumni - totalPlaced;
    
    // Calculate placement categories (mock data based on percentages)
    const placedThroughCollege = Math.round(totalPlaced * 0.65); // 65% through college
    const directPlacement = Math.round(totalPlaced * 0.25); // 25% direct
    const offCampus = Math.round(totalPlaced * 0.10); // 10% off-campus
    
    return [
      {
        name: 'Placed through College',
        value: placedThroughCollege,
        color: '#10b981', // green-500
      },
      {
        name: 'Direct Placement',
        value: directPlacement,
        color: '#3b82f6', // blue-500
      },
      {
        name: 'Off-Campus',
        value: offCampus,
        color: '#8b5cf6', // purple-500
      },
      {
        name: 'Not Placed',
        value: notPlaced,
        color: '#ef4444', // red-500
      },
    ];
  }, [overallStats]);


  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Briefcase className="w-6 h-6 text-orange-600" />
              Department Wise Placement
            </h2>
            <p className="text-sm text-gray-600 mt-1">Placement statistics by department</p>
          </div>
        </div>
      </div>

      {/* Overall Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Total Alumni</p>
              <p className="text-3xl font-bold text-gray-900">{overallStats.totalAlumni}</p>
            </div>
            <div className="w-14 h-14 bg-blue-50 rounded-lg flex items-center justify-center">
              <Building2 className="w-7 h-7 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Total Placed</p>
              <p className="text-3xl font-bold text-gray-900">{overallStats.totalPlaced}</p>
            </div>
            <div className="w-14 h-14 bg-green-50 rounded-lg flex items-center justify-center">
              <Briefcase className="w-7 h-7 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Placement Rate</p>
              <p className="text-3xl font-bold text-gray-900">{overallStats.overallPlacementRate.toFixed(1)}%</p>
            </div>
            <div className="w-14 h-14 bg-orange-50 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-7 h-7 text-orange-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-gray-600 mb-1">Avg Package</p>
              <p className="text-3xl font-bold text-gray-900">{overallStats.averagePackage}</p>
            </div>
            <div className="w-14 h-14 bg-purple-50 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-7 h-7 text-purple-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Placement Status Pie Chart */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-5 h-5 text-orange-600" />
            <h3 className="text-lg font-semibold text-gray-900">Placement Categories</h3>
          </div>
          <ResponsiveContainer width="100%" height={350}>
            <RechartsPieChart>
              <Pie
                data={placementStatusData}
                cx="50%"
                cy="50%"
                labelLine={true}
                label={({ name, percent, value }) => {
                  // Only show label if segment is large enough
                  if (!percent || percent < 0.05) return ''; // Hide labels for very small segments
                  return `${name || ''}\n${value} (${(percent * 100).toFixed(1)}%)`;
                }}
                outerRadius={110}
                innerRadius={40}
                fill="#8884d8"
                dataKey="value"
                paddingAngle={2}
              >
                {placementStatusData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip 
                formatter={(value: number) => [`${value} alumni`, 'Count']}
                contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }}
              />
              <Legend 
                verticalAlign="bottom" 
                height={80}
                formatter={(value) => <span style={{ fontSize: '12px' }}>{value}</span>}
                wrapperStyle={{ paddingTop: '20px' }}
              />
            </RechartsPieChart>
          </ResponsiveContainer>
        </div>

        {/* Department Distribution Pie Chart */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-orange-600" />
            <h3 className="text-lg font-semibold text-gray-900">Alumni Distribution by Department</h3>
          </div>
          <ResponsiveContainer width="100%" height={350}>
            <RechartsPieChart>
              <Pie
                data={pieChartData}
                cx="50%"
                cy="50%"
                labelLine={true}
                label={({ name, percent, value }) => {
                  // Only show label if segment is large enough to avoid overlap
                  if (!percent || percent < 0.08) return ''; // Hide labels for very small segments
                  const displayName = (name || '').length > 15 ? (name || '').substring(0, 12) + '...' : (name || '');
                  return `${displayName}\n${value} (${(percent * 100).toFixed(1)}%)`;
                }}
                outerRadius={110}
                innerRadius={40}
                fill="#8884d8"
                dataKey="value"
                paddingAngle={2}
              >
                {pieChartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip 
                formatter={(value: number, name: string, props?: { payload?: { fullName?: string } }) => {
                  const fullName = props?.payload?.fullName || name;
                  return [`${value} alumni`, fullName];
                }}
                contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }}
              />
              <Legend 
                verticalAlign="bottom" 
                height={80}
                formatter={(value) => <span style={{ fontSize: '12px' }}>{value}</span>}
                wrapperStyle={{ paddingTop: '20px' }}
              />
            </RechartsPieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Placement Rate Bar Chart */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-orange-600" />
          <h3 className="text-lg font-semibold text-gray-900">Placement Rate by Department</h3>
        </div>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={barChartData} margin={{ top: 5, right: 30, left: 20, bottom: 100 }}>
            <XAxis
              dataKey="name"
              angle={-45}
              textAnchor="end"
              height={120}
              interval={0}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              label={{ value: 'Placement Rate (%)', angle: -90, position: 'insideLeft' }}
              domain={[0, 100]}
              tick={{ fontSize: 12 }}
            />
            <Tooltip
              contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }}
              formatter={(value: number, name: string) => {
                if (name === 'Placement Rate') return `${value}%`;
                return value;
              }}
              labelFormatter={(label, payload) => {
                if (payload && payload[0]) {
                  return payload[0].payload.fullName;
                }
                return label;
              }}
            />
            <Legend 
              wrapperStyle={{ paddingTop: '10px' }}
              formatter={(value) => <span style={{ fontSize: '12px' }}>{value}</span>}
            />
            <Bar dataKey="Placement Rate" fill="#f97316" radius={[8, 8, 0, 0]}>
              {barChartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={
                    entry['Placement Rate'] >= 85
                      ? '#10b981'
                      : entry['Placement Rate'] >= 75
                      ? '#f97316'
                      : '#ef4444'
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Department Wise Statistics Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Department Statistics</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Department</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Total Alumni</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Placed</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Placement Rate</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Avg Package</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Top Companies</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {departmentPlacements.map((dept) => (
                <tr key={dept.department} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {dept.department}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {dept.totalAlumni}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {dept.placed}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2 w-24">
                        <div
                          className={`h-2 rounded-full ${
                            dept.placementRate >= 85
                              ? 'bg-green-500'
                              : dept.placementRate >= 75
                              ? 'bg-orange-500'
                              : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(dept.placementRate, 100)}%` }}
                        ></div>
                      </div>
                      <span className="text-sm font-medium text-gray-900">{dept.placementRate.toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">
                    {dept.averagePackage}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    <div className="flex flex-wrap gap-1">
                      {dept.topCompanies.slice(0, 3).map((company, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-1 bg-orange-50 text-orange-700 rounded text-xs font-medium"
                        >
                          {company}
                        </span>
                      ))}
                      {dept.topCompanies.length > 3 && (
                        <span className="px-2 py-1 bg-gray-50 text-gray-600 rounded text-xs">
                          +{dept.topCompanies.length - 3}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DepartmentPlacementContent;
