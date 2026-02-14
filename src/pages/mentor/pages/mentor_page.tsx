import { Calendar, CheckCircle2, Clock, ExternalLink, GraduationCap, Search, Star, User, Users, Video, X } from 'lucide-react';
import { Timestamp, addDoc, collection, doc, getDoc, getDocs, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { useEffect, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface Mentor {
  id: string;
  fullName: string;
  email: string;
  department?: string;
  expertise?: string[];
  bio?: string;
  profileImage?: string;
  rating?: number;
  studentsMentored?: number;
  yearsOfExperience?: number;
  prnOrStudentId?: string;
  status: 'current' | 'alumni';
  uid?: string;
}

interface MentorshipRequest {
  id: string;
  studentId: string;
  studentPrn: string;
  studentName: string;
  studentImage?: string;
  studentEmail: string;
  mentorId: string;
  mentorPrn: string;
  mentorName: string;
  status: 'pending' | 'accepted' | 'rejected' | 'scheduled';
  requestedAt: Timestamp | Date;
  meetingLink?: string;
  meetingDate?: string;
  meetingTime?: string;
  scheduledAt?: Timestamp | Date;
}

interface UserData {
  uid: string;
  prnOrStudentId: string;
  fullName: string;
  email: string;
  profileImage?: string;
}

const MentorPage = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<UserData | null>(null);
  const [isAlumni, setIsAlumni] = useState(false);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [filterSkill, setFilterSkill] = useState<string>('all');
  const [filterExperience, setFilterExperience] = useState<string>('all');
  const [departments, setDepartments] = useState<string[]>([]);
  const [allSkills, setAllSkills] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'browse' | 'requests' | 'meetings'>('browse');
  const [requests, setRequests] = useState<MentorshipRequest[]>([]);
  const [scheduledMeetings, setScheduledMeetings] = useState<MentorshipRequest[]>([]);
  const [showScheduleModal, setShowScheduleModal] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    meetingLink: '',
    meetingDate: '',
    meetingTime: '',
  });
  const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());
  const [myMentorshipRequests, setMyMentorshipRequests] = useState<Array<MentorshipRequest & { mentor?: Mentor }>>([]);
  const [timeRemaining, setTimeRemaining] = useState<Map<string, string>>(new Map());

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
            });

            // Check if user is alumni
            if (data.prnOrStudentId) {
              const alumniRef = doc(db, 'alumni', data.prnOrStudentId);
              const alumniDoc = await getDoc(alumniRef);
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
    if (currentUser && currentUserData) {
      fetchMentors();
      if (isAlumni) {
        fetchMentorshipRequests();
        fetchScheduledMeetings();
      } else {
        fetchSentRequests();
        fetchMyMentorshipRequests();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, currentUserData, isAlumni]);

  // Calculate and update time remaining for scheduled meetings
  useEffect(() => {
    const calculateTimeRemaining = () => {
      const newTimeRemaining = new Map<string, string>();
      
      // For student requests
      myMentorshipRequests.forEach((request) => {
        if (request.status === 'scheduled' && request.meetingDate && request.meetingTime) {
          const timeStr = getTimeRemaining(request.meetingDate, request.meetingTime);
          if (timeStr) {
            newTimeRemaining.set(request.id, timeStr);
          }
        }
      });
      
      // For alumni scheduled meetings
      scheduledMeetings.forEach((meeting) => {
        if (meeting.meetingDate && meeting.meetingTime) {
          const timeStr = getTimeRemaining(meeting.meetingDate, meeting.meetingTime);
          if (timeStr) {
            newTimeRemaining.set(meeting.id, timeStr);
          }
        }
      });
      
      setTimeRemaining(newTimeRemaining);
    };

    calculateTimeRemaining();
    const interval = setInterval(calculateTimeRemaining, 1000); // Update every second

    return () => clearInterval(interval);
  }, [myMentorshipRequests, scheduledMeetings]);

  const calculateYearsOfExperience = (experience: Array<{ startDate: string; endDate?: string; current?: boolean }>): number => {
    if (!experience || experience.length === 0) return 0;
    
    const now = new Date();
    let totalMonths = 0;
    
    experience.forEach((exp) => {
      const startDate = new Date(exp.startDate);
      const endDate = exp.current ? now : (exp.endDate ? new Date(exp.endDate) : now);
      
      if (startDate && !isNaN(startDate.getTime()) && endDate && !isNaN(endDate.getTime())) {
        const months = (endDate.getFullYear() - startDate.getFullYear()) * 12 + 
                      (endDate.getMonth() - startDate.getMonth());
        totalMonths += Math.max(0, months);
      }
    });
    
    // Convert months to years (rounded to 1 decimal place)
    return Math.round((totalMonths / 12) * 10) / 10;
  };

  // Helper function to deduplicate skills case-insensitively
  const deduplicateSkillsCaseInsensitive = (skills: string[]): string[] => {
    const skillMap = new Map<string, string>(); // key: lowercase, value: original case
    
    skills.forEach((skill) => {
      if (skill && skill.trim()) {
        const lowerKey = skill.trim().toLowerCase();
        // Only add if we haven't seen this skill (case-insensitive) before
        // Keep the first occurrence (or we could prefer the one with proper capitalization)
        if (!skillMap.has(lowerKey)) {
          skillMap.set(lowerKey, skill.trim());
        }
      }
    });
    
    return Array.from(skillMap.values());
  };

  const fetchMentors = async () => {
    try {
      const mentorsList: Mentor[] = [];
      const deptSet = new Set<string>();
      const skillMap = new Map<string, string>(); // key: lowercase, value: original case

      // Fetch only alumni who can be mentors
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
      
      alumniSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.department) deptSet.add(data.department);
        mentorsList.push({
          id: doc.id,
          fullName: data.fullName || 'Unknown',
          email: data.email || '',
          department: data.department,
          expertise: data.expertise || [],
          bio: data.bio || '',
          prnOrStudentId: data.prnOrStudentId,
          status: 'alumni',
          rating: data.rating || 0,
          studentsMentored: data.studentsMentored || 0,
          yearsOfExperience: data.yearsOfExperience || 0,
        });
      });

      // Get profile images, UIDs, skills, and experience from users collection
      for (let i = 0; i < mentorsList.length; i++) {
        if (mentorsList[i].prnOrStudentId) {
          try {
            const usersRef = collection(db, 'users');
            const usersQuery = query(
              usersRef,
              where('prnOrStudentId', '==', mentorsList[i].prnOrStudentId)
            );
            const usersSnapshot = await getDocs(usersQuery);
            if (!usersSnapshot.empty) {
              const userData = usersSnapshot.docs[0].data();
              mentorsList[i].profileImage = userData.profileImage;
              mentorsList[i].uid = usersSnapshot.docs[0].id;
              
              // Get skills from user profile
              if (userData.skills && Array.isArray(userData.skills)) {
                const userSkills = userData.skills.map((skill: { name: string }) => skill.name);
                // Merge with existing expertise, avoiding duplicates (case-insensitive)
                const existingExpertise = mentorsList[i].expertise || [];
                const allSkills = deduplicateSkillsCaseInsensitive([...existingExpertise, ...userSkills]);
                mentorsList[i].expertise = allSkills;
                
                // Add to skill map for filter dropdown (case-insensitive)
                userSkills.forEach((skill: string) => {
                  if (skill && skill.trim()) {
                    const lowerKey = skill.trim().toLowerCase();
                    if (!skillMap.has(lowerKey)) {
                      skillMap.set(lowerKey, skill.trim());
                    }
                  }
                });
              }
              
              // Calculate years of experience from experience array
              if (userData.experience && Array.isArray(userData.experience) && userData.experience.length > 0) {
                const calculatedExperience = calculateYearsOfExperience(userData.experience);
                // Use calculated experience if it's greater than stored value, or if stored value is 0
                const currentMentor = mentorsList[i];
                if (currentMentor && calculatedExperience > 0 && (currentMentor.yearsOfExperience === undefined || currentMentor.yearsOfExperience === 0 || calculatedExperience > currentMentor.yearsOfExperience)) {
                  currentMentor.yearsOfExperience = calculatedExperience;
                }
              }
            }
          } catch (err) {
            // Ignore errors for profile image lookup
          }
        }
        
        // Also add existing expertise to skill map (case-insensitive)
        const currentMentor = mentorsList[i];
        if (currentMentor && currentMentor.expertise && Array.isArray(currentMentor.expertise)) {
          currentMentor.expertise.forEach((skill: string) => {
            if (skill && skill.trim()) {
              const lowerKey = skill.trim().toLowerCase();
              if (!skillMap.has(lowerKey)) {
                skillMap.set(lowerKey, skill.trim());
              }
            }
          });
        }
      }

      setMentors(mentorsList);
      setDepartments(Array.from(deptSet).sort());
      // Convert skill map to array and sort
      setAllSkills(Array.from(skillMap.values()).sort());
    } catch (error) {
      console.error('Error fetching mentors:', error);
    }
  };

  const fetchMentorshipRequests = async () => {
    if (!currentUser || !currentUserData) return;
    
    try {
      const requestsRef = collection(db, 'mentorshipRequests');
      let requestsQuery;
      
      try {
        requestsQuery = query(
          requestsRef,
          where('mentorPrn', '==', currentUserData.prnOrStudentId),
          where('status', 'in', ['pending', 'accepted']),
          orderBy('requestedAt', 'desc')
        );
        const requestsSnapshot = await getDocs(requestsQuery);
        const requestsData = requestsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as MentorshipRequest[];
        setRequests(requestsData);
      } catch (error: unknown) {
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(
            requestsRef,
            where('mentorPrn', '==', currentUserData.prnOrStudentId),
            where('status', 'in', ['pending', 'accepted'])
          );
          const requestsSnapshot = await getDocs(fallbackQuery);
          const requestsData = requestsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as MentorshipRequest[];
          
          requestsData.sort((a, b) => {
            const aDate = a.requestedAt instanceof Timestamp ? a.requestedAt.toDate() : new Date(a.requestedAt);
            const bDate = b.requestedAt instanceof Timestamp ? b.requestedAt.toDate() : new Date(b.requestedAt);
            return bDate.getTime() - aDate.getTime();
          });
          
          setRequests(requestsData);
        }
      }
    } catch (error) {
      console.error('Error fetching mentorship requests:', error);
    }
  };

  const fetchSentRequests = async () => {
    if (!currentUser || !currentUserData) return;
    
    try {
      const requestsRef = collection(db, 'mentorshipRequests');
      const requestsQuery = query(
        requestsRef,
        where('studentPrn', '==', currentUserData.prnOrStudentId)
      );
      const requestsSnapshot = await getDocs(requestsQuery);
      const sentRequestIds = new Set<string>();
      requestsSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.status === 'pending' || data.status === 'accepted' || data.status === 'scheduled') {
          sentRequestIds.add(data.mentorPrn);
        }
      });
      setSentRequests(sentRequestIds);
    } catch (error) {
      console.error('Error fetching sent requests:', error);
    }
  };

  const fetchMyMentorshipRequests = async () => {
    if (!currentUser || !currentUserData) return;
    
    try {
      const requestsRef = collection(db, 'mentorshipRequests');
      let requestsQuery;
      
      try {
        requestsQuery = query(
          requestsRef,
          where('studentPrn', '==', currentUserData.prnOrStudentId),
          orderBy('requestedAt', 'desc')
        );
        const requestsSnapshot = await getDocs(requestsQuery);
        const requestsData = requestsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as MentorshipRequest[];

        // Fetch mentor details for each request
        const requestsWithMentors = await Promise.all(
          requestsData.map(async (req) => {
            try {
              const alumniRef = doc(db, 'alumni', req.mentorPrn);
              const alumniDoc = await getDoc(alumniRef);
              if (alumniDoc.exists()) {
                const mentorData = alumniDoc.data();
                // Get profile image from users collection
                let profileImage;
                try {
                  const usersRef = collection(db, 'users');
                  const usersQuery = query(
                    usersRef,
                    where('prnOrStudentId', '==', req.mentorPrn)
                  );
                  const usersSnapshot = await getDocs(usersQuery);
                  if (!usersSnapshot.empty) {
                    profileImage = usersSnapshot.docs[0].data().profileImage;
                  }
                } catch (err) {
                  // Ignore
                }
                return {
                  ...req,
                  mentor: {
                    id: alumniDoc.id,
                    fullName: mentorData.fullName || req.mentorName,
                    department: mentorData.department,
                    expertise: mentorData.expertise || [],
                    profileImage,
                    yearsOfExperience: mentorData.yearsOfExperience || 0,
                  } as Mentor,
                };
              }
              return req;
            } catch (error) {
              return req;
            }
          })
        );

        setMyMentorshipRequests(requestsWithMentors);
      } catch (error: unknown) {
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(
            requestsRef,
            where('studentPrn', '==', currentUserData.prnOrStudentId)
          );
          const requestsSnapshot = await getDocs(fallbackQuery);
          const requestsData = requestsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as MentorshipRequest[];

          const requestsWithMentors = await Promise.all(
            requestsData.map(async (req) => {
              try {
                const alumniRef = doc(db, 'alumni', req.mentorPrn);
                const alumniDoc = await getDoc(alumniRef);
                if (alumniDoc.exists()) {
                  const mentorData = alumniDoc.data();
                  let profileImage;
                  try {
                    const usersRef = collection(db, 'users');
                    const usersQuery = query(
                      usersRef,
                      where('prnOrStudentId', '==', req.mentorPrn)
                    );
                    const usersSnapshot = await getDocs(usersQuery);
                    if (!usersSnapshot.empty) {
                      profileImage = usersSnapshot.docs[0].data().profileImage;
                    }
                  } catch (err) {
                    // Ignore
                  }
                  return {
                    ...req,
                    mentor: {
                      id: alumniDoc.id,
                      fullName: mentorData.fullName || req.mentorName,
                      department: mentorData.department,
                      expertise: mentorData.expertise || [],
                      profileImage,
                      yearsOfExperience: mentorData.yearsOfExperience || 0,
                    } as Mentor,
                  };
                }
                return req;
              } catch (error) {
                return req;
              }
            })
          );

          requestsWithMentors.sort((a, b) => {
            const aDate = a.requestedAt instanceof Timestamp ? a.requestedAt.toDate() : new Date(a.requestedAt);
            const bDate = b.requestedAt instanceof Timestamp ? b.requestedAt.toDate() : new Date(b.requestedAt);
            return bDate.getTime() - aDate.getTime();
          });

          setMyMentorshipRequests(requestsWithMentors);
        }
      }
    } catch (error) {
      console.error('Error fetching my mentorship requests:', error);
    }
  };

  const handleRequestMentorship = async (mentor: Mentor) => {
    if (!currentUser || !currentUserData || !mentor.prnOrStudentId) return;

    try {
      const requestData = {
        studentId: currentUser.uid,
        studentPrn: currentUserData.prnOrStudentId,
        studentName: currentUserData.fullName,
        studentImage: currentUserData.profileImage || null,
        studentEmail: currentUserData.email,
        mentorId: mentor.uid || '',
        mentorPrn: mentor.prnOrStudentId,
        mentorName: mentor.fullName,
        status: 'pending' as const,
        requestedAt: Timestamp.now(),
      };

      await addDoc(collection(db, 'mentorshipRequests'), requestData);
      setSentRequests(prev => new Set(prev).add(mentor.prnOrStudentId!));
      fetchMyMentorshipRequests();
      alert('Mentorship request sent successfully!');
    } catch (error) {
      console.error('Error sending mentorship request:', error);
      alert('Error sending request. Please try again.');
    }
  };

  const handleScheduleMeeting = async (requestId: string) => {
    if (!scheduleForm.meetingLink || !scheduleForm.meetingDate || !scheduleForm.meetingTime) {
      alert('Please fill in all meeting details');
      return;
    }

    try {
      await updateDoc(doc(db, 'mentorshipRequests', requestId), {
        status: 'scheduled',
        meetingLink: scheduleForm.meetingLink,
        meetingDate: scheduleForm.meetingDate,
        meetingTime: scheduleForm.meetingTime,
        scheduledAt: Timestamp.now(),
      });

      setShowScheduleModal(null);
      setScheduleForm({ meetingLink: '', meetingDate: '', meetingTime: '' });
      fetchMentorshipRequests();
      fetchScheduledMeetings();
      alert('Meeting scheduled successfully!');
    } catch (error) {
      console.error('Error scheduling meeting:', error);
      alert('Error scheduling meeting. Please try again.');
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    try {
      await updateDoc(doc(db, 'mentorshipRequests', requestId), {
        status: 'accepted',
      });
      fetchMentorshipRequests();
    } catch (error) {
      console.error('Error accepting request:', error);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    try {
      await updateDoc(doc(db, 'mentorshipRequests', requestId), {
        status: 'rejected',
      });
      fetchMentorshipRequests();
    } catch (error) {
      console.error('Error rejecting request:', error);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const formatDate = (dateString: string | Timestamp | Date) => {
    let date: Date;
    if (dateString instanceof Timestamp) {
      date = dateString.toDate();
    } else if (dateString instanceof Date) {
      date = dateString;
    } else {
      date = new Date(dateString);
    }
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const getTimeRemaining = (meetingDate: string, meetingTime: string): string | null => {
    try {
      const [hours, minutes] = meetingTime.split(':').map(Number);
      const date = new Date(meetingDate);
      date.setHours(hours, minutes, 0, 0);
      
      const now = new Date();
      const diff = date.getTime() - now.getTime();
      
      if (diff < 0) {
        return 'Meeting time has passed';
      }
      
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hoursRemaining = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutesRemaining = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secondsRemaining = Math.floor((diff % (1000 * 60)) / 1000);
      
      if (days > 0) {
        return `${days}d ${hoursRemaining}h ${minutesRemaining}m remaining`;
      } else if (hoursRemaining > 0) {
        return `${hoursRemaining}h ${minutesRemaining}m ${secondsRemaining}s remaining`;
      } else if (minutesRemaining > 0) {
        return `${minutesRemaining}m ${secondsRemaining}s remaining`;
      } else {
        return `${secondsRemaining}s remaining`;
      }
    } catch (error) {
      return null;
    }
  };

  const fetchScheduledMeetings = async () => {
    if (!currentUser || !currentUserData) return;
    
    try {
      const requestsRef = collection(db, 'mentorshipRequests');
      let meetingsQuery;
      
      try {
        meetingsQuery = query(
          requestsRef,
          where('mentorPrn', '==', currentUserData.prnOrStudentId),
          where('status', '==', 'scheduled')
        );
        const meetingsSnapshot = await getDocs(meetingsQuery);
        const meetingsData = meetingsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as MentorshipRequest[];
        
        // Sort by meeting date and time
        meetingsData.sort((a, b) => {
          if (!a.meetingDate || !b.meetingDate) return 0;
          if (!a.meetingTime || !b.meetingTime) {
            const aDate = new Date(a.meetingDate);
            const bDate = new Date(b.meetingDate);
            return aDate.getTime() - bDate.getTime();
          }
          
          const [aHours, aMinutes] = a.meetingTime.split(':').map(Number);
          const [bHours, bMinutes] = b.meetingTime.split(':').map(Number);
          const aDate = new Date(a.meetingDate);
          const bDate = new Date(b.meetingDate);
          aDate.setHours(aHours, aMinutes, 0, 0);
          bDate.setHours(bHours, bMinutes, 0, 0);
          
          return aDate.getTime() - bDate.getTime();
        });
        
        setScheduledMeetings(meetingsData);
      } catch (error: unknown) {
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(
            requestsRef,
            where('mentorPrn', '==', currentUserData.prnOrStudentId),
            where('status', '==', 'scheduled')
          );
          const meetingsSnapshot = await getDocs(fallbackQuery);
          const meetingsData = meetingsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as MentorshipRequest[];
          
          // Sort by meeting date and time
          meetingsData.sort((a, b) => {
            if (!a.meetingDate || !b.meetingDate) return 0;
            if (!a.meetingTime || !b.meetingTime) {
              const aDate = new Date(a.meetingDate);
              const bDate = new Date(b.meetingDate);
              return aDate.getTime() - bDate.getTime();
            }
            
            const [aHours, aMinutes] = a.meetingTime.split(':').map(Number);
            const [bHours, bMinutes] = b.meetingTime.split(':').map(Number);
            const aDate = new Date(a.meetingDate);
            const bDate = new Date(b.meetingDate);
            aDate.setHours(aHours, aMinutes, 0, 0);
            bDate.setHours(bHours, bMinutes, 0, 0);
            
            return aDate.getTime() - bDate.getTime();
          });
          
          setScheduledMeetings(meetingsData);
        } else {
          console.error('Error fetching scheduled meetings:', error);
        }
      }
    } catch (error) {
      console.error('Error fetching scheduled meetings:', error);
    }
  };

  const filteredMentors = mentors.filter((mentor) => {
    const matchesSearch =
      mentor.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mentor.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mentor.department?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mentor.expertise?.some((exp) => exp.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesDepartment = filterDepartment === 'all' || mentor.department === filterDepartment;
    
    const matchesSkill = filterSkill === 'all' || 
      (mentor.expertise && mentor.expertise.some(skill => 
        skill.toLowerCase() === filterSkill.toLowerCase()
      ));

    const matchesExperience = filterExperience === 'all' || 
      (filterExperience === '0-2' && (mentor.yearsOfExperience || 0) >= 0 && (mentor.yearsOfExperience || 0) <= 2) ||
      (filterExperience === '3-5' && (mentor.yearsOfExperience || 0) >= 3 && (mentor.yearsOfExperience || 0) <= 5) ||
      (filterExperience === '6-10' && (mentor.yearsOfExperience || 0) >= 6 && (mentor.yearsOfExperience || 0) <= 10) ||
      (filterExperience === '10+' && (mentor.yearsOfExperience || 0) > 10);

    return matchesSearch && matchesDepartment && matchesSkill && matchesExperience;
  });

  if (loading) {
    return (
      <RedditLayout>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading mentors...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900 mb-2 flex items-center gap-3">
              <GraduationCap className="w-8 h-8 text-orange-600" />
              Find a Mentor
            </h1>
            <p className="text-gray-600">
              {isAlumni 
                ? 'Manage mentorship requests and connect with students' 
                : 'Connect with experienced alumni mentors to guide your career journey'}
            </p>
          </div>

          {/* Tabs */}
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
                Browse Mentors
                {activeTab === 'browse' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                )}
              </button>
              {isAlumni ? (
                <>
                  <button
                    onClick={() => setActiveTab('requests')}
                    className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                      activeTab === 'requests'
                        ? 'text-orange-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Mentorship Requests
                    {requests.length > 0 && (
                      <span className="ml-2 px-2 py-0.5 bg-orange-600 text-white rounded-full text-xs">
                        {requests.filter(r => r.status === 'pending').length}
                      </span>
                    )}
                    {activeTab === 'requests' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                    )}
                  </button>
                  <button
                    onClick={() => setActiveTab('meetings')}
                    className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                      activeTab === 'meetings'
                        ? 'text-orange-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    My Meetings
                    {scheduledMeetings.length > 0 && (
                      <span className="ml-2 px-2 py-0.5 bg-green-600 text-white rounded-full text-xs">
                        {scheduledMeetings.length}
                      </span>
                    )}
                    {activeTab === 'meetings' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                    )}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setActiveTab('requests')}
                  className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                    activeTab === 'requests'
                      ? 'text-orange-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  My Requests
                  {myMentorshipRequests.filter(r => r.status === 'scheduled').length > 0 && (
                    <span className="ml-2 px-2 py-0.5 bg-green-600 text-white rounded-full text-xs">
                      {myMentorshipRequests.filter(r => r.status === 'scheduled').length}
                    </span>
                  )}
                  {activeTab === 'requests' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Browse Mentors Tab */}
          {activeTab === 'browse' && (
            <>
              {/* Search and Filters */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
                <div className="flex flex-col gap-5">
                  <div className="flex-1 relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search by name, department, or expertise..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all shadow-sm hover:shadow-md"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="relative">
                      <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wider">
                        Department
                      </label>
                      <div className="relative">
                        <select
                          value={filterDepartment}
                          onChange={(e) => setFilterDepartment(e.target.value)}
                          className="w-full px-4 py-3 pr-10 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none bg-white shadow-sm hover:shadow-md cursor-pointer font-medium text-gray-700"
                        >
                          <option value="all">All Departments</option>
                          {departments.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>
                    <div className="relative">
                      <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wider">
                        Skills
                      </label>
                      <div className="relative">
                        <select
                          value={filterSkill}
                          onChange={(e) => setFilterSkill(e.target.value)}
                          className="w-full px-4 py-3 pr-10 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none bg-white shadow-sm hover:shadow-md cursor-pointer font-medium text-gray-700"
                        >
                          <option value="all">All Skills</option>
                          {allSkills.map((skill) => (
                            <option key={skill} value={skill}>
                              {skill}
                            </option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>
                    <div className="relative">
                      <label className="block text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wider">
                        Experience
                      </label>
                      <div className="relative">
                        <select
                          value={filterExperience}
                          onChange={(e) => setFilterExperience(e.target.value)}
                          className="w-full px-4 py-3 pr-10 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all appearance-none bg-white shadow-sm hover:shadow-md cursor-pointer font-medium text-gray-700"
                        >
                          <option value="all">All Experience</option>
                          <option value="0-2">0-2 Years</option>
                          <option value="3-5">3-5 Years</option>
                          <option value="6-10">6-10 Years</option>
                          <option value="10+">10+ Years</option>
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mentors Grid */}
              {filteredMentors.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredMentors.map((mentor) => {
                    const hasRequested = sentRequests.has(mentor.prnOrStudentId || '');
                    
                    return (
                      <div
                        key={mentor.id}
                        className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-start gap-4 mb-4">
                          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                            {mentor.profileImage ? (
                              <img
                                src={mentor.profileImage}
                                alt={mentor.fullName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-white font-bold text-lg">
                                {getInitials(mentor.fullName)}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="text-lg font-semibold text-gray-900 truncate">
                              {mentor.fullName}
                            </h3>
                            {mentor.department && (
                              <p className="text-sm text-gray-600">{mentor.department}</p>
                            )}
                            <div className="flex items-center gap-2 mt-1">
                              <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                                Alumni
                              </span>
                              {mentor.yearsOfExperience !== undefined && mentor.yearsOfExperience > 0 && (
                                <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                                  {mentor.yearsOfExperience % 1 === 0 
                                    ? `${mentor.yearsOfExperience} Years` 
                                    : `${mentor.yearsOfExperience.toFixed(1)} Years`} Exp.
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {mentor.bio && (
                          <p className="text-sm text-gray-600 mb-4 line-clamp-2">{mentor.bio}</p>
                        )}

                        {mentor.expertise && mentor.expertise.length > 0 && (
                          <div className="mb-4">
                            <p className="text-xs font-semibold text-gray-700 mb-2">Expertise:</p>
                            <div className="flex flex-wrap gap-2">
                              {mentor.expertise.slice(0, 3).map((exp, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-1 bg-orange-50 text-orange-700 rounded-md text-xs"
                                >
                                  {exp}
                                </span>
                              ))}
                              {mentor.expertise.length > 3 && (
                                <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-md text-xs">
                                  +{mentor.expertise.length - 3}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                          <div className="flex items-center gap-4">
                            {mentor.rating !== undefined && mentor.rating > 0 && (
                              <div className="flex items-center gap-1">
                                <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                                <span className="text-sm font-medium text-gray-700">
                                  {mentor.rating.toFixed(1)}
                                </span>
                              </div>
                            )}
                            {mentor.studentsMentored !== undefined && mentor.studentsMentored > 0 && (
                              <div className="flex items-center gap-1">
                                <Users className="w-4 h-4 text-orange-600" />
                                <span className="text-sm text-gray-600">
                                  {mentor.studentsMentored} mentored
                                </span>
                              </div>
                            )}
                          </div>
                          {!isAlumni && (
                            <button
                              onClick={() => handleRequestMentorship(mentor)}
                              disabled={hasRequested}
                              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                hasRequested
                                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                  : 'bg-orange-600 text-white hover:bg-orange-700'
                              }`}
                            >
                              {hasRequested ? 'Requested' : 'Request Mentorship'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <User className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No mentors found</h3>
                  <p className="text-gray-600">
                    {searchQuery || filterDepartment !== 'all' || filterSkill !== 'all' || filterExperience !== 'all'
                      ? 'Try adjusting your search or filters'
                      : 'No mentors available at the moment'}
                  </p>
                </div>
              )}
            </>
          )}

          {/* My Mentorship Requests Tab - For Students */}
          {activeTab === 'requests' && !isAlumni && (
            <div className="space-y-4">
              {myMentorshipRequests.length > 0 ? (
                myMentorshipRequests.map((request) => (
                  <div key={request.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    {request.mentor && (
                      <>
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex items-start gap-4 flex-1">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                              {request.mentor.profileImage ? (
                                <img
                                  src={request.mentor.profileImage}
                                  alt={request.mentor.fullName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-white font-semibold text-sm">
                                  {getInitials(request.mentor.fullName)}
                                </span>
                              )}
                            </div>
                            <div className="flex-1">
                              <h3 className="text-lg font-semibold text-gray-900 mb-1">{request.mentor.fullName}</h3>
                              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                                {request.mentor.department && (
                                  <div className="flex items-center gap-1">
                                    <GraduationCap className="w-4 h-4" />
                                    <span>{request.mentor.department}</span>
                                  </div>
                                )}
                                {request.mentor.yearsOfExperience !== undefined && request.mentor.yearsOfExperience > 0 && (
                                  <div className="flex items-center gap-1">
                                    <Star className="w-4 h-4" />
                                    <span>
                                      {request.mentor.yearsOfExperience % 1 === 0 
                                        ? `${request.mentor.yearsOfExperience} Years` 
                                        : `${request.mentor.yearsOfExperience.toFixed(1)} Years`} Experience
                                    </span>
                                  </div>
                                )}
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  <span>Requested {formatDate(request.requestedAt)}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                            request.status === 'scheduled' ? 'bg-green-100 text-green-700' :
                            request.status === 'accepted' ? 'bg-blue-100 text-blue-700' :
                            request.status === 'rejected' ? 'bg-red-100 text-red-700' :
                            'bg-yellow-100 text-yellow-700'
                          }`}>
                            {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                          </span>
                        </div>

                        {request.mentor.expertise && request.mentor.expertise.length > 0 && (
                          <div className="mb-4">
                            <p className="text-xs font-semibold text-gray-700 mb-2">Expertise:</p>
                            <div className="flex flex-wrap gap-2">
                              {request.mentor.expertise.slice(0, 5).map((exp, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-1 bg-orange-50 text-orange-700 rounded-md text-xs"
                                >
                                  {exp}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {request.status === 'scheduled' && request.meetingLink && (
                          <div className="mb-4 p-4 bg-orange-50 rounded-lg border border-orange-200">
                            <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                              <Video className="w-5 h-5 text-orange-600" />
                              Meeting Scheduled
                            </h4>
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <Calendar className="w-4 h-4 text-orange-600" />
                                <span className="text-sm text-gray-900">
                                  Date: {request.meetingDate ? formatDate(request.meetingDate) : 'N/A'}
                                </span>
                              </div>
                              {request.meetingTime && (
                                <div className="flex items-center gap-2">
                                  <Clock className="w-4 h-4 text-orange-600" />
                                  <span className="text-sm text-gray-900">Time: {request.meetingTime}</span>
                                </div>
                              )}
                              {timeRemaining.has(request.id) && (
                                <div className="flex items-center gap-2 mt-2 p-2 bg-white rounded-lg border border-orange-200">
                                  <Clock className="w-4 h-4 text-orange-600" />
                                  <span className="text-sm font-semibold text-orange-700">
                                    {timeRemaining.get(request.id)}
                                  </span>
                                </div>
                              )}
                              <a
                                href={request.meetingLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors mt-2"
                              >
                                <Video className="w-4 h-4" />
                                Join Meeting
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        )}

                        <div className="pt-4 border-t border-gray-200">
                          <button
                            onClick={() => navigate(`/user/${request.mentorPrn}`)}
                            className="px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                          >
                            View Mentor Profile
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <User className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Requests Yet</h3>
                  <p className="text-gray-600">Your mentorship requests will appear here.</p>
                </div>
              )}
            </div>
          )}

          {/* Mentorship Requests Tab - For Alumni */}
          {activeTab === 'requests' && isAlumni && (
            <div className="space-y-4">
              {requests.length > 0 ? (
                requests.map((request) => (
                  <div key={request.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {request.studentImage ? (
                            <img
                              src={request.studentImage}
                              alt={request.studentName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-white font-semibold text-sm">
                              {getInitials(request.studentName)}
                            </span>
                          )}
                        </div>
                        <div className="flex-1">
                          <h3 className="text-lg font-semibold text-gray-900 mb-1">{request.studentName}</h3>
                          <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                            <div className="flex items-center gap-1">
                              <User className="w-4 h-4" />
                              <span>{request.studentEmail}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              <span>Requested {formatDate(request.requestedAt)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        request.status === 'scheduled' ? 'bg-green-100 text-green-700' :
                        request.status === 'accepted' ? 'bg-blue-100 text-blue-700' :
                        request.status === 'rejected' ? 'bg-red-100 text-red-700' :
                        'bg-yellow-100 text-yellow-700'
                      }`}>
                        {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                      </span>
                    </div>

                    {request.status === 'pending' && (
                      <div className="flex gap-3 pt-4 border-t border-gray-200">
                        <button
                          onClick={() => handleAcceptRequest(request.id)}
                          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg font-medium text-sm hover:bg-green-700 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Accept
                        </button>
                        <button
                          onClick={() => handleRejectRequest(request.id)}
                          className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg font-medium text-sm hover:bg-red-700 transition-colors"
                        >
                          <X className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    )}

                    {request.status === 'accepted' && !request.meetingLink && (
                      <div className="pt-4 border-t border-gray-200">
                        <button
                          onClick={() => {
                            setShowScheduleModal(request.id);
                            setScheduleForm({
                              meetingLink: '',
                              meetingDate: '',
                              meetingTime: '',
                            });
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                        >
                          <Video className="w-4 h-4" />
                          Schedule Meeting
                        </button>
                      </div>
                    )}

                    {request.status === 'scheduled' && request.meetingLink && (
                      <div className="mt-4 p-4 bg-orange-50 rounded-lg border border-orange-200">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                          <Video className="w-5 h-5 text-orange-600" />
                          Meeting Scheduled
                        </h4>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-orange-600" />
                            <span className="text-sm text-gray-900">
                              Date: {request.meetingDate ? formatDate(request.meetingDate) : 'N/A'}
                            </span>
                          </div>
                          {request.meetingTime && (
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-orange-600" />
                              <span className="text-sm text-gray-900">Time: {request.meetingTime}</span>
                            </div>
                          )}
                          <a
                            href={request.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors mt-2"
                          >
                            <Video className="w-4 h-4" />
                            Join Meeting
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <button
                        onClick={() => navigate(`/user/${request.studentPrn}`)}
                        className="px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                      >
                        View Student Profile
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <User className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Requests Yet</h3>
                  <p className="text-gray-600">Mentorship requests from students will appear here.</p>
                </div>
              )}
            </div>
          )}

          {/* My Meetings Tab - For Alumni */}
          {activeTab === 'meetings' && isAlumni && (
            <div className="space-y-4">
              {scheduledMeetings.length > 0 ? (
                scheduledMeetings.map((meeting) => (
                  <div key={meeting.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {meeting.studentImage ? (
                            <img
                              src={meeting.studentImage}
                              alt={meeting.studentName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-white font-semibold text-sm">
                              {getInitials(meeting.studentName)}
                            </span>
                          )}
                        </div>
                        <div className="flex-1">
                          <h3 className="text-lg font-semibold text-gray-900 mb-1">{meeting.studentName}</h3>
                          <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                            <div className="flex items-center gap-1">
                              <User className="w-4 h-4" />
                              <span>{meeting.studentEmail}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              <span>Requested {formatDate(meeting.requestedAt)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                        Scheduled
                      </span>
                    </div>

                    {meeting.meetingLink && (
                      <div className="mt-4 p-4 bg-gradient-to-r from-orange-50 to-orange-50 rounded-lg border border-orange-200">
                        <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                          <Video className="w-5 h-5 text-orange-600" />
                          Meeting Details
                        </h4>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-orange-600" />
                            <span className="text-sm text-gray-900">
                              Date: {meeting.meetingDate ? formatDate(meeting.meetingDate) : 'N/A'}
                            </span>
                          </div>
                          {meeting.meetingTime && (
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-orange-600" />
                              <span className="text-sm text-gray-900">Time: {meeting.meetingTime}</span>
                            </div>
                          )}
                          {timeRemaining.has(meeting.id) && (
                            <div className="flex items-center gap-2 mt-2 p-2 bg-white rounded-lg border border-orange-200">
                              <Clock className="w-4 h-4 text-orange-600" />
                              <span className="text-sm font-semibold text-orange-700">
                                {timeRemaining.get(meeting.id)}
                              </span>
                            </div>
                          )}
                          <a
                            href={meeting.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors mt-2 shadow-sm"
                          >
                            <Video className="w-4 h-4" />
                            Join Meeting
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <button
                        onClick={() => navigate(`/user/${meeting.studentPrn}`)}
                        className="px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                      >
                        View Student Profile
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <Video className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Scheduled Meetings</h3>
                  <p className="text-gray-600">Your scheduled meetings will appear here.</p>
                </div>
              )}
            </div>
          )}

          {/* Schedule Meeting Modal */}
          {showScheduleModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
                <div className="p-6 border-b border-gray-200">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Video className="w-5 h-5 text-orange-600" />
                      Schedule Meeting
                    </h3>
                    <button
                      onClick={() => {
                        setShowScheduleModal(null);
                        setScheduleForm({ meetingLink: '', meetingDate: '', meetingTime: '' });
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
                    handleScheduleMeeting(showScheduleModal);
                  }}
                  className="p-6 space-y-4"
                >
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Google Meet Link *
                    </label>
                    <input
                      type="url"
                      required
                      value={scheduleForm.meetingLink}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, meetingLink: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      placeholder="https://meet.google.com/..."
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Meeting Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={scheduleForm.meetingDate}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, meetingDate: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Meeting Time *
                    </label>
                    <input
                      type="time"
                      required
                      value={scheduleForm.meetingTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, meetingTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex gap-3 pt-4 border-t border-gray-200">
                    <button
                      type="submit"
                      className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors"
                    >
                      Schedule Meeting
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowScheduleModal(null);
                        setScheduleForm({ meetingLink: '', meetingDate: '', meetingTime: '' });
                      }}
                      className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </RedditLayout>
  );
};

export default MentorPage;
