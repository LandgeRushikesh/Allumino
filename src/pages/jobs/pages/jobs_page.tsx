import { auth, db } from '@/config/firebase';
import { Timestamp, addDoc, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, updateDoc, where } from 'firebase/firestore';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  Edit2,
  ExternalLink,
  Filter,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  User,
  Video,
  X
} from 'lucide-react';
import { useEffect, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface JobPosting {
  id: string;
  postedBy: string;
  postedByPrn: string;
  postedByName: string;
  postedByImage?: string;
  title: string;
  company: string;
  location: string;
  description: string;
  requirements: string;
  salary?: string;
  applicationDeadline: string;
  createdAt: Timestamp | Date;
  updatedAt?: Timestamp | Date;
  // Filtering criteria
  criteria: {
    minSscPercentage?: number;
    minHscPercentage?: number;
    minDiplomaScore?: number;
    departments?: string[];
    minCgpa?: number;
  };
  applications?: string[];
  status: 'active' | 'closed';
}

interface JobApplication {
  id: string;
  jobId: string;
  applicantId: string;
  applicantPrn: string;
  applicantName: string;
  applicantImage?: string;
  applicantEmail: string;
  applicantPhone: string;
  status: 'pending' | 'accepted' | 'rejected';
  appliedAt: Timestamp | Date;
  resumeUrl?: string;
  coverLetter?: string;
  interviewLink?: string;
  interviewDate?: string;
  interviewTime?: string;
}

interface UserData {
  prnOrStudentId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  profileImage?: string;
  role?: string;
}

interface StudentData {
  prnOrStudentId: string;
  fullName: string;
  department: string;
  // Previous schooling data (from studentData.previousSchooling)
  sscPercentage?: string;
  hscPercentage?: string;
  diplomaScore?: string;
  // Academic records data (from studentData.academicRecords)
  cgpa?: string;
}

const JobsPage = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<UserData | null>(null);
  const [studentData, setStudentData] = useState<StudentData | null>(null);
  const [isAlumni, setIsAlumni] = useState(false);
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [myJobs, setMyJobs] = useState<JobPosting[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [activeTab, setActiveTab] = useState<'browse' | 'my-jobs' | 'applications' | 'my-applications'>('browse');
  const [showJobForm, setShowJobForm] = useState(false);
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [expandedApplication, setExpandedApplication] = useState<string | null>(null);
  const [studentDetails, setStudentDetails] = useState<{ [key: string]: StudentData }>({});
  const [showInterviewModal, setShowInterviewModal] = useState<string | null>(null);
  const [interviewForm, setInterviewForm] = useState({
    interviewLink: '',
    interviewDate: '',
    interviewTime: '',
  });
  const [myApplications, setMyApplications] = useState<Array<JobApplication & { job?: JobPosting }>>([]);
  const [pendingApplicationsCount, setPendingApplicationsCount] = useState(0);

  const [jobForm, setJobForm] = useState({
    title: '',
    company: '',
    location: '',
    description: '',
    requirements: '',
    salary: '',
    applicationDeadline: '',
    minSscPercentage: '',
    minHscPercentage: '',
    minDiplomaScore: '',
    minCgpa: '',
    departments: [] as string[],
  });

  const departments = [
    'Computer Engineering',
    'Information Technology',
    'Electronics and Telecommunication',
    'Mechanical Engineering',
    'Civil Engineering',
    'Electrical Engineering',
    'Chemical Engineering',
  ];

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
              prnOrStudentId: data.prnOrStudentId || '',
              fullName: data.fullName || '',
              email: data.email || '',
              phoneNumber: data.phoneNumber || '',
              profileImage: data.profileImage || undefined,
              role: data.role || '',
            });

            // Check if user is alumni
            if (data.prnOrStudentId) {
              const alumniRef = doc(db, 'alumni', data.prnOrStudentId);
              const alumniDoc = await getDoc(alumniRef);
              setIsAlumni(alumniDoc.exists());

              // Fetch student data from currentStudents or alumni
              let baseStudentData: { prnOrStudentId?: string; fullName?: string; department?: string } | null = null;
              if (!alumniDoc.exists()) {
                const studentRef = doc(db, 'currentStudents', data.prnOrStudentId);
                const studentDoc = await getDoc(studentRef);
                if (studentDoc.exists()) {
                  baseStudentData = studentDoc.data();
                }
              } else {
                baseStudentData = alumniDoc.data();
              }

              // Fetch additional data from studentData collection
              if (baseStudentData) {
                const studentDataRef = doc(db, 'studentData', data.prnOrStudentId);
                const studentDataDoc = await getDoc(studentDataRef);
                
                const mergedData: StudentData = {
                  prnOrStudentId: baseStudentData.prnOrStudentId || data.prnOrStudentId,
                  fullName: baseStudentData.fullName || '',
                  department: baseStudentData.department || '',
                };

                // Extract previous schooling data
                if (studentDataDoc.exists()) {
                  const studentData = studentDataDoc.data();
                  if (studentData.previousSchooling) {
                    mergedData.sscPercentage = studentData.previousSchooling.sscPercentage || '';
                    mergedData.hscPercentage = studentData.previousSchooling.hscPercentage || '';
                    mergedData.diplomaScore = studentData.previousSchooling.hscDiplomaPercentage || '';
                  }
                  
                  // Extract academic records data
                  if (studentData.academicRecords) {
                    mergedData.cgpa = studentData.academicRecords.overallCGPA || 
                                     (studentData.academicRecords.overallCGPA === '-' ? '' : '');
                  }
                }

                setStudentData(mergedData);
              }
            }
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      } else {
        navigate('/login');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    if (currentUser && currentUserData) {
      fetchJobs();
      if (isAlumni) {
        fetchMyJobs();
      } else {
        fetchMyApplications();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, currentUserData, isAlumni, activeTab]);

  useEffect(() => {
    if (isAlumni && myJobs.length > 0 && activeTab === 'applications') {
      fetchApplications();
    } else if (activeTab === 'applications') {
      setApplications([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myJobs, activeTab, isAlumni]);

  useEffect(() => {
    if (isAlumni && myJobs.length > 0) {
      fetchPendingApplicationsCount();
    } else {
      setPendingApplicationsCount(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myJobs, isAlumni, applications]);

  const fetchJobs = async () => {
    try {
      const jobsRef = collection(db, 'jobs');
      let jobsQuery;
      
      try {
        // Try with orderBy first (requires index)
        jobsQuery = query(jobsRef, where('status', '==', 'active'), orderBy('createdAt', 'desc'));
        const jobsSnapshot = await getDocs(jobsQuery);
        const jobsData = jobsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as JobPosting[];
        setJobs(jobsData);
      } catch (error: unknown) {
        // Fallback: fetch without orderBy and sort in memory
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(jobsRef, where('status', '==', 'active'));
          const jobsSnapshot = await getDocs(fallbackQuery);
          const jobsData = jobsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as JobPosting[];
          // Sort by createdAt in memory
          jobsData.sort((a, b) => {
            const aDate = a.createdAt instanceof Timestamp ? a.createdAt.toDate() : new Date(a.createdAt);
            const bDate = b.createdAt instanceof Timestamp ? b.createdAt.toDate() : new Date(b.createdAt);
            return bDate.getTime() - aDate.getTime();
          });
          setJobs(jobsData);
        } else {
          throw error;
        }
      }
    } catch (error) {
      console.error('Error fetching jobs:', error);
    }
  };

  const fetchMyJobs = async () => {
    if (!currentUser) return;
    try {
      const jobsRef = collection(db, 'jobs');
      let jobsQuery;
      
      try {
        // Try with orderBy first (requires index)
        jobsQuery = query(
          jobsRef,
          where('postedBy', '==', currentUser.uid),
          orderBy('createdAt', 'desc')
        );
        const jobsSnapshot = await getDocs(jobsQuery);
        const jobsData = jobsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as JobPosting[];
        setMyJobs(jobsData);
      } catch (error: unknown) {
        // Fallback: fetch without orderBy and sort in memory
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(jobsRef, where('postedBy', '==', currentUser.uid));
          const jobsSnapshot = await getDocs(fallbackQuery);
          const jobsData = jobsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as JobPosting[];
          // Sort by createdAt in memory
          jobsData.sort((a, b) => {
            const aDate = a.createdAt instanceof Timestamp ? a.createdAt.toDate() : new Date(a.createdAt);
            const bDate = b.createdAt instanceof Timestamp ? b.createdAt.toDate() : new Date(b.createdAt);
            return bDate.getTime() - aDate.getTime();
          });
          setMyJobs(jobsData);
        } else {
          throw error;
        }
      }
    } catch (error) {
      console.error('Error fetching my jobs:', error);
    }
  };

  const fetchApplications = async () => {
    if (!currentUser || !myJobs || myJobs.length === 0) {
      setApplications([]);
      return;
    }
    try {
      const applicationsRef = collection(db, 'jobApplications');
      const jobIds = myJobs.map(j => j.id).slice(0, 10); // Firestore 'in' limit is 10
      
      if (jobIds.length === 0) {
        setApplications([]);
        return;
      }

      let applicationsQuery;
      try {
        // Try with orderBy first (requires index)
        applicationsQuery = query(
          applicationsRef,
          where('jobId', 'in', jobIds),
          orderBy('appliedAt', 'desc')
        );
        const applicationsSnapshot = await getDocs(applicationsQuery);
        const applicationsData = applicationsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as JobApplication[];
        setApplications(applicationsData);
      } catch (error: unknown) {
        // Fallback: fetch without orderBy and sort in memory
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(applicationsRef, where('jobId', 'in', jobIds));
          const applicationsSnapshot = await getDocs(fallbackQuery);
          const applicationsData = applicationsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as JobApplication[];
          // Sort by appliedAt in memory
          applicationsData.sort((a, b) => {
            const aDate = a.appliedAt instanceof Timestamp ? a.appliedAt.toDate() : new Date(a.appliedAt);
            const bDate = b.appliedAt instanceof Timestamp ? b.appliedAt.toDate() : new Date(b.appliedAt);
            return bDate.getTime() - aDate.getTime();
          });
          setApplications(applicationsData);
        } else {
          throw error;
        }
      }
    } catch (error) {
      console.error('Error fetching applications:', error);
    }
  };

  const fetchPendingApplicationsCount = async () => {
    if (!currentUser || !isAlumni || myJobs.length === 0) {
      setPendingApplicationsCount(0);
      return;
    }
    
    try {
      const applicationsRef = collection(db, 'jobApplications');
      const jobIds = myJobs.map(j => j.id);
      
      if (jobIds.length === 0) {
        setPendingApplicationsCount(0);
        return;
      }

      // Firestore 'in' query limit is 10, so we need to batch if there are more jobs
      let totalPending = 0;
      
      for (let i = 0; i < jobIds.length; i += 10) {
        const batch = jobIds.slice(i, i + 10);
        try {
          const applicationsQuery = query(
            applicationsRef,
            where('jobId', 'in', batch),
            where('status', '==', 'pending')
          );
          const applicationsSnapshot = await getDocs(applicationsQuery);
          totalPending += applicationsSnapshot.size;
        } catch (error) {
          console.error('Error fetching pending applications count:', error);
        }
      }
      
      setPendingApplicationsCount(totalPending);
    } catch (error) {
      console.error('Error fetching pending applications count:', error);
    }
  };

  const handleSubmitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUserData) return;

    try {
      const jobData = {
        postedBy: currentUser.uid,
        postedByPrn: currentUserData.prnOrStudentId,
        postedByName: currentUserData.fullName,
        postedByImage: currentUserData.profileImage || null,
        title: jobForm.title,
        company: jobForm.company,
        location: jobForm.location,
        description: jobForm.description,
        requirements: jobForm.requirements,
        salary: jobForm.salary || null,
        applicationDeadline: jobForm.applicationDeadline,
        criteria: {
          minSscPercentage: jobForm.minSscPercentage ? parseFloat(jobForm.minSscPercentage) : undefined,
          minHscPercentage: jobForm.minHscPercentage ? parseFloat(jobForm.minHscPercentage) : undefined,
          minDiplomaScore: jobForm.minDiplomaScore ? parseFloat(jobForm.minDiplomaScore) : undefined,
          minCgpa: jobForm.minCgpa ? parseFloat(jobForm.minCgpa) : undefined,
          departments: jobForm.departments.length > 0 ? jobForm.departments : undefined,
        },
        applications: [],
        status: 'active' as const,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      if (editingJob) {
        await updateDoc(doc(db, 'jobs', editingJob.id), {
          ...jobData,
          updatedAt: Timestamp.now(),
        });
      } else {
        await addDoc(collection(db, 'jobs'), jobData);
      }

      setShowJobForm(false);
      setEditingJob(null);
      setJobForm({
        title: '',
        company: '',
        location: '',
        description: '',
        requirements: '',
        salary: '',
        applicationDeadline: '',
        minSscPercentage: '',
        minHscPercentage: '',
        minDiplomaScore: '',
        minCgpa: '',
        departments: [],
      });
      fetchJobs();
      fetchMyJobs();
    } catch (error) {
      console.error('Error submitting job:', error);
    }
  };

  const handleEditJob = (job: JobPosting) => {
    setEditingJob(job);
    setJobForm({
      title: job.title,
      company: job.company,
      location: job.location,
      description: job.description,
      requirements: job.requirements,
      salary: job.salary || '',
      applicationDeadline: job.applicationDeadline,
      minSscPercentage: job.criteria.minSscPercentage?.toString() || '',
      minHscPercentage: job.criteria.minHscPercentage?.toString() || '',
      minDiplomaScore: job.criteria.minDiplomaScore?.toString() || '',
      minCgpa: job.criteria.minCgpa?.toString() || '',
      departments: job.criteria.departments || [],
    });
    setShowJobForm(true);
  };

  const handleDeleteJob = async (jobId: string) => {
    if (!confirm('Are you sure you want to delete this job posting?')) return;
    try {
      await deleteDoc(doc(db, 'jobs', jobId));
      fetchJobs();
      fetchMyJobs();
    } catch (error) {
      console.error('Error deleting job:', error);
    }
  };

  const handleApply = async (job: JobPosting) => {
    if (!currentUser || !currentUserData || !studentData) return;

    try {
      const applicationData = {
        jobId: job.id,
        applicantId: currentUser.uid,
        applicantPrn: currentUserData.prnOrStudentId,
        applicantName: currentUserData.fullName,
        applicantImage: currentUserData.profileImage || null,
        applicantEmail: currentUserData.email,
        applicantPhone: currentUserData.phoneNumber,
        status: 'pending' as const,
        appliedAt: Timestamp.now(),
      };

      await addDoc(collection(db, 'jobApplications'), applicationData);
      
      // Update job applications count
      await updateDoc(doc(db, 'jobs', job.id), {
        applications: [...(job.applications || []), currentUser.uid],
      });

      alert('Application submitted successfully!');
      fetchJobs();
      fetchMyApplications();
    } catch (error) {
      console.error('Error applying for job:', error);
      alert('Error submitting application. Please try again.');
    }
  };

  const checkEligibility = (job: JobPosting): { eligible: boolean; reasons: string[] } => {
    if (!studentData) return { eligible: false, reasons: ['Student data not available'] };

    const reasons: string[] = [];

    // Check SSC percentage
    if (job.criteria.minSscPercentage) {
      const sscPercent = studentData.sscPercentage ? parseFloat(studentData.sscPercentage) : 0;
      if (isNaN(sscPercent) || sscPercent < job.criteria.minSscPercentage) {
        reasons.push(`SSC percentage (${sscPercent || 'N/A'}%) is below required (${job.criteria.minSscPercentage}%)`);
      }
    }

    // Check HSC or Diploma (OR condition - user needs to meet at least one)
    const hasHscRequirement = job.criteria.minHscPercentage !== undefined;
    const hasDiplomaRequirement = job.criteria.minDiplomaScore !== undefined;
    
    if (hasHscRequirement && hasDiplomaRequirement) {
      // Both HSC and Diploma are required - user must meet at least one
      const hscPercent = studentData.hscPercentage ? parseFloat(studentData.hscPercentage) : 0;
      const diplomaScore = studentData.diplomaScore ? parseFloat(studentData.diplomaScore) : 0;
      const meetsHsc = !isNaN(hscPercent) && hscPercent >= job.criteria.minHscPercentage!;
      const meetsDiploma = !isNaN(diplomaScore) && diplomaScore >= job.criteria.minDiplomaScore!;
      
      if (!meetsHsc && !meetsDiploma) {
        reasons.push(`HSC percentage (${hscPercent || 'N/A'}%) is below required (${job.criteria.minHscPercentage}%) AND Diploma score (${diplomaScore || 'N/A'}) is below required (${job.criteria.minDiplomaScore}). You must meet at least one of these criteria.`);
      }
    } else if (hasHscRequirement) {
      // Only HSC is required
      const hscPercent = studentData.hscPercentage ? parseFloat(studentData.hscPercentage) : 0;
      if (isNaN(hscPercent) || hscPercent < job.criteria.minHscPercentage!) {
        reasons.push(`HSC percentage (${hscPercent || 'N/A'}%) is below required (${job.criteria.minHscPercentage}%)`);
      }
    } else if (hasDiplomaRequirement) {
      // Only Diploma is required
      const diplomaScore = studentData.diplomaScore ? parseFloat(studentData.diplomaScore) : 0;
      if (isNaN(diplomaScore) || diplomaScore < job.criteria.minDiplomaScore!) {
        reasons.push(`Diploma score (${diplomaScore || 'N/A'}) is below required (${job.criteria.minDiplomaScore})`);
      }
    }

    // Check CGPA
    if (job.criteria.minCgpa) {
      if (!studentData.cgpa || studentData.cgpa === '-' || studentData.cgpa.trim() === '') {
        reasons.push(`CGPA is not available`);
      } else {
        const cgpa = parseFloat(studentData.cgpa);
        if (isNaN(cgpa) || cgpa < job.criteria.minCgpa) {
          reasons.push(`CGPA (${cgpa || 'N/A'}) is below required (${job.criteria.minCgpa})`);
        }
      }
    }

    // Check department
    if (job.criteria.departments && job.criteria.departments.length > 0) {
      if (!studentData.department || !job.criteria.departments.includes(studentData.department)) {
        reasons.push(`Department (${studentData.department || 'N/A'}) is not in required departments`);
      }
    }

    return { eligible: reasons.length === 0, reasons };
  };

  const filteredJobs = jobs.filter(job => {
    if (searchTerm && !job.title.toLowerCase().includes(searchTerm.toLowerCase()) && 
        !job.company.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }
    if (filterDepartment && job.criteria.departments && 
        !job.criteria.departments.includes(filterDepartment)) {
      return false;
    }
    return true;
  });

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

  const fetchMyApplications = async () => {
    if (!currentUser) return;
    try {
      const applicationsRef = collection(db, 'jobApplications');
      let applicationsQuery;
      
      try {
        applicationsQuery = query(
          applicationsRef,
          where('applicantId', '==', currentUser.uid),
          orderBy('appliedAt', 'desc')
        );
        const applicationsSnapshot = await getDocs(applicationsQuery);
        const applicationsData = applicationsSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        })) as JobApplication[];

        // Fetch job details for each application
        const applicationsWithJobs = await Promise.all(
          applicationsData.map(async (app) => {
            try {
              const jobDoc = await getDoc(doc(db, 'jobs', app.jobId));
              if (jobDoc.exists()) {
                return { ...app, job: { id: jobDoc.id, ...jobDoc.data() } as JobPosting };
              }
              return app;
            } catch (error) {
              return app;
            }
          })
        );

        setMyApplications(applicationsWithJobs);
      } catch (error: unknown) {
        const firebaseError = error as { code?: string };
        if (firebaseError?.code === 'failed-precondition') {
          const fallbackQuery = query(
            applicationsRef,
            where('applicantId', '==', currentUser.uid)
          );
          const applicationsSnapshot = await getDocs(fallbackQuery);
          const applicationsData = applicationsSnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          })) as JobApplication[];

          const applicationsWithJobs = await Promise.all(
            applicationsData.map(async (app) => {
              try {
                const jobDoc = await getDoc(doc(db, 'jobs', app.jobId));
                if (jobDoc.exists()) {
                  return { ...app, job: { id: jobDoc.id, ...jobDoc.data() } as JobPosting };
                }
                return app;
              } catch (error) {
                return app;
              }
            })
          );

          applicationsWithJobs.sort((a, b) => {
            const aDate = a.appliedAt instanceof Timestamp ? a.appliedAt.toDate() : new Date(a.appliedAt);
            const bDate = b.appliedAt instanceof Timestamp ? b.appliedAt.toDate() : new Date(b.appliedAt);
            return bDate.getTime() - aDate.getTime();
          });

          setMyApplications(applicationsWithJobs);
        }
      }
    } catch (error) {
      console.error('Error fetching my applications:', error);
    }
  };

  const fetchStudentDetails = async (prn: string) => {
    if (studentDetails[prn]) return; // Already fetched

    try {
      // Try current students first
      const studentRef = doc(db, 'currentStudents', prn);
      const studentDoc = await getDoc(studentRef);
      
      let baseStudentData: { prnOrStudentId?: string; fullName?: string; department?: string } | null = null;
      if (studentDoc.exists()) {
        baseStudentData = studentDoc.data();
      } else {
      // Try alumni
      const alumniRef = doc(db, 'alumni', prn);
      const alumniDoc = await getDoc(alumniRef);
      if (alumniDoc.exists()) {
          baseStudentData = alumniDoc.data();
        }
      }

      if (baseStudentData) {
        // Fetch additional data from studentData collection
        const studentDataRef = doc(db, 'studentData', prn);
        const studentDataDoc = await getDoc(studentDataRef);
        
        const mergedData: StudentData = {
          prnOrStudentId: baseStudentData.prnOrStudentId || prn,
          fullName: baseStudentData.fullName || '',
          department: baseStudentData.department || '',
        };

        // Extract previous schooling data
        if (studentDataDoc.exists()) {
          const studentData = studentDataDoc.data();
          if (studentData.previousSchooling) {
            mergedData.sscPercentage = studentData.previousSchooling.sscPercentage || '';
            mergedData.hscPercentage = studentData.previousSchooling.hscPercentage || '';
            mergedData.diplomaScore = studentData.previousSchooling.hscDiplomaPercentage || '';
          }
          
          // Extract academic records data
          if (studentData.academicRecords) {
            mergedData.cgpa = studentData.academicRecords.overallCGPA || 
                             (studentData.academicRecords.overallCGPA === '-' ? '' : '');
          }
        }

        setStudentDetails(prev => ({
          ...prev,
          [prn]: mergedData,
        }));
      }
    } catch (error) {
      console.error('Error fetching student details:', error);
    }
  };

  const handleScheduleInterview = async (applicationId: string) => {
    if (!interviewForm.interviewLink || !interviewForm.interviewDate || !interviewForm.interviewTime) {
      alert('Please fill in all interview details');
      return;
    }

    try {
      await updateDoc(doc(db, 'jobApplications', applicationId), {
        interviewLink: interviewForm.interviewLink,
        interviewDate: interviewForm.interviewDate,
        interviewTime: interviewForm.interviewTime,
      });

      setShowInterviewModal(null);
      setInterviewForm({ interviewLink: '', interviewDate: '', interviewTime: '' });
      fetchApplications();
      alert('Interview scheduled successfully!');
    } catch (error) {
      console.error('Error scheduling interview:', error);
      alert('Error scheduling interview. Please try again.');
    }
  };

  const handleUpdateApplicationStatus = async (applicationId: string, status: 'accepted' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'jobApplications', applicationId), {
        status,
      });
      fetchApplications();
      fetchPendingApplicationsCount();
      alert(`Application ${status} successfully!`);
    } catch (error) {
      console.error('Error updating application status:', error);
      alert('Error updating application status. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
      <RedditLayout>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
      </RedditLayout>
      </div>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Header */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2 flex items-center gap-2">
                  <Briefcase className="w-6 h-6 text-orange-600" />
                  Job Opportunities
                </h1>
                <p className="text-gray-600">Discover and apply for job opportunities</p>
              </div>
              {isAlumni && (
                <button
                  onClick={() => {
                    setEditingJob(null);
                    setJobForm({
                      title: '',
                      company: '',
                      location: '',
                      description: '',
                      requirements: '',
                      salary: '',
                      applicationDeadline: '',
                      minSscPercentage: '',
                      minHscPercentage: '',
                      minDiplomaScore: '',
                      minCgpa: '',
                      departments: [],
                    });
                    setShowJobForm(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Post Job
                </button>
              )}
            </div>

            {/* Tabs */}
            <div className="flex gap-4 border-b border-gray-200">
              <button
                onClick={() => setActiveTab('browse')}
                className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                  activeTab === 'browse'
                    ? 'text-orange-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Browse Jobs
                {activeTab === 'browse' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                )}
              </button>
              {isAlumni ? (
                <>
                  <button
                    onClick={() => setActiveTab('my-jobs')}
                    className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                      activeTab === 'my-jobs'
                        ? 'text-orange-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    My Job Postings
                    {activeTab === 'my-jobs' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                    )}
                  </button>
                  <button
                    onClick={() => setActiveTab('applications')}
                    className={`px-4 py-2 font-medium text-sm transition-colors relative flex items-center gap-2 ${
                      activeTab === 'applications'
                        ? 'text-orange-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Applications
                    {pendingApplicationsCount > 0 && (
                      <span className="bg-orange-600 text-white text-xs font-bold px-2 py-0.5 rounded-full min-w-[20px] flex items-center justify-center">
                        {pendingApplicationsCount}
                      </span>
                    )}
                    {activeTab === 'applications' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                    )}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setActiveTab('my-applications')}
                  className={`px-4 py-2 font-medium text-sm transition-colors relative ${
                    activeTab === 'my-applications'
                      ? 'text-orange-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  My Applied Jobs
                  {activeTab === 'my-applications' && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-600"></div>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Job Posting Form Modal */}
          {showJobForm && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-gray-900">
                    {editingJob ? 'Edit Job Posting' : 'Post New Job'}
                  </h2>
                  <button
                    onClick={() => {
                      setShowJobForm(false);
                      setEditingJob(null);
                    }}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>
                <form onSubmit={handleSubmitJob} className="p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Job Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={jobForm.title}
                        onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        placeholder="e.g., Software Engineer"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Company Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={jobForm.company}
                        onChange={(e) => setJobForm({ ...jobForm, company: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        placeholder="e.g., Tech Corp"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Location *
                      </label>
                      <input
                        type="text"
                        required
                        value={jobForm.location}
                        onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        placeholder="e.g., Mumbai, Maharashtra"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Salary (Optional)
                      </label>
                      <input
                        type="text"
                        value={jobForm.salary}
                        onChange={(e) => setJobForm({ ...jobForm, salary: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        placeholder="e.g., ₹5,00,000 - ₹8,00,000"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Application Deadline *
                      </label>
                      <input
                        type="date"
                        required
                        value={jobForm.applicationDeadline}
                        onChange={(e) => setJobForm({ ...jobForm, applicationDeadline: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Job Description *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={jobForm.description}
                      onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      placeholder="Describe the job role, responsibilities, and what you're looking for..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Requirements *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={jobForm.requirements}
                      onChange={(e) => setJobForm({ ...jobForm, requirements: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      placeholder="List the required skills, qualifications, and experience..."
                    />
                  </div>

                  <div className="border-t border-gray-200 pt-4">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Filtering Criteria</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Minimum SSC % (Optional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={jobForm.minSscPercentage}
                          onChange={(e) => setJobForm({ ...jobForm, minSscPercentage: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                          placeholder="e.g., 60"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Minimum HSC % (Optional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={jobForm.minHscPercentage}
                          onChange={(e) => setJobForm({ ...jobForm, minHscPercentage: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                          placeholder="e.g., 60"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Minimum Diploma Score (Optional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={jobForm.minDiplomaScore}
                          onChange={(e) => setJobForm({ ...jobForm, minDiplomaScore: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                          placeholder="e.g., 7.5"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Minimum CGPA (Optional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.01"
                          value={jobForm.minCgpa}
                          onChange={(e) => setJobForm({ ...jobForm, minCgpa: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                          placeholder="e.g., 7.0"
                        />
                      </div>
                    </div>
                    <div className="mt-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Eligible Departments (Optional)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {departments.map((dept) => (
                          <label key={dept} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={jobForm.departments.includes(dept)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setJobForm({ ...jobForm, departments: [...jobForm.departments, dept] });
                                } else {
                                  setJobForm({ ...jobForm, departments: jobForm.departments.filter(d => d !== dept) });
                                }
                              }}
                              className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                            />
                            <span className="text-sm text-gray-700">{dept}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-4 border-t border-gray-200">
                    <button
                      type="submit"
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      {editingJob ? 'Update Job' : 'Post Job'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowJobForm(false);
                        setEditingJob(null);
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

          {/* Content */}
          {activeTab === 'browse' && (
            <div className="space-y-4">
              {/* Search and Filters */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <div className="flex flex-col md:flex-row gap-4">
                  <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                    <input
                      type="text"
                      placeholder="Search jobs by title or company..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <Filter className="w-4 h-4" />
                    Filters
                  </button>
                </div>
                {showFilters && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Department
                    </label>
                    <select
                      value={filterDepartment}
                      onChange={(e) => setFilterDepartment(e.target.value)}
                      className="w-full md:w-64 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    >
                      <option value="">All Departments</option>
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Job Listings */}
              {filteredJobs.length > 0 ? (
                <div className="space-y-4">
                  {filteredJobs.map((job) => {
                    const eligibility = checkEligibility(job);
                    const hasApplied = job.applications?.includes(currentUser?.uid || '');
                    
                    return (
                      <div key={job.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex-1">
                            <h3 className="text-xl font-bold text-gray-900 mb-2">{job.title}</h3>
                            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 mb-3">
                              <div className="flex items-center gap-1">
                                <Building2 className="w-4 h-4" />
                                <span>{job.company}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <MapPin className="w-4 h-4" />
                                <span>{job.location}</span>
                              </div>
                              {job.salary && (
                                <div className="flex items-center gap-1">
                                  <DollarSign className="w-4 h-4" />
                                  <span>{job.salary}</span>
                                </div>
                              )}
                              <div className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                <span>Deadline: {formatDate(job.applicationDeadline)}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div
                              className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden cursor-pointer"
                              onClick={() => navigate(`/user/${job.postedByPrn}`)}
                            >
                              {job.postedByImage ? (
                                <img src={job.postedByImage} alt={job.postedByName} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-white font-semibold text-sm">
                                  {job.postedByName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="text-gray-700 mb-4 line-clamp-3">{job.description}</p>

                        <div className="mb-4">
                          <h4 className="text-sm font-semibold text-gray-900 mb-2">Requirements:</h4>
                          <p className="text-sm text-gray-600">{job.requirements}</p>
                        </div>

                        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                          <h4 className="text-sm font-semibold text-gray-900 mb-2">Eligibility Criteria:</h4>
                          <div className="flex flex-wrap gap-2 text-xs">
                            {job.criteria.minSscPercentage && (
                              <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded">
                                SSC: ≥{job.criteria.minSscPercentage}%
                              </span>
                            )}
                            {job.criteria.minHscPercentage && (
                              <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded">
                                HSC: ≥{job.criteria.minHscPercentage}%
                              </span>
                            )}
                            {job.criteria.minDiplomaScore && (
                              <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded">
                                Diploma: ≥{job.criteria.minDiplomaScore}
                              </span>
                            )}
                            {job.criteria.minCgpa && (
                              <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded">
                                CGPA: ≥{job.criteria.minCgpa}
                              </span>
                            )}
                            {job.criteria.departments && job.criteria.departments.length > 0 && (
                              <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded">
                                Departments: {job.criteria.departments.join(', ')}
                              </span>
                            )}
                          </div>
                        </div>

                        {!isAlumni && (
                          <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                            {eligibility.eligible ? (
                              <div className="flex items-center gap-2 text-green-600">
                                <CheckCircle2 className="w-5 h-5" />
                                <span className="font-medium">You meet the eligibility criteria</span>
                              </div>
                            ) : (
                              <div className="flex-1">
                                <div className="flex items-center gap-2 text-red-600 mb-2">
                                  <X className="w-5 h-5" />
                                  <span className="font-medium">You don't meet the eligibility criteria</span>
                                </div>
                                <ul className="text-xs text-gray-600 list-disc list-inside">
                                  {eligibility.reasons.map((reason, idx) => (
                                    <li key={idx}>{reason}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <button
                              onClick={() => handleApply(job)}
                              disabled={!eligibility.eligible || hasApplied}
                              className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                                eligibility.eligible && !hasApplied
                                  ? 'bg-orange-600 text-white hover:bg-orange-700'
                                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                              }`}
                            >
                              {hasApplied ? 'Applied' : 'Apply Now'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <Briefcase className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Jobs Found</h3>
                  <p className="text-gray-600">Try adjusting your search or filters.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'my-jobs' && isAlumni && (
            <div className="space-y-4">
              {myJobs.length > 0 ? (
                myJobs.map((job) => (
                  <div key={job.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-xl font-bold text-gray-900">{job.title}</h3>
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                            job.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                          }`}>
                            {job.status}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                          <div className="flex items-center gap-1">
                            <Building2 className="w-4 h-4" />
                            <span>{job.company}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            <span>{job.location}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            <span>Deadline: {formatDate(job.applicationDeadline)}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <User className="w-4 h-4" />
                            <span>{job.applications?.length || 0} Applications</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEditJob(job)}
                          className="p-2 text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                        >
                          <Edit2 className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => handleDeleteJob(job.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-gray-700 mb-4">{job.description}</p>
                  </div>
                ))
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <Briefcase className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Job Postings Yet</h3>
                  <p className="text-gray-600">Start posting job opportunities to help students find their dream jobs.</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'applications' && isAlumni && (
            <div className="space-y-4">
              {applications.length > 0 ? (
                applications.map((application) => {
                  const isExpanded = expandedApplication === application.id;
                  const studentInfo = studentDetails[application.applicantPrn];
                  
                  return (
                    <div key={application.id} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                      <div className="p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex items-start gap-4 flex-1">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                              {application.applicantImage ? (
                                <img src={application.applicantImage} alt={application.applicantName} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-white font-semibold text-sm">
                                  {application.applicantName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                </span>
                              )}
                            </div>
                            <div className="flex-1">
                              <h3 className="text-lg font-semibold text-gray-900 mb-1">{application.applicantName}</h3>
                              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                                <div className="flex items-center gap-1">
                                  <Mail className="w-4 h-4" />
                                  <span>{application.applicantEmail}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <Phone className="w-4 h-4" />
                                  <span>{application.applicantPhone}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  <span>Applied {formatDate(application.appliedAt)}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              application.status === 'accepted' ? 'bg-green-100 text-green-700' :
                              application.status === 'rejected' ? 'bg-red-100 text-red-700' :
                              'bg-yellow-100 text-yellow-700'
                            }`}>
                              {application.status.charAt(0).toUpperCase() + application.status.slice(1)}
                            </span>
                            <button
                              onClick={() => {
                                if (isExpanded) {
                                  setExpandedApplication(null);
                                } else {
                                  setExpandedApplication(application.id);
                                  fetchStudentDetails(application.applicantPrn);
                                }
                              }}
                              className="px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors flex items-center gap-2"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="w-4 h-4" />
                                  Hide Details
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-4 h-4" />
                                  View Details
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Expanded Student Details */}
                        {isExpanded && (
                          <div className="mt-6 pt-6 border-t border-gray-200">
                            {studentInfo ? (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                  <h4 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                                    <GraduationCap className="w-5 h-5 text-orange-600" />
                                    Academic Information
                                  </h4>
                                  <div className="space-y-3">
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">Department</p>
                                      <p className="text-sm text-gray-900">{studentInfo.department || 'N/A'}</p>
                                    </div>
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">SSC Percentage</p>
                                      <p className="text-sm text-gray-900">{studentInfo.sscPercentage ? `${studentInfo.sscPercentage}%` : 'N/A'}</p>
                                    </div>
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">HSC Percentage</p>
                                      <p className="text-sm text-gray-900">{studentInfo.hscPercentage ? `${studentInfo.hscPercentage}%` : 'N/A'}</p>
                                    </div>
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">Diploma Score</p>
                                      <p className="text-sm text-gray-900">{studentInfo.diplomaScore || 'N/A'}</p>
                                    </div>
                                    {studentInfo.cgpa && studentInfo.cgpa !== '-' && studentInfo.cgpa.trim() !== '' && (
                                      <div>
                                        <p className="text-xs font-medium text-gray-500 mb-1">CGPA</p>
                                        <p className="text-sm text-gray-900">{studentInfo.cgpa}</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div>
                                  <h4 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                                    <User className="w-5 h-5 text-orange-600" />
                                    Contact Information
                                  </h4>
                                  <div className="space-y-3">
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">Email</p>
                                      <p className="text-sm text-gray-900">{application.applicantEmail}</p>
                                    </div>
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">Phone</p>
                                      <p className="text-sm text-gray-900">{application.applicantPhone}</p>
                                    </div>
                                    <div>
                                      <p className="text-xs font-medium text-gray-500 mb-1">PRN / Student ID</p>
                                      <p className="text-sm text-gray-900">{application.applicantPrn}</p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-center py-4">
                                <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-orange-600"></div>
                                <p className="mt-2 text-sm text-gray-600">Loading student details...</p>
                              </div>
                            )}

                            {/* Interview Scheduling */}
                            {application.status === 'pending' && (
                              <div className="mt-6 pt-6 border-t border-gray-200">
                                <div className="flex flex-wrap gap-3">
                                  <button
                                    onClick={() => {
                                      setShowInterviewModal(application.id);
                                      setInterviewForm({
                                        interviewLink: application.interviewLink || '',
                                        interviewDate: application.interviewDate || '',
                                        interviewTime: application.interviewTime || '',
                                      });
                                    }}
                                    className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                                  >
                                    <Video className="w-4 h-4" />
                                    Schedule Interview
                                  </button>
                                  <button
                                    onClick={() => handleUpdateApplicationStatus(application.id, 'accepted')}
                                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg font-medium text-sm hover:bg-green-700 transition-colors"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    Accept
                                  </button>
                                  <button
                                    onClick={() => handleUpdateApplicationStatus(application.id, 'rejected')}
                                    className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg font-medium text-sm hover:bg-red-700 transition-colors"
                                  >
                                    <X className="w-4 h-4" />
                                    Reject
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Interview Details */}
                            {application.interviewLink && (
                              <div className="mt-6 pt-6 border-t border-gray-200">
                                <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                                  <Video className="w-5 h-5 text-orange-600" />
                                  Interview Scheduled
                                </h4>
                                <div className="bg-orange-50 rounded-lg p-4 space-y-2">
                                  <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-orange-600" />
                                    <span className="text-sm text-gray-900">
                                      Date: {application.interviewDate ? formatDate(application.interviewDate) : 'N/A'}
                                    </span>
                                  </div>
                                  {application.interviewTime && (
                                    <div className="flex items-center gap-2">
                                      <Clock className="w-4 h-4 text-orange-600" />
                                      <span className="text-sm text-gray-900">Time: {application.interviewTime}</span>
                                    </div>
                                  )}
                                  <div className="flex items-center gap-2">
                                    <Video className="w-4 h-4 text-orange-600" />
                                    <a
                                      href={application.interviewLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-sm text-orange-600 hover:text-orange-700 flex items-center gap-1"
                                    >
                                      Join Interview <ExternalLink className="w-3 h-3" />
                                    </a>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="mt-6 pt-6 border-t border-gray-200">
                              <button
                                onClick={() => navigate(`/user/${application.applicantPrn}`)}
                                className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                              >
                                <User className="w-4 h-4" />
                                View Full Profile
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <User className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Applications Yet</h3>
                  <p className="text-gray-600">Applications for your job postings will appear here.</p>
                </div>
              )}
            </div>
          )}

          {/* My Applied Jobs - For Students */}
          {activeTab === 'my-applications' && !isAlumni && (
            <div className="space-y-4">
              {myApplications.length > 0 ? (
                myApplications.map((application) => {
                  if (!application.job) return null;
                  const job = application.job;
                  
                  return (
                    <div key={application.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex-1">
                          <h3 className="text-xl font-bold text-gray-900 mb-2">{job.title}</h3>
                          <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 mb-3">
                            <div className="flex items-center gap-1">
                              <Building2 className="w-4 h-4" />
                              <span>{job.company}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <MapPin className="w-4 h-4" />
                              <span>{job.location}</span>
                            </div>
                            {job.salary && (
                              <div className="flex items-center gap-1">
                                <DollarSign className="w-4 h-4" />
                                <span>{job.salary}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              <span>Applied {formatDate(application.appliedAt)}</span>
                            </div>
                          </div>
                        </div>
                        <span className={`px-4 py-2 rounded-full text-sm font-semibold ${
                          application.status === 'accepted' ? 'bg-green-100 text-green-700' :
                          application.status === 'rejected' ? 'bg-red-100 text-red-700' :
                          'bg-yellow-100 text-yellow-700'
                        }`}>
                          {application.status.charAt(0).toUpperCase() + application.status.slice(1)}
                        </span>
                      </div>

                      <p className="text-gray-700 mb-4">{job.description}</p>

                      {/* Interview Details */}
                      {application.interviewLink && (
                        <div className="mb-4 p-4 bg-orange-50 rounded-lg border border-orange-200">
                          <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                            <Video className="w-5 h-5 text-orange-600" />
                            Interview Scheduled
                          </h4>
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-orange-600" />
                              <span className="text-sm text-gray-900">
                                Date: {application.interviewDate ? formatDate(application.interviewDate) : 'N/A'}
                              </span>
                            </div>
                            {application.interviewTime && (
                              <div className="flex items-center gap-2">
                                <Clock className="w-4 h-4 text-orange-600" />
                                <span className="text-sm text-gray-900">Time: {application.interviewTime}</span>
                              </div>
                            )}
                            <a
                              href={application.interviewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors mt-2"
                            >
                              <Video className="w-4 h-4" />
                              Join Interview
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                        <div className="text-sm text-gray-600">
                          Application Status: <span className="font-semibold">{application.status.charAt(0).toUpperCase() + application.status.slice(1)}</span>
                        </div>
                        <button
                          onClick={() => navigate(`/user/${job.postedByPrn}`)}
                          className="px-4 py-2 bg-orange-600 text-white rounded-lg font-medium text-sm hover:bg-orange-700 transition-colors"
                        >
                          View Recruiter Profile
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                  <Briefcase className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Applications Yet</h3>
                  <p className="text-gray-600">Your job applications will appear here.</p>
                </div>
              )}
            </div>
          )}

          {/* Interview Scheduling Modal */}
          {showInterviewModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
                <div className="p-6 border-b border-gray-200">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Video className="w-5 h-5 text-orange-600" />
                      Schedule Interview
                    </h3>
                    <button
                      onClick={() => {
                        setShowInterviewModal(null);
                        setInterviewForm({ interviewLink: '', interviewDate: '', interviewTime: '' });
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
                    handleScheduleInterview(showInterviewModal);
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
                      value={interviewForm.interviewLink}
                      onChange={(e) => setInterviewForm({ ...interviewForm, interviewLink: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      placeholder="https://meet.google.com/..."
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Interview Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={interviewForm.interviewDate}
                      onChange={(e) => setInterviewForm({ ...interviewForm, interviewDate: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Interview Time *
                    </label>
                    <input
                      type="time"
                      required
                      value={interviewForm.interviewTime}
                      onChange={(e) => setInterviewForm({ ...interviewForm, interviewTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex gap-3 pt-4 border-t border-gray-200">
                    <button
                      type="submit"
                      className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors"
                    >
                      Schedule Interview
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowInterviewModal(null);
                        setInterviewForm({ interviewLink: '', interviewDate: '', interviewTime: '' });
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

export default JobsPage;
