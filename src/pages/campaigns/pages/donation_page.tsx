import { RazorpayError, RazorpayResponse, initiatePayment } from '@/services/razorpayService';
import { Timestamp, addDoc, collection, doc, getDoc, getDocs, orderBy, query, updateDoc } from 'firebase/firestore';
import { ArrowLeft, Calendar, FileText, Heart, Target, Users, X } from 'lucide-react';
// Standalone donation page - no sidebar components (LeftSidebar/RightSidebar)
import { auth, db } from '@/config/firebase';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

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

const DonationPage = () => {
  const { campaignId } = useParams<{ campaignId: string }>();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<FundingCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [donating, setDonating] = useState(false);
  const [donationAmount, setDonationAmount] = useState('');
  const [currentUser, setCurrentUser] = useState<{ uid: string; fullName?: string; profileImage?: string } | null>(null);
  const [showDonationModal, setShowDonationModal] = useState(false);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loadingDonations, setLoadingDonations] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);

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
        navigate('/login');
      }
    });
    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (campaignId) {
      fetchCampaign();
      fetchDonations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  const fetchCampaign = async () => {
    if (!campaignId) return;

    try {
      setLoading(true);
      const campaignDoc = await getDoc(doc(db, 'fundingCampaigns', campaignId));
      
      if (campaignDoc.exists()) {
        const data = campaignDoc.data();
        setCampaign({
          id: campaignDoc.id,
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
      } else {
        alert('Campaign not found');
        navigate('/campaigns');
      }
    } catch (error) {
      console.error('Error fetching campaign:', error);
      alert('Failed to load campaign details');
      navigate('/campaigns');
    } finally {
      setLoading(false);
    }
  };

  const fetchDonations = async () => {
    if (!campaignId) return;

    try {
      setLoadingDonations(true);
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

      setDonations(donationsList);
    } catch (error) {
      console.error('Error fetching donations:', error);
    } finally {
      setLoadingDonations(false);
    }
  };

  const processDonationAfterPayment = async (amount: number, paymentId: string) => {
    if (!currentUser || !campaign) return;

    try {
      setProcessingPayment(true);
      const newCurrentAmount = (campaign.currentAmount || 0) + amount;
      
      // Update campaign amount
      await updateDoc(doc(db, 'fundingCampaigns', campaign.id), {
        currentAmount: newCurrentAmount,
        updatedAt: Timestamp.now(),
      });

      // Store donation record with donor information and payment ID
      const donationsRef = collection(db, 'fundingCampaigns', campaign.id, 'donations');
      await addDoc(donationsRef, {
        userId: currentUser.uid,
        userName: currentUser.fullName || 'Anonymous',
        userImage: currentUser.profileImage || undefined,
        amount: amount,
        paymentId: paymentId,
        donatedAt: Timestamp.now(),
      });

      // Update local state
      setCampaign({ ...campaign, currentAmount: newCurrentAmount });
      setDonationAmount('');
      setShowDonationModal(false);
      
      // Refresh donations list
      await fetchDonations();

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
    
    if (!currentUser || !campaign) {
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
        description: `Donation for ${campaign.title}`,
        prefill: {
          name: currentUser.fullName || 'Donor',
          email: userEmail,
        },
        notes: {
          campaignId: campaign.id,
          campaignTitle: campaign.title,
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

  if (loading) {
    return (
      <div className="fixed inset-0 bg-gray-50 flex items-center justify-center z-[100]" style={{ left: 0, right: 0, marginLeft: 0, width: '100vw' }}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
          <p className="mt-4 text-gray-600">Loading campaign details...</p>
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="fixed inset-0 bg-gray-50 flex items-center justify-center z-[100]" style={{ left: 0, right: 0, marginLeft: 0, width: '100vw' }}>
        <div className="text-center">
          <p className="text-gray-600">Campaign not found</p>
          <button
            onClick={() => navigate('/campaigns')}
            className="mt-4 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700"
          >
            Back to Campaigns
          </button>
        </div>
      </div>
    );
  }

  const progress = getProgressPercentage(campaign.currentAmount, campaign.targetAmount);
  const isCompleted = progress >= 100;
  const isDeadlinePassed = campaign.deadline instanceof Timestamp 
    ? campaign.deadline.toDate() < new Date()
    : new Date(campaign.deadline) < new Date();
  const isActive = campaign.status === 'active' && !isCompleted && !isDeadlinePassed;

  return (
    <div className="fixed inset-0 bg-gray-50 overflow-y-auto z-[100]" style={{ left: 0, right: 0, marginLeft: 0, width: '100vw' }}>
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <button
            onClick={() => navigate('/campaigns')}
            className="flex items-center gap-2 text-gray-600 hover:text-orange-600 transition-colors mb-4"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-medium">Back to Campaigns</span>
          </button>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Heart className="w-6 h-6 text-orange-600" />
            Make a Donation
          </h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          {/* Campaign Details */}
          <div className="space-y-6">
            {/* Campaign Card */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              {campaign.imageUrl && (
                <div className="h-64 bg-gradient-to-r from-orange-500 to-amber-600 overflow-hidden">
                  <img
                    src={campaign.imageUrl}
                    alt={campaign.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="p-6">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex-1">
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">{campaign.title}</h2>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                        {campaign.fundingType}
                      </span>
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        isCompleted ? 'bg-green-100 text-green-700' :
                        isDeadlinePassed ? 'bg-gray-100 text-gray-700' :
                        'bg-orange-100 text-orange-700'
                      }`}>
                        {isCompleted ? 'Completed' : isDeadlinePassed ? 'Expired' : 'Active'}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-gray-700 mb-6 leading-relaxed">{campaign.description}</p>

                {/* Progress Section */}
                <div className="mb-6 p-4 bg-gray-50 rounded-lg">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Raised</p>
                      <p className="text-2xl font-bold text-gray-900">
                        ₹{campaign.currentAmount.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600 mb-1">Target</p>
                      <p className="text-2xl font-bold text-gray-900">
                        ₹{campaign.targetAmount.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-4 mb-2">
                    <div
                      className={`h-4 rounded-full transition-all ${
                        isCompleted ? 'bg-green-500' : 'bg-orange-500'
                      }`}
                      style={{ width: `${progress}%` }}
                    ></div>
                  </div>
                  <p className="text-sm text-gray-600 text-center font-medium">
                    {Math.round(progress)}% Complete
                  </p>
                </div>

                {/* Campaign Details */}
                <div className="space-y-3 border-t border-gray-200 pt-4">
                  <div className="flex items-center gap-3 text-gray-700">
                    <Calendar className="w-5 h-5 text-gray-400" />
                    <div>
                      <p className="text-sm text-gray-500">Deadline</p>
                      <p className="font-semibold">{formatDate(campaign.deadline)}</p>
                    </div>
                  </div>
                  {campaign.documentUrl && (
                    <div className="flex items-center gap-3 text-gray-700">
                      <FileText className="w-5 h-5 text-gray-400" />
                      <div>
                        <p className="text-sm text-gray-500">Verification Document</p>
                        <a 
                          href={campaign.documentUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-orange-600 hover:text-orange-700 underline font-medium"
                        >
                          View Document
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Donation Button */}
          <div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              {isActive ? (
                <div className="text-center">
                  <div className="mb-6">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">Support This Campaign</h3>
                    <p className="text-sm text-gray-600">
                      Help us reach our goal by making a contribution
                    </p>
                  </div>
                  <button
                    onClick={() => setShowDonationModal(true)}
                    className="w-full px-6 py-4 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-colors flex items-center justify-center gap-2 shadow-lg hover:shadow-xl"
                  >
                    <Heart className="w-5 h-5" />
                    Make a Donation
                  </button>
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    {isCompleted ? (
                      <Target className="w-8 h-8 text-green-600" />
                    ) : (
                      <Calendar className="w-8 h-8 text-gray-400" />
                    )}
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    {isCompleted ? 'Goal Achieved!' : 'Campaign Ended'}
                  </h3>
                  <p className="text-sm text-gray-600 mb-4">
                    {isCompleted 
                      ? 'This campaign has reached its funding goal. Thank you to all donors!'
                      : 'This campaign has ended. Thank you for your interest.'}
                  </p>
                  <button
                    onClick={() => navigate('/campaigns')}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                  >
                    View Other Campaigns
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Donors List */}
          {donations.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-orange-600" />
                <h3 className="text-lg font-bold text-gray-900">Recent Donors</h3>
                <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                  {donations.length}
                </span>
              </div>
              {loadingDonations ? (
                <div className="text-center py-8">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
                </div>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {donations.map((donation) => (
                    <div
                      key={donation.id}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center overflow-hidden">
                          {donation.userImage ? (
                            <img
                              src={donation.userImage}
                              alt={donation.userName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-white font-semibold text-sm">
                              {donation.userName.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{donation.userName}</p>
                          <p className="text-xs text-gray-500">
                            {formatDate(donation.donatedAt)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-orange-600">
                          ₹{donation.amount.toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Donation Modal */}
      {showDonationModal && (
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
                  setDonationAmount('');
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="p-6">
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{campaign.title}</h3>
                <p className="text-sm text-gray-600">
                  Your contribution will help us reach our goal of ₹{campaign.targetAmount.toLocaleString('en-IN')}
                </p>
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
                        ₹{((campaign.currentAmount || 0) + parseFloat(donationAmount)).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDonationModal(false);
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
    </div>
  );
};

export default DonationPage;

