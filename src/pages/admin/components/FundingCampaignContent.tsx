import { Timestamp, addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, updateDoc } from 'firebase/firestore';
import { Calendar, DollarSign, Edit, FileText, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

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
  updatedAt?: Timestamp | Date;
  status?: 'active' | 'completed' | 'cancelled';
}

const FundingCampaignContent = () => {
  const [campaigns, setCampaigns] = useState<FundingCampaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    targetAmount: '',
    deadline: '',
    fundingType: 'Un pre village student',
    imageUrl: '',
    documentUrl: '',
  });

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
          updatedAt: data.updatedAt,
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const campaignData = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        targetAmount: parseFloat(formData.targetAmount),
        currentAmount: editingCampaign 
          ? (campaigns.find(c => c.id === editingCampaign)?.currentAmount || 0)
          : 0,
        deadline: Timestamp.fromDate(new Date(formData.deadline)),
        fundingType: formData.fundingType,
        imageUrl: formData.imageUrl.trim() || null,
        documentUrl: formData.documentUrl.trim() || null,
        createdAt: editingCampaign 
          ? (campaigns.find(c => c.id === editingCampaign)?.createdAt || Timestamp.now())
          : Timestamp.now(),
        updatedAt: Timestamp.now(),
        status: 'active',
      };

      if (editingCampaign) {
        await updateDoc(doc(db, 'fundingCampaigns', editingCampaign), campaignData);
        alert('Campaign updated successfully!');
      } else {
        await addDoc(collection(db, 'fundingCampaigns'), campaignData);
        alert('Campaign created successfully!');
      }

      setShowForm(false);
      setEditingCampaign(null);
      setFormData({
        title: '',
        description: '',
        targetAmount: '',
        deadline: '',
        fundingType: 'Un pre village student',
        imageUrl: '',
        documentUrl: '',
      });
      fetchCampaigns();
    } catch (error) {
      console.error('Error saving campaign:', error);
      alert('Failed to save campaign. Please try again.');
    }
  };

  const handleEdit = (campaign: FundingCampaign) => {
    setEditingCampaign(campaign.id);
    const deadlineDate = campaign.deadline instanceof Timestamp 
      ? campaign.deadline.toDate().toISOString().split('T')[0]
      : new Date(campaign.deadline).toISOString().split('T')[0];
    
    setFormData({
      title: campaign.title,
      description: campaign.description,
      targetAmount: campaign.targetAmount.toString(),
      deadline: deadlineDate,
      fundingType: campaign.fundingType || 'Un pre village student',
      imageUrl: campaign.imageUrl || '',
      documentUrl: campaign.documentUrl || '',
    });
    setShowForm(true);
  };

  const handleDelete = async (campaignId: string) => {
    if (confirm('Are you sure you want to delete this campaign?')) {
      try {
        await deleteDoc(doc(db, 'fundingCampaigns', campaignId));
        setCampaigns(campaigns.filter(c => c.id !== campaignId));
        alert('Campaign deleted successfully!');
      } catch (error) {
        console.error('Error deleting campaign:', error);
        alert('Failed to delete campaign. Please try again.');
      }
    }
  };

  const formatDate = (date: Timestamp | Date) => {
    const dateObj = date instanceof Timestamp ? date.toDate() : new Date(date);
    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getProgressPercentage = (current: number, target: number) => {
    if (target === 0) return 0;
    return Math.min((current / target) * 100, 100);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-orange-600" />
              Funding Campaign Management
            </h2>
            <p className="text-xs text-gray-600 mt-1">
              Create and manage fundraising campaigns for various causes and initiatives.
            </p>
          </div>
          <button
            onClick={() => {
              setShowForm(true);
              setEditingCampaign(null);
              setFormData({
                title: '',
                description: '',
                targetAmount: '',
                deadline: '',
                fundingType: 'Un pre village student',
                imageUrl: '',
                documentUrl: '',
              });
            }}
            className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Create Campaign
          </button>
        </div>
      </div>

      {/* Campaigns List */}
      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600 font-medium">Loading campaigns...</p>
          </div>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12">
          <div className="text-center">
            <DollarSign className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No campaigns yet</h3>
            <p className="text-gray-600 mb-4">Create your first funding campaign to get started.</p>
            <button
              onClick={() => {
                setShowForm(true);
                setEditingCampaign(null);
                setFormData({
                  title: '',
                  description: '',
                  targetAmount: '',
                  deadline: '',
                  fundingType: 'Un pre village student',
                  imageUrl: '',
                  documentUrl: '',
                });
              }}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
            >
              Create Campaign
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {campaigns.map((campaign) => (
            <div
              key={campaign.id}
              className="bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow overflow-hidden"
            >
              {campaign.imageUrl && (
                <div className="h-48 bg-gradient-to-r from-orange-500 to-amber-600 overflow-hidden">
                  <img
                    src={campaign.imageUrl}
                    alt={campaign.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-900 mb-1">{campaign.title}</h3>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                        {campaign.fundingType || 'Un pre village student'}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        campaign.status === 'active' ? 'bg-green-100 text-green-700' :
                        campaign.status === 'completed' ? 'bg-blue-100 text-blue-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {campaign.status || 'active'}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-sm text-gray-600 line-clamp-2 mb-4">{campaign.description}</p>
                
                {/* Progress Bar */}
                <div className="mb-4">
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>Raised: ₹{campaign.currentAmount.toLocaleString('en-IN')}</span>
                    <span>Target: ₹{campaign.targetAmount.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        getProgressPercentage(campaign.currentAmount, campaign.targetAmount) >= 100
                          ? 'bg-green-500'
                          : 'bg-orange-500'
                      }`}
                      style={{
                        width: `${getProgressPercentage(campaign.currentAmount, campaign.targetAmount)}%`,
                      }}
                    ></div>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 text-center">
                    {Math.round(getProgressPercentage(campaign.currentAmount, campaign.targetAmount))}% Complete
                  </p>
                </div>

                {/* Details */}
                <div className="space-y-2 mb-4 text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Calendar className="w-4 h-4" />
                    <span>Deadline: {formatDate(campaign.deadline)}</span>
                  </div>
                  {campaign.documentUrl && (
                    <div className="flex items-center gap-2 text-gray-600">
                      <FileText className="w-4 h-4" />
                      <a 
                        href={campaign.documentUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-orange-600 hover:text-orange-700 underline text-xs"
                      >
                        View Verification Document
                      </a>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
                  <button
                    onClick={() => handleEdit(campaign)}
                    className="px-3 py-1.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-xs font-medium flex items-center gap-1"
                  >
                    <Edit className="w-3 h-3" />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(campaign.id)}
                    className="px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-xs font-medium flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-orange-600" />
                  {editingCampaign ? 'Edit Campaign' : 'Create Campaign'}
                </h3>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setEditingCampaign(null);
                    setFormData({
                      title: '',
                      description: '',
                      targetAmount: '',
                      deadline: '',
                      fundingType: 'Un pre village student',
                      imageUrl: '',
                      documentUrl: '',
                    });
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Title of Campaign <span className="text-orange-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                  placeholder="e.g., Scholarship Fund 2024"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description of the Campaign <span className="text-orange-500">*</span>
                </label>
                <textarea
                  required
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={6}
                  className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all resize-none"
                  placeholder="Describe the purpose and goals of this campaign..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Funding Type <span className="text-orange-500">*</span>
                </label>
                <select
                  required
                  value={formData.fundingType}
                  onChange={(e) => setFormData({ ...formData, fundingType: e.target.value })}
                  className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                >
                  <option value="Un pre village student">Un pre village student</option>
                  <option value="Sponsorship">Sponsorship</option>
                  <option value="tech clubs">tech clubs</option>
                  <option value="communities">communities</option>
                  <option value="emergencies">emergencies</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Funding Goal - Total Amount (₹) <span className="text-orange-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={formData.targetAmount}
                    onChange={(e) => setFormData({ ...formData, targetAmount: e.target.value })}
                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                    placeholder="100000"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Deadline <span className="text-orange-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Document of Verification Proof <span className="text-orange-500">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={formData.documentUrl}
                  onChange={(e) => setFormData({ ...formData, documentUrl: e.target.value })}
                  className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                  placeholder="https://... (Document URL)"
                />
                <p className="text-xs text-gray-500 mt-1">Upload verification document URL (PDF, image, etc.)</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Campaign Image URL (Optional)
                </label>
                <input
                  type="url"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                  placeholder="https://..."
                />
              </div>
              <div className="flex gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingCampaign(null);
                    setFormData({
                      title: '',
                      description: '',
                      targetAmount: '',
                      deadline: '',
                      fundingType: 'Un pre village student',
                      imageUrl: '',
                      documentUrl: '',
                    });
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors"
                >
                  {editingCampaign ? 'Update' : 'Create'} Campaign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FundingCampaignContent;

