import { auth, db } from '@/config/firebase';
import { Timestamp, addDoc, collection, doc, getDoc, getDocs, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { Award, Calendar, CheckCircle, Clock, DollarSign, Heart, MapPin, Plus, Search, UserCheck, Users, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';

interface Event {
  id: string;
  title: string;
  description: string;
  date: Timestamp | Date;
  time: string;
  location: string;
  organizer: string;
  organizerId?: string;
  organizerPrn?: string;
  attendees?: string[];
  registeredAttendees?: Array<{
    attendeeId: string;
    attendeePrn: string;
    attendeeName: string;
    attendeeImage?: string;
    registeredAt: Timestamp | Date;
  }>;
  maxAttendees?: number;
  category?: string;
  eventType?: 'sponsorship' | 'judges' | 'general';
  imageUrl?: string;
  createdAt: Timestamp | Date;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  approvedAt?: Timestamp | Date;
  approvedBy?: string;
  lookingForSponsorship?: boolean;
  targetAmount?: number;
  totalFundsRaised?: number;
  sponsors?: Array<{
    sponsorId: string;
    sponsorPrn: string;
    sponsorName: string;
    sponsorImage?: string;
    sponsorRole?: 'admin' | 'alumni';
    amount: number;
    donatedAt: Timestamp | Date;
  }>;
  lookingForJudges?: boolean;
  judgesNeeded?: number;
  judges?: Array<{
    judgeId: string;
    judgePrn: string;
    judgeName: string;
    judgeImage?: string;
    judgeRole?: 'admin' | 'alumni';
    appliedAt: Timestamp | Date;
    status?: 'pending' | 'accepted' | 'rejected';
  }>;
}

interface Donation {
  sponsorId: string;
  sponsorPrn: string;
  sponsorName: string;
  sponsorImage?: string;
  amount: number;
  donatedAt: Timestamp | Date;
}

const EventPage = () => {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterSponsorship, setFilterSponsorship] = useState<string>('all');
  const [categories, setCategories] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<{
    uid: string;
    prnOrStudentId: string;
    fullName: string;
    email: string;
    profileImage?: string;
    role?: string;
  } | null>(null);
  const [isStudent, setIsStudent] = useState(false);
  const [isAlumni, setIsAlumni] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [filterEventType, setFilterEventType] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'browse' | 'my-events'>('browse');
  const [myEvents, setMyEvents] = useState<Event[]>([]);
  const [showCreateEventModal, setShowCreateEventModal] = useState(false);
  const [showEventDetailsModal, setShowEventDetailsModal] = useState<string | null>(null);
  const [showDonateModal, setShowDonateModal] = useState<string | null>(null);
  const [showJudgeSelectionModal, setShowJudgeSelectionModal] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    date: '',
    time: '',
    location: '',
    category: 'General',
    eventType: 'general' as 'sponsorship' | 'judges' | 'general',
    maxAttendees: '',
    imageUrl: '',
    lookingForSponsorship: false,
    targetAmount: '',
    lookingForJudges: false,
    judgesNeeded: '',
  });
  const [donationAmount, setDonationAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          
          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            setCurrentUserData({
              uid: user.uid,
              prnOrStudentId: data.prnOrStudentId || '',
              fullName: data.fullName || '',
              email: data.email || '',
              profileImage: data.profileImage || undefined,
              role: data.role || '',
            });

            // Check if user is admin
            setIsAdmin(data.role === 'admin');

            // Check if user is student or alumni
            if (data.prnOrStudentId) {
              const studentRef = doc(db, 'currentStudents', data.prnOrStudentId);
              const alumniRef = doc(db, 'alumni', data.prnOrStudentId);
              const studentDoc = await getDoc(studentRef);
              const alumniDoc = await getDoc(alumniRef);
              
              setIsStudent(studentDoc.exists());
              setIsAlumni(alumniDoc.exists());
            }
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (currentUser) {
      fetchEvents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, isStudent]);

  const fetchEvents = async () => {
    try {
      const eventsRef = collection(db, 'events');
      let eventsQuery;
      
      try {
        eventsQuery = query(eventsRef, orderBy('date', 'asc'));
      } catch (error) {
        // Fallback if index doesn't exist
        eventsQuery = eventsRef;
      }

      const eventsSnapshot = await getDocs(eventsQuery);
      const eventsList: Event[] = [];
      const categorySet = new Set<string>();

      eventsSnapshot.forEach((doc) => {
        const data = doc.data();
        const eventData: Event = {
          id: doc.id,
          title: data.title || 'Untitled Event',
          description: data.description || '',
          date: data.date || new Date(),
          time: data.time || '',
          location: data.location || '',
          organizer: data.organizer || 'Unknown',
          organizerId: data.organizerId,
          organizerPrn: data.organizerPrn,
          attendees: data.attendees || [],
          maxAttendees: data.maxAttendees,
          category: data.category || 'General',
          imageUrl: data.imageUrl,
          createdAt: data.createdAt || new Date(),
          eventType: data.eventType || 'general',
          approvalStatus: data.approvalStatus || 'pending',
          approvedAt: data.approvedAt,
          approvedBy: data.approvedBy,
          lookingForSponsorship: data.lookingForSponsorship || false,
          targetAmount: data.targetAmount || 0,
          totalFundsRaised: data.totalFundsRaised || 0,
          sponsors: data.sponsors || [],
          lookingForJudges: data.lookingForJudges || false,
          judgesNeeded: data.judgesNeeded || 0,
          judges: data.judges || [],
          registeredAttendees: data.registeredAttendees || [],
        };
        eventsList.push(eventData);
        if (eventData.category) {
          categorySet.add(eventData.category);
        }
      });

      // Sort events by date
      eventsList.sort((a, b) => {
        const aDate = a.date instanceof Timestamp ? a.date.toDate() : new Date(a.date);
        const bDate = b.date instanceof Timestamp ? b.date.toDate() : new Date(b.date);
        return aDate.getTime() - bDate.getTime();
      });

      setEvents(eventsList);
      setCategories(Array.from(categorySet).sort());
      
      // Fetch my events if student
      if (isStudent && currentUserData) {
        fetchMyEvents();
      }
    } catch (error) {
      console.error('Error fetching events:', error);
    }
  };

  const fetchMyEvents = async () => {
    if (!currentUser || !currentUserData) return;
    
    try {
      const eventsRef = collection(db, 'events');
      const eventsQuery = query(
        eventsRef,
        where('organizerId', '==', currentUser.uid)
      );
      const eventsSnapshot = await getDocs(eventsQuery);
      const myEventsList: Event[] = [];

      eventsSnapshot.forEach((doc) => {
        const data = doc.data();
        const eventData: Event = {
          id: doc.id,
          title: data.title || 'Untitled Event',
          description: data.description || '',
          date: data.date || new Date(),
          time: data.time || '',
          location: data.location || '',
          organizer: data.organizer || 'Unknown',
          organizerId: data.organizerId,
          organizerPrn: data.organizerPrn,
          attendees: data.attendees || [],
          maxAttendees: data.maxAttendees,
          category: data.category || 'General',
          imageUrl: data.imageUrl,
          createdAt: data.createdAt || new Date(),
          eventType: data.eventType || 'general',
          approvalStatus: data.approvalStatus || 'pending',
          approvedAt: data.approvedAt,
          approvedBy: data.approvedBy,
          lookingForSponsorship: data.lookingForSponsorship || false,
          targetAmount: data.targetAmount || 0,
          totalFundsRaised: data.totalFundsRaised || 0,
          sponsors: data.sponsors || [],
          lookingForJudges: data.lookingForJudges || false,
          judgesNeeded: data.judgesNeeded || 0,
          judges: data.judges || [],
          registeredAttendees: data.registeredAttendees || [],
        };
        myEventsList.push(eventData);
      });

      // Sort by creation date (newest first)
      myEventsList.sort((a, b) => {
        const aDate = a.createdAt instanceof Timestamp ? a.createdAt.toDate() : new Date(a.createdAt);
        const bDate = b.createdAt instanceof Timestamp ? b.createdAt.toDate() : new Date(b.createdAt);
        return bDate.getTime() - aDate.getTime();
      });

      setMyEvents(myEventsList);
    } catch (error) {
      console.error('Error fetching my events:', error);
    }
  };

  const formatDate = (date: Timestamp | Date) => {
    const dateObj = date instanceof Timestamp ? date.toDate() : new Date(date);
    return dateObj.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const isUpcoming = (date: Timestamp | Date) => {
    const dateObj = date instanceof Timestamp ? date.toDate() : new Date(date);
    return dateObj >= new Date();
  };

  const handleCreateEvent = async () => {
    if (!currentUser || !currentUserData || !isStudent) {
      setError('Only students can create events');
      return;
    }

    if (!eventForm.title.trim() || !eventForm.description.trim() || !eventForm.date || !eventForm.time || !eventForm.location) {
      setError('Please fill in all required fields');
      return;
    }

    try {
      const eventData: {
        title: string;
        description: string;
        date: Timestamp;
        time: string;
        location: string;
        organizer: string;
        organizerId: string;
        organizerPrn: string;
        category: string;
        eventType: 'sponsorship' | 'judges' | 'general';
        approvalStatus: 'pending';
        lookingForSponsorship: boolean;
        totalFundsRaised: number;
        sponsors: Donation[];
        attendees: string[];
        registeredAttendees: Array<{
          attendeeId: string;
          attendeePrn: string;
          attendeeName: string;
          attendeeImage?: string;
          registeredAt: Timestamp;
        }>;
        createdAt: Timestamp;
        maxAttendees?: number;
        imageUrl?: string;
        targetAmount?: number;
        lookingForJudges?: boolean;
        judgesNeeded?: number;
        judges?: Array<{
          judgeId: string;
          judgePrn: string;
          judgeName: string;
          judgeImage?: string;
          judgeRole?: 'admin' | 'alumni';
          appliedAt: Timestamp;
          status?: 'pending' | 'accepted' | 'rejected';
        }>;
      } = {
        title: eventForm.title.trim(),
        description: eventForm.description.trim(),
        date: Timestamp.fromDate(new Date(eventForm.date)),
        time: eventForm.time,
        location: eventForm.location.trim(),
        organizer: currentUserData.fullName,
        organizerId: currentUser.uid,
        organizerPrn: currentUserData.prnOrStudentId,
        category: eventForm.category,
        eventType: eventForm.eventType,
        approvalStatus: 'pending' as const,
        lookingForSponsorship: eventForm.lookingForSponsorship || eventForm.eventType === 'sponsorship',
        totalFundsRaised: 0,
        sponsors: [],
        attendees: [],
        registeredAttendees: [] as Array<{
          attendeeId: string;
          attendeePrn: string;
          attendeeName: string;
          attendeeImage?: string;
          registeredAt: Timestamp;
        }>,
        createdAt: Timestamp.now(),
      };

      // Only add optional fields if they have values
      if (eventForm.maxAttendees) {
        eventData.maxAttendees = parseInt(eventForm.maxAttendees);
      }
      if (eventForm.imageUrl.trim()) {
        eventData.imageUrl = eventForm.imageUrl.trim();
      }
      if ((eventForm.lookingForSponsorship || eventForm.eventType === 'sponsorship') && eventForm.targetAmount) {
        eventData.targetAmount = parseFloat(eventForm.targetAmount);
      }
      if (eventForm.eventType === 'judges' || eventForm.lookingForJudges) {
        eventData.lookingForJudges = true;
        if (eventForm.judgesNeeded) {
          eventData.judgesNeeded = parseInt(eventForm.judgesNeeded);
        }
        eventData.judges = [] as Array<{
          judgeId: string;
          judgePrn: string;
          judgeName: string;
          judgeImage?: string;
          judgeRole?: 'admin' | 'alumni';
          appliedAt: Timestamp;
          status?: 'pending' | 'accepted' | 'rejected';
        }>;
      }

      await addDoc(collection(db, 'events'), eventData);
      
      setSuccess('Event created successfully!');
      setShowCreateEventModal(false);
      setEventForm({
        title: '',
        description: '',
        date: '',
        time: '',
        location: '',
        category: 'General',
        eventType: 'general',
        maxAttendees: '',
        imageUrl: '',
        lookingForSponsorship: false,
        targetAmount: '',
        lookingForJudges: false,
        judgesNeeded: '',
      });
      fetchEvents();
    } catch (error) {
      console.error('Error creating event:', error);
      setError('Failed to create event. Please try again.');
    }
  };

  const handleDonate = async () => {
    if (!currentUser || !currentUserData || (!isAlumni && !isAdmin) || !selectedEvent) {
      setError('Only alumni and admins can sponsor events');
      return;
    }

    const amount = parseFloat(donationAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Please enter a valid donation amount');
      return;
    }

    try {
      const eventRef = doc(db, 'events', selectedEvent.id);
      const eventDoc = await getDoc(eventRef);
      
      if (!eventDoc.exists()) {
        setError('Event not found');
        return;
      }

      const eventData = eventDoc.data();
      const currentSponsors: Donation[] = (eventData.sponsors || []) as Donation[];
      const currentTotal = eventData.totalFundsRaised || 0;

      // Check if alumni has already donated
      const existingDonationIndex = currentSponsors.findIndex(
        (sponsor) => sponsor.sponsorPrn === currentUserData.prnOrStudentId
      );

      const newDonation: Donation & { sponsorRole?: string } = {
        sponsorId: currentUser.uid,
        sponsorPrn: currentUserData.prnOrStudentId,
        sponsorName: currentUserData.fullName,
        sponsorImage: currentUserData.profileImage || undefined,
        sponsorRole: isAdmin ? 'admin' : 'alumni',
        amount: amount,
        donatedAt: Timestamp.now(),
      };

      let updatedSponsors: Donation[];
      let updatedTotal: number;

      if (existingDonationIndex >= 0) {
        // Update existing donation
        updatedSponsors = [...currentSponsors];
        const oldAmount = updatedSponsors[existingDonationIndex].amount;
        updatedSponsors[existingDonationIndex] = newDonation;
        updatedTotal = currentTotal - oldAmount + amount;
      } else {
        // Add new donation
        updatedSponsors = [...currentSponsors, newDonation];
        updatedTotal = currentTotal + amount;
      }

      await updateDoc(eventRef, {
        sponsors: updatedSponsors,
        totalFundsRaised: updatedTotal,
      });

      setSuccess(`Successfully ${existingDonationIndex >= 0 ? 'updated' : 'donated'} ₹${amount.toFixed(2)}!`);
      setShowDonateModal(null);
      setDonationAmount('');
      setSelectedEvent(null);
      fetchEvents();
    } catch (error) {
      console.error('Error donating to event:', error);
      setError('Failed to process donation. Please try again.');
    }
  };

  const getMyDonation = (event: Event): number | null => {
    if (!currentUserData || !event.sponsors) return null;
    const myDonation = event.sponsors.find(sponsor => sponsor.sponsorId === currentUserData.uid);
    return myDonation ? myDonation.amount : null;
  };

  const handleRegisterForEvent = async (event: Event) => {
    if (!currentUser || !currentUserData || (!isAlumni && !isAdmin)) {
      setError('Only alumni and admins can register for events');
      return;
    }

    try {
      const eventRef = doc(db, 'events', event.id);
      const eventDoc = await getDoc(eventRef);
      
      if (!eventDoc.exists()) {
        setError('Event not found');
        return;
      }

      const eventData = eventDoc.data();
      const currentRegistered = (eventData.registeredAttendees || []) as Array<{
        attendeeId: string;
        attendeePrn: string;
        attendeeName: string;
        attendeeImage?: string;
        registeredAt: Timestamp;
      }>;
      
      // Check if already registered
      const alreadyRegistered = currentRegistered.find(
        (attendee) => attendee.attendeeId === currentUser.uid
      );

      if (alreadyRegistered) {
        setError('You are already registered for this event');
        return;
      }

      // Check max attendees
      if (event.maxAttendees && currentRegistered.length >= event.maxAttendees) {
        setError('Event is full. Maximum attendees reached.');
        return;
      }

      const newAttendee = {
        attendeeId: currentUser.uid,
        attendeePrn: currentUserData.prnOrStudentId || '',
        attendeeName: currentUserData.fullName,
        attendeeImage: currentUserData.profileImage || undefined,
        registeredAt: Timestamp.now(),
      };

      await updateDoc(eventRef, {
        registeredAttendees: [...currentRegistered, newAttendee],
      });

      setSuccess('Successfully registered for the event!');
      fetchEvents();
    } catch (error) {
      console.error('Error registering for event:', error);
      setError('Failed to register for event. Please try again.');
    }
  };

  const isRegisteredForEvent = (event: Event): boolean => {
    if (!currentUser || !event.registeredAttendees) return false;
    return event.registeredAttendees.some(attendee => attendee.attendeeId === currentUser.uid);
  };

  const handleApplyAsJudge = async (event: Event) => {
    if (!currentUser || !currentUserData || (!isAlumni && !isAdmin)) {
      setError('Only alumni and admins can apply as judges');
      return;
    }

    try {
      const eventRef = doc(db, 'events', event.id);
      const eventDoc = await getDoc(eventRef);
      
      if (!eventDoc.exists()) {
        setError('Event not found');
        return;
      }

      const eventData = eventDoc.data();
      const currentJudges = (eventData.judges || []) as Array<{
        judgeId: string;
        judgePrn: string;
        judgeName: string;
        judgeImage?: string;
        judgeRole?: 'admin' | 'alumni';
        appliedAt: Timestamp;
        status?: 'pending' | 'accepted' | 'rejected';
      }>;
      
      // Check if already applied
      const alreadyApplied = currentJudges.find(
        (judge) => judge.judgeId === currentUser.uid
      );

      if (alreadyApplied) {
        setError('You have already applied as a judge for this event');
        return;
      }

      const newJudge = {
        judgeId: currentUser.uid,
        judgePrn: currentUserData.prnOrStudentId || '',
        judgeName: currentUserData.fullName,
        judgeImage: currentUserData.profileImage || undefined,
        judgeRole: isAdmin ? 'admin' : 'alumni',
        appliedAt: Timestamp.now(),
        status: 'pending' as const,
      };

      await updateDoc(eventRef, {
        judges: [...currentJudges, newJudge],
      });

      setSuccess('Successfully applied as a judge!');
      fetchEvents();
      if (isStudent) {
        fetchMyEvents();
      }
    } catch (error) {
      console.error('Error applying as judge:', error);
      setError('Failed to apply as judge. Please try again.');
    }
  };

  const handleAcceptJudge = async (eventId: string, judgeId: string) => {
    if (!currentUser || !isStudent) {
      setError('Only event organizers can accept judges');
      return;
    }

    try {
      const eventRef = doc(db, 'events', eventId);
      const eventDoc = await getDoc(eventRef);
      
      if (!eventDoc.exists()) {
        setError('Event not found');
        return;
      }

      const eventData = eventDoc.data();
      const currentJudges = (eventData.judges || []) as Array<{
        judgeId: string;
        judgePrn: string;
        judgeName: string;
        judgeImage?: string;
        judgeRole?: 'admin' | 'alumni';
        appliedAt: Timestamp;
        status?: 'pending' | 'accepted' | 'rejected';
      }>;
      
      const updatedJudges = currentJudges.map((judge) => {
        if (judge.judgeId === judgeId) {
          return { ...judge, status: 'accepted' as const };
        }
        return judge;
      });

      await updateDoc(eventRef, {
        judges: updatedJudges,
      });

      setSuccess('Judge accepted successfully!');
      fetchEvents();
      fetchMyEvents();
    } catch (error) {
      console.error('Error accepting judge:', error);
      setError('Failed to accept judge. Please try again.');
    }
  };

  const handleRejectJudge = async (eventId: string, judgeId: string) => {
    if (!currentUser || !isStudent) {
      setError('Only event organizers can reject judges');
      return;
    }

    try {
      const eventRef = doc(db, 'events', eventId);
      const eventDoc = await getDoc(eventRef);
      
      if (!eventDoc.exists()) {
        setError('Event not found');
        return;
      }

      const eventData = eventDoc.data();
      const currentJudges = (eventData.judges || []) as Array<{
        judgeId: string;
        judgePrn: string;
        judgeName: string;
        judgeImage?: string;
        judgeRole?: 'admin' | 'alumni';
        appliedAt: Timestamp;
        status?: 'pending' | 'accepted' | 'rejected';
      }>;
      
      const updatedJudges = currentJudges.map((judge) => {
        if (judge.judgeId === judgeId) {
          return { ...judge, status: 'rejected' as const };
        }
        return judge;
      });

      await updateDoc(eventRef, {
        judges: updatedJudges,
      });

      setSuccess('Judge rejected successfully!');
      fetchEvents();
      fetchMyEvents();
    } catch (error) {
      console.error('Error rejecting judge:', error);
      setError('Failed to reject judge. Please try again.');
    }
  };

  const hasAppliedAsJudge = (event: Event): boolean => {
    if (!currentUser || !event.judges) return false;
    return event.judges.some(judge => judge.judgeId === currentUser.uid);
  };

  const filteredEvents = events.filter((event) => {
    // Only show approved events on the main browse page
    if (activeTab === 'browse' && event.approvalStatus !== 'approved') {
      return false;
    }

    const matchesSearch =
      event.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.organizer.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory = filterCategory === 'all' || event.category === filterCategory;
    
    const matchesEventType = 
      filterEventType === 'all' || 
      event.eventType === filterEventType ||
      (filterEventType === 'sponsorship' && event.lookingForSponsorship) ||
      (filterEventType === 'judges' && event.lookingForJudges);
    
    const matchesSponsorship = 
      filterSponsorship === 'all' || 
      (filterSponsorship === 'seeking' && event.lookingForSponsorship) ||
      (filterSponsorship === 'not-seeking' && !event.lookingForSponsorship);

    return matchesSearch && matchesCategory && matchesEventType && matchesSponsorship;
  });

  const upcomingEvents = filteredEvents.filter((event) => isUpcoming(event.date));
  const pastEvents = filteredEvents.filter((event) => !isUpcoming(event.date));

  if (loading) {
    return (
      <RedditLayout showRightSidebar={false}>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading events...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Messages */}
          {error && (
            <div className="mb-4 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg">
              <div className="flex items-center justify-between">
                <p className="text-sm text-red-800">{error}</p>
                <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {success && (
            <div className="mb-4 bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg">
              <div className="flex items-center justify-between">
                <p className="text-sm text-green-800">{success}</p>
                <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2 flex items-center gap-3">
                <Calendar className="w-8 h-8 text-orange-600" />
                Events
              </h1>
              <p className="text-gray-600">
                {isStudent 
                  ? 'Create and manage college events. Seek sponsorship, judges, or organize general events.' 
                  : isAlumni || isAdmin
                  ? 'Discover college events, sponsor them, volunteer as judges, or participate in general events'
                  : 'Discover and join upcoming events in your community'}
              </p>
            </div>
            {isStudent && (
              <button 
                onClick={() => setShowCreateEventModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
              >
                <Plus className="w-5 h-5" />
                Create Event
              </button>
            )}
          </div>

          {/* Tabs for Students */}
          {isStudent && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
              <div className="flex gap-4 border-b border-gray-200">
                <button
                  onClick={() => setActiveTab('browse')}
                  className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                    activeTab === 'browse'
                      ? 'text-orange-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Browse Events
                  {activeTab === 'browse' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('my-events')}
                  className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                    activeTab === 'my-events'
                      ? 'text-orange-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  My Events
                  {myEvents.filter(e => e.approvalStatus === 'pending').length > 0 && (
                    <span className="ml-2 px-2 py-0.5 bg-yellow-600 text-white rounded-full text-xs">
                      {myEvents.filter(e => e.approvalStatus === 'pending').length}
                    </span>
                  )}
                  {activeTab === 'my-events' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Search and Filter - Only show on browse tab */}
          {activeTab === 'browse' && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
            <div className="flex flex-col gap-5">
              <div className="flex-1 relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search events..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-12 pr-4 py-3.5 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="relative">
                  <label className="block text-xs font-semibold text-gray-700 mb-2.5 uppercase tracking-wider">
                    Event Type
                  </label>
                  <div className="relative group">
                    <select
                      value={filterEventType}
                      onChange={(e) => setFilterEventType(e.target.value)}
                      className="w-full px-4 py-3.5 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 appearance-none bg-white shadow-sm hover:shadow-md hover:border-gray-300 cursor-pointer font-medium text-gray-800 text-sm"
                    >
                      <option value="all">All Types</option>
                      <option value="sponsorship">Seeking Sponsorship</option>
                      <option value="judges">Seeking Judges</option>
                      <option value="general">General Events</option>
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none">
                      <svg className="w-5 h-5 text-gray-500 group-hover:text-orange-600 transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
                <div className="relative">
                  <label className="block text-xs font-semibold text-gray-700 mb-2.5 uppercase tracking-wider">
                    Category
                  </label>
                  <div className="relative group">
                    <select
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                      className="w-full px-4 py-3.5 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 appearance-none bg-white shadow-sm hover:shadow-md hover:border-gray-300 cursor-pointer font-medium text-gray-800 text-sm"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none">
                      <svg className="w-5 h-5 text-gray-500 group-hover:text-orange-600 transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
                {(isAlumni || isAdmin) && (
                  <div className="relative">
                    <label className="block text-xs font-semibold text-gray-700 mb-2.5 uppercase tracking-wider">
                      Sponsorship
                    </label>
                    <div className="relative group">
                      <select
                        value={filterSponsorship}
                        onChange={(e) => setFilterSponsorship(e.target.value)}
                        className="w-full px-4 py-3.5 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 appearance-none bg-white shadow-sm hover:shadow-md hover:border-gray-300 cursor-pointer font-medium text-gray-800 text-sm"
                      >
                        <option value="all">All Events</option>
                        <option value="seeking">Seeking Sponsorship</option>
                        <option value="not-seeking">Not Seeking</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none">
                        <svg className="w-5 h-5 text-gray-500 group-hover:text-orange-600 transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          )}

          {/* My Events Section for Students */}
          {isStudent && activeTab === 'my-events' && (
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">My Organized Events</h2>
              {myEvents.length === 0 ? (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No events created</h3>
                  <p className="text-gray-600 mb-4">You haven't created any events yet.</p>
                  <button
                    onClick={() => setShowCreateEventModal(true)}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                  >
                    Create Your First Event
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {myEvents.map((event) => (
                    <div
                      key={event.id}
                      className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
                    >
                      {event.imageUrl && (
                        <div className="h-48 bg-gradient-to-r from-orange-500 to-orange-600">
                          <img
                            src={event.imageUrl}
                            alt={event.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="p-6">
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                          {event.approvalStatus === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-xs font-medium">
                              <Clock className="w-3 h-3" />
                              Pending Approval
                            </span>
                          )}
                          {event.approvalStatus === 'approved' && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                              <UserCheck className="w-3 h-3" />
                              Approved
                            </span>
                          )}
                          {event.approvalStatus === 'rejected' && (
                            <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                              <X className="w-3 h-3" />
                              Rejected
                            </span>
                          )}
                          {event.category && (
                            <span className="inline-block px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                              {event.category}
                            </span>
                          )}
                        </div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">{event.title}</h3>
                        <p className="text-sm text-gray-600 mb-4 line-clamp-2">{event.description}</p>
                        
                        <div className="space-y-2 mb-4">
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Calendar className="w-4 h-4 text-orange-600" />
                            <span>{formatDate(event.date)}</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <MapPin className="w-4 h-4 text-orange-600" />
                            <span className="truncate">{event.location}</span>
                          </div>
                        </div>

                        {event.lookingForJudges && event.approvalStatus === 'approved' && (
                          <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-semibold text-orange-800">Judges</span>
                              <span className="text-xs text-orange-700">
                                {event.judges?.filter((j) => j.status === 'accepted').length || 0} / {event.judgesNeeded || 0} accepted
                              </span>
                            </div>
                            {event.judges && event.judges.length > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedEvent(event);
                                  setShowJudgeSelectionModal(event.id);
                                }}
                                className="w-full mt-2 px-3 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                              >
                                Manage Judges ({event.judges.filter((j) => j.status === 'pending').length} pending)
                              </button>
                            )}
                          </div>
                        )}

                        <button 
                          onClick={() => {
                            setSelectedEvent(event);
                            setShowEventDetailsModal(event.id);
                          }}
                          className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Upcoming Events */}
          {activeTab === 'browse' && upcomingEvents.length > 0 && (
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Upcoming Events</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {upcomingEvents.map((event) => (
                  <div
                    key={event.id}
                    className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
                  >
                    {event.imageUrl && (
                      <div className="h-48 bg-gradient-to-r from-orange-500 to-orange-600">
                        <img
                          src={event.imageUrl}
                          alt={event.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-6">
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        {event.category && (
                          <span className="inline-block px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                            {event.category}
                          </span>
                        )}
                        {event.eventType === 'sponsorship' && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-xs font-medium">
                            <DollarSign className="w-3 h-3" />
                            Seeking Sponsorship
                          </span>
                        )}
                        {event.eventType === 'judges' && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                            <Award className="w-3 h-3" />
                            Seeking Judges
                          </span>
                        )}
                        {event.eventType === 'general' && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                            <Users className="w-3 h-3" />
                            General Event
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl font-semibold text-gray-900 mb-2">{event.title}</h3>
                      <p className="text-sm text-gray-600 mb-4 line-clamp-2">{event.description}</p>
                      
                      <div className="space-y-2 mb-4">
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Calendar className="w-4 h-4 text-orange-600" />
                          <span>{formatDate(event.date)}</span>
                        </div>
                        {event.time && (
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Clock className="w-4 h-4 text-orange-600" />
                            <span>{event.time}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <MapPin className="w-4 h-4 text-orange-600" />
                          <span className="truncate">{event.location}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Users className="w-4 h-4 text-orange-600" />
                          <span>
                            {event.registeredAttendees?.length || 0}
                            {event.maxAttendees ? ` / ${event.maxAttendees}` : ''} attendees
                          </span>
                        </div>
                      </div>

                      {event.lookingForSponsorship && (
                        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <DollarSign className="w-4 h-4 text-yellow-600" />
                            <span className="text-sm font-semibold text-yellow-800">Seeking Sponsorship</span>
                          </div>
                          <div className="text-xs text-yellow-700">
                            <div>Target: ₹{event.targetAmount?.toLocaleString('en-IN') || '0'}</div>
                            <div className="mt-1">
                              Raised: ₹{(event.totalFundsRaised || 0).toLocaleString('en-IN')} 
                              ({event.targetAmount ? Math.round(((event.totalFundsRaised || 0) / event.targetAmount) * 100) : 0}%)
                            </div>
                            {event.targetAmount && (event.totalFundsRaised || 0) < event.targetAmount && (
                              <div className="mt-2 w-full bg-yellow-200 rounded-full h-2">
                                <div 
                                  className="bg-yellow-600 h-2 rounded-full transition-all"
                                  style={{ 
                                    width: `${Math.min(((event.totalFundsRaised || 0) / event.targetAmount) * 100, 100)}%` 
                                  }}
                                ></div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {event.lookingForJudges && (
                        <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <Award className="w-4 h-4 text-orange-600" />
                            <span className="text-sm font-semibold text-orange-800">Seeking Judges</span>
                          </div>
                          <div className="text-xs text-orange-700">
                            <div>
                              Needed: {event.judgesNeeded || 0} | 
                              Applied: {event.judges?.length || 0} | 
                              Accepted: {event.judges?.filter((j) => j.status === 'accepted').length || 0}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {(isAlumni || isAdmin) && event.lookingForSponsorship && (
                          <button 
                            onClick={() => {
                              setSelectedEvent(event);
                              setShowDonateModal(event.id);
                              const myDonation = getMyDonation(event);
                              setDonationAmount(myDonation ? myDonation.toString() : '');
                            }}
                            className="flex-1 min-w-[140px] px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium flex items-center justify-center gap-2"
                          >
                            <Heart className="w-4 h-4" />
                            {getMyDonation(event) ? 'Update Donation' : 'Sponsor Event'}
                          </button>
                        )}
                        {event.eventType === 'judges' && (isAlumni || isAdmin) && !hasAppliedAsJudge(event) && (
                          <button 
                            onClick={() => handleApplyAsJudge(event)}
                            className="flex-1 min-w-[140px] px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium flex items-center justify-center gap-2"
                          >
                            <Award className="w-4 h-4" />
                            Apply as Judge
                          </button>
                        )}
                        {event.eventType === 'judges' && (isAlumni || isAdmin) && hasAppliedAsJudge(event) && (
                          <button 
                            disabled
                            className="flex-1 min-w-[140px] px-4 py-2 bg-gray-300 text-gray-500 rounded-lg cursor-not-allowed text-sm font-medium flex items-center justify-center gap-2"
                          >
                            <Award className="w-4 h-4" />
                            Applied
                          </button>
                        )}
                        {event.eventType === 'general' && (isAlumni || isAdmin) && (
                          <button 
                            onClick={() => {
                              if (isRegisteredForEvent(event)) {
                                setError('You are already registered for this event');
                              } else {
                                handleRegisterForEvent(event);
                              }
                            }}
                            disabled={isRegisteredForEvent(event) || !!(event.maxAttendees && (event.registeredAttendees?.length || 0) >= event.maxAttendees)}
                            className={`flex-1 min-w-[140px] px-4 py-2 rounded-lg transition-colors text-sm font-medium flex items-center justify-center gap-2 ${
                              isRegisteredForEvent(event)
                                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                : (event.maxAttendees && (event.registeredAttendees?.length || 0) >= event.maxAttendees)
                                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                : 'bg-orange-600 text-white hover:bg-orange-700'
                            }`}
                          >
                            <UserCheck className="w-4 h-4" />
                            {isRegisteredForEvent(event) ? 'Registered' : 'Register'}
                          </button>
                        )}
                        <button 
                          onClick={() => {
                            setSelectedEvent(event);
                            setShowEventDetailsModal(event.id);
                          }}
                          className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Past Events */}
          {activeTab === 'browse' && pastEvents.length > 0 && (
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Past Events</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {pastEvents.map((event) => (
                  <div
                    key={event.id}
                    className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden opacity-75 hover:opacity-100 transition-opacity"
                  >
                    {event.imageUrl && (
                      <div className="h-48 bg-gradient-to-r from-gray-400 to-gray-600">
                        <img
                          src={event.imageUrl}
                          alt={event.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-6">
                      {event.category && (
                        <span className="inline-block px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-medium mb-3">
                          {event.category}
                        </span>
                      )}
                      <h3 className="text-xl font-semibold text-gray-900 mb-2">{event.title}</h3>
                      <p className="text-sm text-gray-600 mb-4 line-clamp-2">{event.description}</p>
                      
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Calendar className="w-4 h-4 text-gray-500" />
                          <span>{formatDate(event.date)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <MapPin className="w-4 h-4 text-gray-500" />
                          <span className="truncate">{event.location}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'browse' && filteredEvents.length === 0 && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No events found</h3>
              <p className="text-gray-600">
                {searchQuery || filterCategory !== 'all'
                  ? 'Try adjusting your search or filters'
                  : 'No events available at the moment'}
              </p>
            </div>
          )}
        </div>

      {/* Create Event Modal */}
      {showCreateEventModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-orange-600" />
                  Create Event
                </h3>
                <button
                  onClick={() => {
                    setShowCreateEventModal(false);
                    setEventForm({
                      title: '',
                      description: '',
                      date: '',
                      time: '',
                      location: '',
                      category: 'General',
                      eventType: 'general',
                      maxAttendees: '',
                      imageUrl: '',
                      lookingForSponsorship: false,
                      targetAmount: '',
                      lookingForJudges: false,
                      judgesNeeded: '',
                    });
                    setError(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateEvent();
              }}
              className="p-6 space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Event Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                  placeholder="e.g., Annual Tech Fest 2024"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  value={eventForm.description}
                  onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                  rows={4}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800 resize-none"
                  placeholder="Describe your event..."
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={eventForm.date}
                    onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={eventForm.time}
                    onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Location <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={eventForm.location}
                  onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                  placeholder="e.g., College Auditorium"
                />
              </div>
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Event Type <span className="text-red-500">*</span>
                </label>
                <div className="relative group">
                  <select
                    required
                    value={eventForm.eventType}
                    onChange={(e) => {
                      const newType = e.target.value as 'sponsorship' | 'judges' | 'general';
                      setEventForm({ 
                        ...eventForm, 
                        eventType: newType,
                        lookingForSponsorship: newType === 'sponsorship',
                        lookingForJudges: newType === 'judges',
                      });
                    }}
                    className="w-full px-4 py-3 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 appearance-none bg-white shadow-sm hover:shadow-md hover:border-gray-300 cursor-pointer font-medium text-gray-800 text-sm"
                  >
                    <option value="general">General Event (Alumni can participate)</option>
                    <option value="sponsorship">Seeking Sponsorship/Funding</option>
                    <option value="judges">Seeking Judges</option>
                  </select>
                  <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none top-8">
                    <svg className="w-5 h-5 text-gray-500 group-hover:text-orange-600 transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  {eventForm.eventType === 'sponsorship' && 'Alumni and admins can sponsor this event'}
                  {eventForm.eventType === 'judges' && 'Alumni and admins can volunteer as judges'}
                  {eventForm.eventType === 'general' && 'Alumni and admins can register to participate'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Category
                  </label>
                  <div className="relative group">
                    <select
                      value={eventForm.category}
                      onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                      className="w-full px-4 py-3 pr-11 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 appearance-none bg-white shadow-sm hover:shadow-md hover:border-gray-300 cursor-pointer font-medium text-gray-800 text-sm"
                    >
                      <option value="General">General</option>
                      <option value="Technical">Technical</option>
                      <option value="Cultural">Cultural</option>
                      <option value="Sports">Sports</option>
                      <option value="Workshop">Workshop</option>
                      <option value="Seminar">Seminar</option>
                      <option value="Competition">Competition</option>
                      <option value="Other">Other</option>
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none top-8">
                      <svg className="w-5 h-5 text-gray-500 group-hover:text-orange-600 transition-colors duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Max Attendees
                  </label>
                  <input
                    type="number"
                    value={eventForm.maxAttendees}
                    onChange={(e) => setEventForm({ ...eventForm, maxAttendees: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                    placeholder="Optional"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Event Image URL
                </label>
                <input
                  type="url"
                  value={eventForm.imageUrl}
                  onChange={(e) => setEventForm({ ...eventForm, imageUrl: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                  placeholder="https://..."
                />
              </div>
              {(eventForm.eventType === 'sponsorship' || eventForm.lookingForSponsorship) && (
                <div className="border-t border-gray-200 pt-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Target Amount (₹) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required={eventForm.eventType === 'sponsorship'}
                      value={eventForm.targetAmount}
                      onChange={(e) => setEventForm({ ...eventForm, targetAmount: e.target.value })}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                      placeholder="e.g., 50000"
                      min="0"
                      step="0.01"
                    />
                    <p className="text-xs text-gray-500 mt-1">Alumni and admins can sponsor your event by donating funds</p>
                  </div>
                </div>
              )}

              {eventForm.eventType === 'judges' && (
                <div className="border-t border-gray-200 pt-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Number of Judges Needed <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      value={eventForm.judgesNeeded}
                      onChange={(e) => setEventForm({ ...eventForm, judgesNeeded: e.target.value })}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all duration-200 shadow-sm hover:shadow-md hover:border-gray-300 text-sm font-medium text-gray-800"
                      placeholder="e.g., 3"
                      min="1"
                    />
                    <p className="text-xs text-gray-500 mt-1">Alumni and admins can volunteer as judges for your event</p>
                  </div>
                </div>
              )}
              <div className="flex gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateEventModal(false);
                    setEventForm({
                      title: '',
                      description: '',
                      date: '',
                      time: '',
                      location: '',
                      category: 'General',
                      eventType: 'general',
                      maxAttendees: '',
                      imageUrl: '',
                      lookingForSponsorship: false,
                      targetAmount: '',
                      lookingForJudges: false,
                      judgesNeeded: '',
                    });
                    setError(null);
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors"
                >
                  Create Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Event Details Modal */}
      {showEventDetailsModal && selectedEvent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">{selectedEvent.title}</h3>
                <button
                  onClick={() => {
                    setShowEventDetailsModal(null);
                    setSelectedEvent(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-6">
              {selectedEvent.imageUrl && (
                <div className="h-64 bg-gradient-to-r from-orange-500 to-orange-600 rounded-lg overflow-hidden">
                  <img
                    src={selectedEvent.imageUrl}
                    alt={selectedEvent.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Description</h4>
                <p className="text-sm text-gray-600 whitespace-pre-line">{selectedEvent.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Date & Time</h4>
                  <div className="space-y-1 text-sm text-gray-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4" />
                      <span>{formatDate(selectedEvent.date)}</span>
                    </div>
                    {selectedEvent.time && (
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        <span>{selectedEvent.time}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Location</h4>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <MapPin className="w-4 h-4" />
                    <span>{selectedEvent.location}</span>
                  </div>
                </div>
              </div>
              {selectedEvent.lookingForSponsorship && (
                <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <h4 className="text-sm font-semibold text-yellow-800 mb-3 flex items-center gap-2">
                    <DollarSign className="w-5 h-5" />
                    Sponsorship Status
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-700">Target Amount:</span>
                      <span className="font-semibold text-gray-900">₹{selectedEvent.targetAmount?.toLocaleString('en-IN') || '0'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-700">Funds Raised:</span>
                      <span className="font-semibold text-green-700">₹{(selectedEvent.totalFundsRaised || 0).toLocaleString('en-IN')}</span>
                    </div>
                    {selectedEvent.targetAmount && (
                      <>
                        <div className="w-full bg-yellow-200 rounded-full h-3 mt-2">
                          <div 
                            className="bg-yellow-600 h-3 rounded-full transition-all"
                            style={{ 
                              width: `${Math.min(((selectedEvent.totalFundsRaised || 0) / selectedEvent.targetAmount) * 100, 100)}%` 
                            }}
                          ></div>
                        </div>
                        <div className="text-xs text-gray-600 text-center">
                          {Math.round(((selectedEvent.totalFundsRaised || 0) / selectedEvent.targetAmount) * 100)}% of target reached
                        </div>
                      </>
                    )}
                  </div>
                  {selectedEvent.sponsors && selectedEvent.sponsors.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-yellow-200">
                      <h5 className="text-xs font-semibold text-gray-700 mb-2">Sponsors & Donors ({selectedEvent.sponsors.length})</h5>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {selectedEvent.sponsors
                          .sort((a, b) => b.amount - a.amount)
                          .map((sponsor, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-white rounded border border-gray-200">
                            <div className="flex items-center gap-2">
                              {sponsor.sponsorImage ? (
                                <img 
                                  src={sponsor.sponsorImage} 
                                  alt={sponsor.sponsorName}
                                  className="w-8 h-8 rounded-full object-cover"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center">
                                  <span className="text-xs font-semibold text-orange-600">
                                    {sponsor.sponsorName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                  </span>
                                </div>
                              )}
                              <div className="flex flex-col">
                                <span className="text-sm text-gray-700 font-medium">{sponsor.sponsorName}</span>
                                {sponsor.sponsorRole && (
                                  <span className="text-xs text-gray-500">
                                    {sponsor.sponsorRole === 'admin' ? 'Admin' : 'Alumni'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="text-sm font-semibold text-green-700">₹{sponsor.amount.toLocaleString('en-IN')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedEvent.lookingForJudges && (
                <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                  <h4 className="text-sm font-semibold text-orange-800 mb-3 flex items-center gap-2">
                    <Award className="w-5 h-5" />
                    Judges Status
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-700">Judges Needed:</span>
                      <span className="font-semibold text-gray-900">{selectedEvent.judgesNeeded || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-700">Applied:</span>
                      <span className="font-semibold text-orange-700">{selectedEvent.judges?.length || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-700">Accepted:</span>
                      <span className="font-semibold text-green-700">
                        {selectedEvent.judges?.filter((j) => j.status === 'accepted').length || 0}
                      </span>
                    </div>
                  </div>
                  {selectedEvent.judges && selectedEvent.judges.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-orange-200">
                      <h5 className="text-xs font-semibold text-gray-700 mb-2">Judges ({selectedEvent.judges.length})</h5>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {selectedEvent.judges.map((judge, index: number) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-white rounded border border-gray-200">
                            <div className="flex items-center gap-2">
                              {judge.judgeImage ? (
                                <img 
                                  src={judge.judgeImage} 
                                  alt={judge.judgeName}
                                  className="w-8 h-8 rounded-full object-cover"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center">
                                  <span className="text-xs font-semibold text-orange-600">
                                    {judge.judgeName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                                  </span>
                                </div>
                              )}
                              <div className="flex flex-col">
                                <span className="text-sm text-gray-700 font-medium">{judge.judgeName}</span>
                                {judge.judgeRole && (
                                  <span className="text-xs text-gray-500">
                                    {judge.judgeRole === 'admin' ? 'Admin' : 'Alumni'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className={`text-xs px-2 py-1 rounded-full font-semibold ${
                              judge.status === 'accepted' ? 'bg-green-100 text-green-700' :
                              judge.status === 'rejected' ? 'bg-red-100 text-red-700' :
                              'bg-yellow-100 text-yellow-700'
                            }`}>
                              {judge.status || 'pending'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedEvent.eventType === 'general' && selectedEvent.registeredAttendees && selectedEvent.registeredAttendees.length > 0 && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <h4 className="text-sm font-semibold text-blue-800 mb-3 flex items-center gap-2">
                    <UserCheck className="w-5 h-5" />
                    Registered Attendees ({selectedEvent.registeredAttendees.length}{selectedEvent.maxAttendees ? ` / ${selectedEvent.maxAttendees}` : ''})
                  </h4>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {selectedEvent.registeredAttendees.map((attendee, index: number) => (
                      <div key={index} className="flex items-center gap-2 p-2 bg-white rounded border border-gray-200">
                        {attendee.attendeeImage ? (
                          <img 
                            src={attendee.attendeeImage} 
                            alt={attendee.attendeeName}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <span className="text-xs font-semibold text-blue-600">
                              {attendee.attendeeName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                            </span>
                          </div>
                        )}
                        <span className="text-sm text-gray-700 font-medium">{attendee.attendeeName}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                <div className="text-sm text-gray-600">
                  <span className="font-medium">Organized by:</span> {selectedEvent.organizer}
                </div>
                {selectedEvent.maxAttendees && (
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Users className="w-4 h-4" />
                    <span>
                      {selectedEvent.registeredAttendees?.length || 0} / {selectedEvent.maxAttendees} registered
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Donate Modal */}
      {showDonateModal && selectedEvent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Heart className="w-5 h-5 text-green-600" />
                  Sponsor Event
                </h3>
                <button
                  onClick={() => {
                    setShowDonateModal(null);
                    setDonationAmount('');
                    setSelectedEvent(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDonate();
              }}
              className="p-6 space-y-4"
            >
              <div>
                <h4 className="text-sm font-semibold text-gray-900 mb-2">{selectedEvent.title}</h4>
                <p className="text-xs text-gray-600 mb-4">{selectedEvent.description.substring(0, 100)}...</p>
                {selectedEvent.targetAmount && (
                  <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg mb-4">
                    <div className="text-xs text-gray-700">
                      <div>Target: ₹{selectedEvent.targetAmount.toLocaleString('en-IN')}</div>
                      <div>Raised: ₹{(selectedEvent.totalFundsRaised || 0).toLocaleString('en-IN')}</div>
                      <div className="mt-1 text-green-700 font-semibold">
                        Remaining: ₹{(selectedEvent.targetAmount - (selectedEvent.totalFundsRaised || 0)).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Donation Amount (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  value={donationAmount}
                  onChange={(e) => setDonationAmount(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  placeholder="Enter amount"
                  min="1"
                  step="0.01"
                />
                {getMyDonation(selectedEvent) && (
                  <p className="text-xs text-gray-500 mt-1">
                    Your previous donation: ₹{getMyDonation(selectedEvent)?.toLocaleString('en-IN')}
                  </p>
                )}
              </div>
              <div className="flex gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowDonateModal(null);
                    setDonationAmount('');
                    setSelectedEvent(null);
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
                >
                  {getMyDonation(selectedEvent) ? 'Update Donation' : 'Donate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Judge Selection Modal */}
      {showJudgeSelectionModal && selectedEvent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-orange-600" />
                  Manage Judges - {selectedEvent.title}
                </h3>
                <button
                  onClick={() => {
                    setShowJudgeSelectionModal(null);
                    setSelectedEvent(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-700">Judges Needed:</span>
                  <span className="font-semibold text-gray-900">{selectedEvent.judgesNeeded || 0}</span>
                </div>
                <div className="flex items-center justify-between text-sm mt-2">
                  <span className="text-gray-700">Accepted:</span>
                  <span className="font-semibold text-green-700">
                    {selectedEvent.judges?.filter((j) => j.status === 'accepted').length || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm mt-2">
                  <span className="text-gray-700">Pending:</span>
                  <span className="font-semibold text-yellow-700">
                    {selectedEvent.judges?.filter((j) => j.status === 'pending').length || 0}
                  </span>
                </div>
              </div>

              {selectedEvent.judges && selectedEvent.judges.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-gray-700">Judge Applications</h4>
                  {selectedEvent.judges.map((judge, index: number) => (
                    <div key={index} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200">
                      <div className="flex items-center gap-3">
                        {judge.judgeImage ? (
                          <img 
                            src={judge.judgeImage} 
                            alt={judge.judgeName}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
                            <span className="text-sm font-semibold text-orange-600">
                              {judge.judgeName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                            </span>
                          </div>
                        )}
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{judge.judgeName}</p>
                          <p className="text-xs text-gray-500">
                            {judge.judgeRole === 'admin' ? 'Admin' : 'Alumni'}
                          </p>
                          <p className="text-xs text-gray-400 mt-1">
                            Applied: {judge.appliedAt instanceof Timestamp 
                              ? formatDate(judge.appliedAt) 
                              : formatDate(new Date(judge.appliedAt))}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {judge.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleAcceptJudge(selectedEvent.id, judge.judgeId)}
                              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium flex items-center gap-2"
                            >
                              <CheckCircle className="w-4 h-4" />
                              Accept
                            </button>
                            <button
                              onClick={() => handleRejectJudge(selectedEvent.id, judge.judgeId)}
                              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium flex items-center gap-2"
                            >
                              <XCircle className="w-4 h-4" />
                              Reject
                            </button>
                          </>
                        )}
                        {judge.status === 'accepted' && (
                          <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-semibold">
                            Accepted
                          </span>
                        )}
                        {judge.status === 'rejected' && (
                          <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-semibold">
                            Rejected
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Award className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-gray-600">No judge applications yet</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </RedditLayout>
  );
};

export default EventPage;

