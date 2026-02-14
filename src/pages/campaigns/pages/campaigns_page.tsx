import { auth, db } from '@/config/firebase';
import { RazorpayError, RazorpayResponse, initiatePayment } from '@/services/razorpayService';
import { Timestamp, addDoc, collection, doc, getDoc, getDocs, orderBy, query, updateDoc } from 'firebase/firestore';
import { Calendar, DollarSign, FileText, Heart, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';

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

interface Donation {
  id: string;
  userId: string;
  userName: string;
  userImage?: string;
  amount: number;
  donatedAt: Timestamp | Date;
}

const CampaignsPage = () => {
  const [campaigns, setCampaigns] = useState<FundingCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ uid: string; fullName?: string; profileImage?: string } | null>(null);
  const [showDonationModal, setShowDonationModal] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<FundingCampaign | null>(null);
  const [donationAmount, setDonationAmount] = useState('');
  const [donating, setDonating] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [campaignDonations, setCampaignDonations] = useState<Map<string, Donation[]>>(new Map());

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            setCurrentUser({
              uid: user.uid,
              fullName: userData.fullName || user.displayName || 'User',
              profileImage: userData.profileImage || user.photoURL || undefined,
            });
          } else {
            setCurrentUser({
              uid: user.uid,
              fullName: user.displayName || 'User',
              profileImage: user.photoURL || undefined,
            });
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
          setCurrentUser({ uid: user.uid });
        }
      } else {
        setCurrentUser(null);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    fetchCampaigns();
  }, []);

  useEffect(() => {
    if (campaigns.length > 0) {
      campaigns.forEach((campaign) => {
        fetchCampaignDonations(campaign.id);
      });
    }
  }, [campaigns]);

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

  const fetchCampaignDonations = async (campaignId: string) => {
    try {
      const donationsRef = collection(db, 'fundingCampaigns', campaignId, 'donations');
      let donationsQuery;
      
      try {
        donationsQuery = query(donationsRef, orderBy('donatedAt', 'desc'));
      } catch (error) {
        donationsQuery = donationsRef;
      }

      const donationsSnapshot = await getDocs(donationsQuery);
      const donationsList: Donation[] = [];

      donationsSnapshot.forEach((doc) => {
        const data = doc.data();
        donationsList.push({
          id: doc.id,
          userId: data.userId || '',
          userName: data.userName || 'Anonymous',
          userImage: data.userImage,
          amount: data.amount || 0,
          donatedAt: data.donatedAt || Timestamp.now(),
        });
      });

      // Sort by date if orderBy didn't work
      donationsList.sort((a, b) => {
        const aDate = a.donatedAt instanceof Timestamp ? a.donatedAt.toDate().getTime() : new Date(a.donatedAt).getTime();
        const bDate = b.donatedAt instanceof Timestamp ? b.donatedAt.toDate().getTime() : new Date(b.donatedAt).getTime();
        return bDate - aDate;
      });

      setCampaignDonations(prev => new Map(prev.set(campaignId, donationsList.slice(0, 5))));
    } catch (error) {
      console.error('Error fetching donations:', error);
    }
  };

  const handleDonateClick = (campaign: FundingCampaign) => {
    if (!currentUser) {
      alert('Please login to donate');
      return;
    }
    setSelectedCampaign(campaign);
    setShowDonationModal(true);
    setDonationAmount('');
  };

  const processDonationAfterPayment = async (amount: number, paymentId: string) => {
    if (!currentUser || !selectedCampaign) return;

    try {
      setProcessingPayment(true);
      const newCurrentAmount = (selectedCampaign.currentAmount || 0) + amount;
      
      // Update campaign amount
      await updateDoc(doc(db, 'fundingCampaigns', selectedCampaign.id), {
        currentAmount: newCurrentAmount,
        updatedAt: Timestamp.now(),
      });

      // Store donation record with donor information and payment ID
      const donationsRef = collection(db, 'fundingCampaigns', selectedCampaign.id, 'donations');
      await addDoc(donationsRef, {
        userId: currentUser.uid,
        userName: currentUser.fullName || 'Anonymous',
        userImage: currentUser.profileImage || undefined,
        amount: amount,
        paymentId: paymentId,
        donatedAt: Timestamp.now(),
      });

      // Update local state
      setCampaigns(prev => prev.map(c => 
        c.id === selectedCampaign.id 
          ? { ...c, currentAmount: newCurrentAmount }
          : c
      ));
      
      // Refresh donations for this campaign
      await fetchCampaignDonations(selectedCampaign.id);

      setDonationAmount('');
      setShowDonationModal(false);
      setSelectedCampaign(null);

      alert(`Thank you for your donation of ₹${amount.toLocaleString('en-IN')}! Your payment was successful.`);
    } catch (error) {
      console.error('Error processing donation after payment:', error);
      alert('Payment was successful, but there was an error updating the campaign. Please contact support.');
    } finally {
      setProcessingPayment(false);
      setDonating(false);
    }
  };

  const handleDonationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!currentUser || !selectedCampaign) {
      alert('Please login to donate');
      return;
    }

    const amount = parseFloat(donationAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid donation amount');
      return;
    }

    // Get Razorpay key from environment variables
    let razorpayKey = import.meta.env.VITE_RAZORPAY_KEY_ID;
    
    if (!razorpayKey) {
      alert('Payment gateway not configured. Please add VITE_RAZORPAY_KEY_ID to your .env file and restart the server.');
      console.error('Razorpay key not found in environment variables');
      console.log('Available env vars:', Object.keys(import.meta.env).filter(key => key.startsWith('VITE_')));
      return;
    }

    // Trim whitespace from key
    razorpayKey = razorpayKey.trim();

    // Validate key format
    if (!razorpayKey.startsWith('rzp_test_') && !razorpayKey.startsWith('rzp_live_')) {
      alert(`Invalid Razorpay Key ID format.\n\nYour key should start with "rzp_test_" or "rzp_live_".\n\nCurrent key format: "${razorpayKey.substring(0, Math.min(20, razorpayKey.length))}..."\n\nPlease check:\n1. Your .env file has: VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxx\n2. No quotes around the key value\n3. Restart the dev server after updating .env`);
      console.error('Invalid Razorpay key format. Full key:', razorpayKey);
      console.log('Key length:', razorpayKey.length);
      console.log('Key first 20 chars:', razorpayKey.substring(0, 20));
      return;
    }

    try {
      setDonating(true);

      // Get user email for prefill
      let userEmail = '';
      try {
        const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
        if (userDoc.exists()) {
          userEmail = userDoc.data().email || '';
        }
      } catch (error) {
        console.error('Error fetching user email:', error);
      }

      // Convert amount to paise (Razorpay uses smallest currency unit)
      const amountInPaise = Math.round(amount * 100);

      // Initiate Razorpay payment
      await initiatePayment({
        key: razorpayKey,
        amount: amountInPaise,
        currency: 'INR',
        name: 'Allumino',
        description: `Donation for ${selectedCampaign.title}`,
        prefill: {
          name: currentUser.fullName || 'Donor',
          email: userEmail,
        },
        notes: {
          campaignId: selectedCampaign.id,
          campaignTitle: selectedCampaign.title,
          userId: currentUser.uid,
          userName: currentUser.fullName || 'Anonymous',
        },
        theme: {
          color: '#F97316', // Orange color matching app theme
        },
        handler: async (response: RazorpayResponse) => {
          // Payment successful
          console.log('Payment successful:', response);
          await processDonationAfterPayment(amount, response.razorpay_payment_id);
        },
        onPaymentSuccess: (response: RazorpayResponse) => {
          console.log('Payment success callback:', response);
        },
        onPaymentFailure: (error: RazorpayError) => {
          console.error('Payment failed:', error);
          setDonating(false);
          
          let errorMessage = 'Payment failed. ';
          if (error.error.reason === 'user_closed' || error.error.code === 'USER_CLOSED') {
            errorMessage = 'Payment was cancelled.';
          } else if (error.error.description) {
            errorMessage += error.error.description;
          } else {
            errorMessage += 'Please try again.';
          }
          
          alert(errorMessage);
        },
      });
    } catch (error) {
      console.error('Error initiating payment:', error);
      setDonating(false);
      alert('Failed to initiate payment. Please try again.');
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

  const isDeadlinePassed = (deadline: Timestamp | Date) => {
    const deadlineDate = deadline instanceof Timestamp ? deadline.toDate() : new Date(deadline);
    return deadlineDate < new Date();
  };

  if (loading) {
    return (
      <RedditLayout showRightSidebar={false}>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading campaigns...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
              <DollarSign className="w-6 h-6 text-orange-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Funding Campaigns</h1>
              <p className="text-sm text-gray-600 mt-1">
                Support various causes and initiatives by making a donation
              </p>
            </div>
          </div>
        </div>

        {/* Campaigns Grid */}
        {campaigns.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <DollarSign className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No campaigns available</h3>
            <p className="text-sm text-gray-600">
              Check back later for new funding campaigns.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {campaigns.map((campaign) => {
              const progress = getProgressPercentage(campaign.currentAmount, campaign.targetAmount);
              const isCompleted = progress >= 100;
              const isExpired = isDeadlinePassed(campaign.deadline);
              const isActive = campaign.status === 'active' && !isCompleted && !isExpired;

              return (
                <div
                  key={campaign.id}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow overflow-hidden"
                >
                  {/* Campaign Image */}
                  {campaign.imageUrl && (
                    <div className="h-48 bg-gradient-to-r from-orange-500 to-amber-600 overflow-hidden">
                      <img
                        src={campaign.imageUrl}
                        alt={campaign.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-5">
                    {/* Header */}
                    <div className="mb-3">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="text-lg font-bold text-gray-900 flex-1">{campaign.title}</h3>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium flex-shrink-0 ${
                          isCompleted ? 'bg-green-100 text-green-700' :
                          isExpired ? 'bg-gray-100 text-gray-700' :
                          'bg-orange-100 text-orange-700'
                        }`}>
                          {isCompleted ? 'Completed' : isExpired ? 'Expired' : 'Active'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                          {campaign.fundingType}
                        </span>
                      </div>
                    </div>

                    {/* Description */}
                    <p className="text-sm text-gray-600 line-clamp-3 mb-4">{campaign.description}</p>

                    {/* Progress Bar */}
                    <div className="mb-4">
                      <div className="flex justify-between text-xs text-gray-600 mb-2">
                        <span className="font-semibold">Raised: ₹{campaign.currentAmount.toLocaleString('en-IN')}</span>
                        <span className="font-semibold">Target: ₹{campaign.targetAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className={`h-3 rounded-full transition-all ${
                            isCompleted ? 'bg-green-500' : 'bg-orange-500'
                          }`}
                          style={{ width: `${progress}%` }}
                        ></div>
                      </div>
                      <p className="text-xs text-gray-500 mt-1 text-center font-medium">
                        {Math.round(progress)}% Complete
                      </p>
                    </div>

                    {/* Details */}
                    <div className="space-y-2 mb-4 text-sm">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        <span>Deadline: {formatDate(campaign.deadline)}</span>
                      </div>
                      {campaign.documentUrl && (
                        <div className="flex items-center gap-2 text-gray-600">
                          <FileText className="w-4 h-4 text-gray-400" />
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

                    {/* Recent Donors */}
                    {campaignDonations.has(campaign.id) && campaignDonations.get(campaign.id)!.length > 0 && (
                      <div className="mb-4 pb-4 border-b border-gray-200">
                        <div className="flex items-center gap-2 mb-2">
                          <Users className="w-4 h-4 text-gray-400" />
                          <p className="text-xs font-semibold text-gray-600">Recent Donors</p>
                        </div>
                        <div className="space-y-2">
                          {campaignDonations.get(campaign.id)!.slice(0, 3).map((donation) => (
                            <div key={donation.id} className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center overflow-hidden">
                                  {donation.userImage ? (
                                    <img
                                      src={donation.userImage}
                                      alt={donation.userName}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-white font-semibold text-[10px]">
                                      {donation.userName.charAt(0).toUpperCase()}
                                    </span>
                                  )}
                                </div>
                                <span className="text-gray-700 truncate max-w-[120px]">{donation.userName}</span>
                              </div>
                              <span className="font-semibold text-orange-600">
                                ₹{donation.amount.toLocaleString('en-IN')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Donate Button */}
                    {isActive && (
                      <button
                        onClick={() => handleDonateClick(campaign)}
                        className="w-full px-4 py-2.5 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-semibold flex items-center justify-center gap-2"
                      >
                        <Heart className="w-4 h-4" />
                        Donate Now
                      </button>
                    )}
                    {isCompleted && (
                      <div className="w-full px-4 py-2.5 bg-green-100 text-green-700 rounded-lg text-center font-semibold">
                        Goal Achieved! 🎉
                      </div>
                    )}
                    {isExpired && (
                      <div className="w-full px-4 py-2.5 bg-gray-100 text-gray-600 rounded-lg text-center font-semibold">
                        Campaign Ended
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Donation Modal */}
      {showDonationModal && selectedCampaign && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[200] p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Heart className="w-5 h-5 text-orange-600" />
                Make a Donation
              </h2>
              <button
                onClick={() => {
                  setShowDonationModal(false);
                  setSelectedCampaign(null);
                  setDonationAmount('');
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="p-6">
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{selectedCampaign.title}</h3>
                <p className="text-sm text-gray-600 mb-3">
                  {selectedCampaign.description.length > 100 
                    ? selectedCampaign.description.substring(0, 100) + '...'
                    : selectedCampaign.description}
                </p>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-xs text-gray-600">Raised</p>
                    <p className="text-lg font-bold text-gray-900">
                      ₹{selectedCampaign.currentAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-600">Target</p>
                    <p className="text-lg font-bold text-gray-900">
                      ₹{selectedCampaign.targetAmount.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleDonationSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Donation Amount (₹) <span className="text-orange-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={donationAmount}
                    onChange={(e) => setDonationAmount(e.target.value)}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all text-lg font-semibold"
                    placeholder="Enter amount"
                    autoFocus
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Minimum donation: ₹1
                  </p>
                </div>

                {donationAmount && !isNaN(parseFloat(donationAmount)) && parseFloat(donationAmount) > 0 && (
                  <div className="p-4 bg-orange-50 rounded-lg border border-orange-200">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm text-gray-600">Your Donation:</span>
                      <span className="text-lg font-bold text-orange-600">
                        ₹{parseFloat(donationAmount).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">New Total:</span>
                      <span className="font-semibold text-gray-900">
                        ₹{((selectedCampaign.currentAmount || 0) + parseFloat(donationAmount)).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDonationModal(false);
                      setSelectedCampaign(null);
                      setDonationAmount('');
                    }}
                    className="flex-1 px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={donating || processingPayment || !donationAmount || parseFloat(donationAmount) <= 0}
                    className="flex-1 px-4 py-3 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-colors flex items-center justify-center gap-2 disabled:bg-gray-300 disabled:cursor-not-allowed"
                  >
                    {donating || processingPayment ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        {processingPayment ? 'Processing...' : 'Opening Payment...'}
                      </>
                    ) : (
                      <>
                        <Heart className="w-5 h-5" />
                        Donate Now
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </RedditLayout>
  );
};

export default CampaignsPage;
