import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit2,
  GraduationCap,
  Image as ImageIcon,
  Mail,
  MoreVertical,
  Phone,
  Plus,
  Save,
  Trash2,
  Upload,
  User,
  X
} from 'lucide-react';
import { User as FirebaseUser, updateProfile } from 'firebase/auth';
import { auth, db, storage } from '@/config/firebase';
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';

interface Skill {
  id: string;
  name: string;
}

interface Certification {
  id: string;
  name: string;
  issuer: string;
  issueDate: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
  applyLink?: string;
}

interface Experience {
  id: string;
  company: string;
  position: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  description?: string;
  location?: string;
  companyWebsite?: string;
}

interface Interest {
  id: string;
  name: string;
}

interface Link {
  id: string;
  platform: string;
  url: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  technologies?: string[];
  startDate: string;
  endDate?: string;
  current: boolean;
  projectUrl?: string;
  repositoryUrl?: string;
  status?: 'completed' | 'in-progress' | 'on-hold';
}

interface UserData {
  fullName: string;
  email: string;
  phoneNumber: string;
  prnOrStudentId: string;
  createdAt: string;
  uid: string;
  profileImage?: string;
  backgroundImage?: string;
  skills?: Skill[];
  certifications?: Certification[];
  experience?: Experience[];
  interests?: Interest[];
  links?: Link[];
  projects?: Project[];
}

interface StudentVerificationData {
  isVerified: boolean;
  status: 'current' | 'alumni' | 'none';
  department?: string;
  graduationYear?: string;
  verifiedName?: string;
}

interface Post {
  id: string;
  userId: string;
  content: string;
  imageUrl?: string;
  videoUrl?: string;
  postType: 'text' | 'photo' | 'video' | 'event';
  eventDetails?: {
    title: string;
    date: string;
    location: string;
    description: string;
  };
  photoDescription?: string;
  createdAt: string;
  updatedAt?: string;
  likes?: string[];
  commentsCount?: number;
}

const ProfilePage = () => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [verificationData, setVerificationData] = useState<StudentVerificationData>({
    isVerified: false,
    status: 'none',
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<'profile' | 'background' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Skills state
  const [skills, setSkills] = useState<Skill[]>([]);
  const [newSkill, setNewSkill] = useState('');
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [editingSkillName, setEditingSkillName] = useState('');
  const [allAvailableSkills, setAllAvailableSkills] = useState<string[]>([]);
  const [skillSuggestions, setSkillSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const skillInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  
  // Certifications state
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [showCertificationForm, setShowCertificationForm] = useState(false);
  const [editingCertification, setEditingCertification] = useState<Certification | null>(null);
  const [certificationForm, setCertificationForm] = useState({
    name: '',
    issuer: '',
    issueDate: '',
    expiryDate: '',
    credentialId: '',
    credentialUrl: '',
    applyLink: '',
  });
  
  // Experience state
  const [experience, setExperience] = useState<Experience[]>([]);
  const [showExperienceForm, setShowExperienceForm] = useState(false);
  const [editingExperience, setEditingExperience] = useState<Experience | null>(null);
  const [experienceForm, setExperienceForm] = useState({
    company: '',
    position: '',
    startDate: '',
    endDate: '',
    current: false,
    description: '',
    location: '',
    companyWebsite: '',
  });

  // Interests state
  const [interests, setInterests] = useState<Interest[]>([]);
  const [newInterest, setNewInterest] = useState('');
  const [editingInterestId, setEditingInterestId] = useState<string | null>(null);
  const [editingInterestName, setEditingInterestName] = useState('');

  // Links state
  const [links, setLinks] = useState<Link[]>([]);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [editingLink, setEditingLink] = useState<Link | null>(null);
  const [linkForm, setLinkForm] = useState({
    platform: '',
    url: '',
  });
  const [showPlatformDropdown, setShowPlatformDropdown] = useState(false);
  const platformDropdownRef = useRef<HTMLDivElement>(null);

  // Projects state
  const [projects, setProjects] = useState<Project[]>([]);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectForm, setProjectForm] = useState({
    name: '',
    description: '',
    technologies: '',
    startDate: '',
    endDate: '',
    current: false,
    projectUrl: '',
    repositoryUrl: '',
    status: 'in-progress' as 'completed' | 'in-progress' | 'on-hold',
  });

  // Posts state
  const [posts, setPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [showPostMenu, setShowPostMenu] = useState<string | null>(null);

  // Fetch all available skills from all users
  const fetchAllSkills = async () => {
    try {
      const usersRef = collection(db, 'users');
      const usersSnapshot = await getDocs(usersRef);
      const skillMap = new Map<string, string>(); // key: lowercase, value: original case
      
      usersSnapshot.forEach((userDoc) => {
        const userData = userDoc.data();
        if (userData.skills && Array.isArray(userData.skills)) {
          userData.skills.forEach((skill: { name: string }) => {
            if (skill && skill.name && skill.name.trim()) {
              const skillName = skill.name.trim();
              const lowerKey = skillName.toLowerCase();
              // Keep the first occurrence (or prefer the one with proper capitalization)
              if (!skillMap.has(lowerKey)) {
                skillMap.set(lowerKey, skillName);
              }
            }
          });
        }
      });
      
      const uniqueSkills = Array.from(skillMap.values()).sort();
      setAllAvailableSkills(uniqueSkills);
    } catch (error) {
      console.error('Error fetching all skills:', error);
    }
  };

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      setUser(currentUser);
      
      if (currentUser) {
        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);
          
          if (userDocSnap.exists()) {
            const data = userDocSnap.data() as UserData;
            setUserData(data);
            setSkills(data.skills || []);
            setCertifications(data.certifications || []);
            setExperience(data.experience || []);
            setInterests(data.interests || []);
            setLinks(data.links || []);
            setProjects(data.projects || []);
            
            // Verify student status if PRN exists
            if (data.prnOrStudentId) {
              await verifyStudentStatus(data.prnOrStudentId, data.fullName);
            }
          } else {
            // Fallback to auth user data
            setUserData({
              fullName: currentUser.displayName || 'User',
              email: currentUser.email || '',
              phoneNumber: '',
              prnOrStudentId: '',
              createdAt: new Date().toISOString(),
              uid: currentUser.uid,
            });
          }
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      }
      
      setLoading(false);
    });

    // Fetch all available skills
    fetchAllSkills();

    return () => unsubscribe();
  }, []);

  // Fetch user's posts
  const fetchUserPosts = useCallback(async () => {
    if (!user) return;

    setLoadingPosts(true);
    try {
      // Try with orderBy first
      let postsQuery;
      try {
        postsQuery = query(
          collection(db, 'posts'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc')
        );
      } catch (error) {
        // Fallback: fetch without orderBy if index doesn't exist
        postsQuery = query(
          collection(db, 'posts'),
          where('userId', '==', user.uid)
        );
      }

      const postsSnapshot = await getDocs(postsQuery);
      const postsData: Post[] = [];
      
      postsSnapshot.forEach((doc) => {
        const data = doc.data() as Record<string, unknown>;
        postsData.push({
          id: doc.id,
          userId: (data.userId as string) || '',
          content: (data.content as string) || '',
          imageUrl: data.imageUrl as string | undefined,
          videoUrl: data.videoUrl as string | undefined,
          postType: (data.postType as Post['postType']) || 'text',
          eventDetails: data.eventDetails as Post['eventDetails'],
          photoDescription: data.photoDescription as string | undefined,
          createdAt: (data.createdAt as string) || doc.id,
          updatedAt: data.updatedAt as string | undefined,
          likes: (data.likes as string[]) || [],
          commentsCount: (data.commentsCount as number) || 0,
        });
      });
      
      // Sort by createdAt descending if we used fallback query
      postsData.sort((a, b) => {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return dateB - dateA;
      });
      
      setPosts(postsData);
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setLoadingPosts(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchUserPosts();
    }
  }, [user, fetchUserPosts]);

  // Handle clicks outside suggestions dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        skillInputRef.current &&
        !skillInputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Handle clicks outside platform dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        platformDropdownRef.current &&
        !platformDropdownRef.current.contains(event.target as Node)
      ) {
        setShowPlatformDropdown(false);
      }
    };

    if (showPlatformDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showPlatformDropdown]);


  const verifyStudentStatus = async (prn: string, userName: string) => {
    try {
      // Check in current students
      const currentStudentRef = doc(db, 'currentStudents', prn);
      const currentStudentDoc = await getDoc(currentStudentRef);
      
      if (currentStudentDoc.exists()) {
        const studentData = currentStudentDoc.data();
        const nameMatches = studentData.fullName?.toLowerCase().trim() === userName.toLowerCase().trim();
        
        setVerificationData({
          isVerified: nameMatches,
          status: 'current',
          department: studentData.department || '',
          verifiedName: studentData.fullName || '',
        });
        return;
      }
      
      // Check in alumni
      const alumniRef = doc(db, 'alumni', prn);
      const alumniDoc = await getDoc(alumniRef);
      
      if (alumniDoc.exists()) {
        const alumniData = alumniDoc.data();
        const nameMatches = alumniData.fullName?.toLowerCase().trim() === userName.toLowerCase().trim();
        
        setVerificationData({
          isVerified: nameMatches,
          status: 'alumni',
          department: alumniData.department || '',
          graduationYear: alumniData.graduationYear || '',
          verifiedName: alumniData.fullName || '',
        });
        return;
      }
      
      // Not found in either collection
      setVerificationData({
        isVerified: false,
        status: 'none',
      });
    } catch (error) {
      console.error('Error verifying student status:', error);
    }
  };

  const handleImageUpload = async (file: File, type: 'profile' | 'background') => {
    if (!user || !userData) return;

    setUploadingImage(type);
    setError(null);
    setSuccess(null);

    try {
      // Create a reference to the file location
      const fileExtension = file.name.split('.').pop();
      const fileName = `${type}_${user.uid}_${Date.now()}.${fileExtension}`;
      const storageRef = ref(storage, `users/${user.uid}/${fileName}`);

      // Upload file
      await uploadBytes(storageRef, file);

      // Get download URL
      const downloadURL = await getDownloadURL(storageRef);

      // Update Firestore
      const userDocRef = doc(db, 'users', user.uid);
      const updateData: Partial<UserData> = {};
      
      if (type === 'profile') {
        updateData.profileImage = downloadURL;
        // Also update Firebase Auth profile photo
        await updateProfile(user, {
          photoURL: downloadURL,
        });
      } else {
        updateData.backgroundImage = downloadURL;
      }

      await updateDoc(userDocRef, updateData);

      // Update local state
      setUserData({
        ...userData,
        ...updateData,
      });

      setSuccess(`${type === 'profile' ? 'Profile' : 'Background'} image updated successfully!`);
    } catch (err) {
      console.error('Error uploading image:', err);
      setError(`Failed to upload ${type} image. Please try again.`);
    } finally {
      setUploadingImage(null);
    }
  };

  const handleProfileImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError('Please select an image file');
        return;
      }
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        setError('Image size should be less than 5MB');
        return;
      }
      handleImageUpload(file, 'profile');
    }
    e.target.value = '';
  };

  const handleBackgroundImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError('Please select an image file');
        return;
      }
      // Validate file size (max 10MB for background)
      if (file.size > 10 * 1024 * 1024) {
        setError('Image size should be less than 10MB');
        return;
      }
      handleImageUpload(file, 'background');
    }
    e.target.value = '';
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  const formatMonthYear = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short'
    });
  };

  // Handle skill input change and show suggestions
  const handleSkillInputChange = (value: string) => {
    setNewSkill(value);
    setSelectedSuggestionIndex(-1);
    
    if (value.trim().length > 0) {
      const userSkills = skills.map(s => s.name.toLowerCase());
      const filtered = allAvailableSkills.filter(skill => {
        const skillLower = skill.toLowerCase();
        const valueLower = value.toLowerCase();
        // Don't show skills the user already has
        return !userSkills.includes(skillLower) && skillLower.includes(valueLower);
      });
      
      // Limit to 8 suggestions
      setSkillSuggestions(filtered.slice(0, 8));
      setShowSuggestions(filtered.length > 0);
    } else {
      setSkillSuggestions([]);
      setShowSuggestions(false);
    }
  };

  // Handle keyboard navigation in suggestions
  const handleSkillInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || skillSuggestions.length === 0) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddSkill();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedSuggestionIndex(prev => 
          prev < skillSuggestions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedSuggestionIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < skillSuggestions.length) {
          handleSelectSuggestion(skillSuggestions[selectedSuggestionIndex]);
        } else {
          handleAddSkill();
        }
        break;
      case 'Escape':
        e.preventDefault();
        setShowSuggestions(false);
        setSelectedSuggestionIndex(-1);
        break;
    }
  };

  // Handle skill suggestion selection
  const handleSelectSuggestion = (suggestion: string) => {
    setNewSkill(suggestion);
    setShowSuggestions(false);
    setSelectedSuggestionIndex(-1);
    skillInputRef.current?.focus();
  };

  // Skills functions
  const handleAddSkill = async () => {
    if (!newSkill.trim() || !user) return;
    
    const skillExists = skills.some(s => s.name.toLowerCase() === newSkill.trim().toLowerCase());
    if (skillExists) {
      setError('This skill already exists');
      return;
    }

    const newSkillObj: Skill = {
      id: Date.now().toString(),
      name: newSkill.trim(),
    };

    const updatedSkills = [...skills, newSkillObj];
    setSkills(updatedSkills);
    setNewSkill('');
    setShowSuggestions(false);
    
    // Refresh all available skills to include the new one
    await fetchAllSkills();

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { skills: updatedSkills });
      setSuccess('Skill added successfully!');
    } catch (err) {
      console.error('Error adding skill:', err);
      setError('Failed to add skill');
      setSkills(skills); // Revert on error
    }
  };

  const handleEditSkill = (skill: Skill) => {
    setEditingSkillId(skill.id);
    setEditingSkillName(skill.name);
  };

  const handleSaveSkill = async (skillId: string) => {
    if (!editingSkillName.trim() || !user) return;

    const skillExists = skills.some(s => s.id !== skillId && s.name.toLowerCase() === editingSkillName.trim().toLowerCase());
    if (skillExists) {
      setError('This skill already exists');
      return;
    }

    const updatedSkills = skills.map(s => 
      s.id === skillId ? { ...s, name: editingSkillName.trim() } : s
    );
    setSkills(updatedSkills);
    setEditingSkillId(null);
    setEditingSkillName('');

    // Refresh all available skills
    await fetchAllSkills();

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { skills: updatedSkills });
      setSuccess('Skill updated successfully!');
    } catch (err) {
      console.error('Error updating skill:', err);
      setError('Failed to update skill');
      setSkills(skills); // Revert on error
    }
  };

  const handleDeleteSkill = async (skillId: string) => {
    if (!user) return;

    const updatedSkills = skills.filter(s => s.id !== skillId);
    setSkills(updatedSkills);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { skills: updatedSkills });
      setSuccess('Skill deleted successfully!');
    } catch (err) {
      console.error('Error deleting skill:', err);
      setError('Failed to delete skill');
      setSkills(skills); // Revert on error
    }
  };

  // Certifications functions
  const handleAddCertification = () => {
    setEditingCertification(null);
    setCertificationForm({
      name: '',
      issuer: '',
      issueDate: '',
      expiryDate: '',
      credentialId: '',
      credentialUrl: '',
      applyLink: '',
    });
    setShowCertificationForm(true);
  };

  const handleEditCertification = (cert: Certification) => {
    setEditingCertification(cert);
    setCertificationForm({
      name: cert.name,
      issuer: cert.issuer,
      issueDate: cert.issueDate,
      expiryDate: cert.expiryDate || '',
      credentialId: cert.credentialId || '',
      credentialUrl: cert.credentialUrl || '',
      applyLink: cert.applyLink || '',
    });
    setShowCertificationForm(true);
  };

  const handleSaveCertification = async () => {
    if (!certificationForm.name.trim() || !certificationForm.issuer.trim() || !certificationForm.issueDate || !user) {
      setError('Please fill in all required fields');
      return;
    }

    // Build certification data object, only including defined values
    const certData: Certification = {
      id: editingCertification?.id || Date.now().toString(),
      name: certificationForm.name.trim(),
      issuer: certificationForm.issuer.trim(),
      issueDate: certificationForm.issueDate,
    };

    // Only add optional fields if they have values
    if (certificationForm.expiryDate) {
      certData.expiryDate = certificationForm.expiryDate;
    }
    
    const credentialIdTrimmed = certificationForm.credentialId.trim();
    if (credentialIdTrimmed) {
      certData.credentialId = credentialIdTrimmed;
    }
    
    const credentialUrlTrimmed = certificationForm.credentialUrl.trim();
    if (credentialUrlTrimmed) {
      certData.credentialUrl = credentialUrlTrimmed;
    }
    
    const applyLinkTrimmed = certificationForm.applyLink.trim();
    if (applyLinkTrimmed) {
      certData.applyLink = applyLinkTrimmed;
    }

    let updatedCertifications: Certification[];
    if (editingCertification) {
      updatedCertifications = certifications.map(c => 
        c.id === editingCertification.id ? certData : c
      );
    } else {
      updatedCertifications = [...certifications, certData];
    }

    setCertifications(updatedCertifications);
    setShowCertificationForm(false);
    setEditingCertification(null);
    setCertificationForm({
      name: '',
      issuer: '',
      issueDate: '',
      expiryDate: '',
      credentialId: '',
      credentialUrl: '',
      applyLink: '',
    });

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { certifications: updatedCertifications });
      setSuccess(`Certification ${editingCertification ? 'updated' : 'added'} successfully!`);
    } catch (err) {
      console.error('Error saving certification:', err);
      setError('Failed to save certification');
      setCertifications(certifications); // Revert on error
    }
  };

  const handleDeleteCertification = async (certId: string) => {
    if (!user) return;

    const updatedCertifications = certifications.filter(c => c.id !== certId);
    setCertifications(updatedCertifications);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { certifications: updatedCertifications });
      setSuccess('Certification deleted successfully!');
    } catch (err) {
      console.error('Error deleting certification:', err);
      setError('Failed to delete certification');
      setCertifications(certifications); // Revert on error
    }
  };

  // Experience functions
  const handleAddExperience = () => {
    setEditingExperience(null);
    setExperienceForm({
      company: '',
      position: '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
      location: '',
      companyWebsite: '',
    });
    setShowExperienceForm(true);
  };

  const handleEditExperience = (exp: Experience) => {
    setEditingExperience(exp);
    setExperienceForm({
      company: exp.company,
      position: exp.position,
      startDate: exp.startDate,
      endDate: exp.endDate || '',
      current: exp.current,
      description: exp.description || '',
      location: exp.location || '',
      companyWebsite: exp.companyWebsite || '',
    });
    setShowExperienceForm(true);
  };

  const handleSaveExperience = async () => {
    if (!experienceForm.company.trim() || !experienceForm.position.trim() || !experienceForm.startDate || !user) {
      setError('Please fill in all required fields');
      return;
    }

    if (!experienceForm.current && !experienceForm.endDate) {
      setError('Please provide an end date or mark as current position');
      return;
    }

    // Build experience data object, only including defined values
    const expData: Experience = {
      id: editingExperience?.id || Date.now().toString(),
      company: experienceForm.company.trim(),
      position: experienceForm.position.trim(),
      startDate: experienceForm.startDate,
      current: experienceForm.current,
    };

    // Only add optional fields if they have values
    if (!experienceForm.current && experienceForm.endDate) {
      expData.endDate = experienceForm.endDate;
    }
    
    const descriptionTrimmed = experienceForm.description.trim();
    if (descriptionTrimmed) {
      expData.description = descriptionTrimmed;
    }
    
    const locationTrimmed = experienceForm.location.trim();
    if (locationTrimmed) {
      expData.location = locationTrimmed;
    }
    
    const companyWebsiteTrimmed = experienceForm.companyWebsite.trim();
    if (companyWebsiteTrimmed) {
      expData.companyWebsite = companyWebsiteTrimmed;
    }

    let updatedExperience: Experience[];
    if (editingExperience) {
      updatedExperience = experience.map(e => 
        e.id === editingExperience.id ? expData : e
      );
    } else {
      updatedExperience = [...experience, expData];
    }

    setExperience(updatedExperience);
    setShowExperienceForm(false);
    setEditingExperience(null);
    setExperienceForm({
      company: '',
      position: '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
      location: '',
      companyWebsite: '',
    });

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { experience: updatedExperience });
      setSuccess(`Experience ${editingExperience ? 'updated' : 'added'} successfully!`);
    } catch (err) {
      console.error('Error saving experience:', err);
      setError('Failed to save experience');
      setExperience(experience); // Revert on error
    }
  };

  const handleDeleteExperience = async (expId: string) => {
    if (!user) return;

    const updatedExperience = experience.filter(e => e.id !== expId);
    setExperience(updatedExperience);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { experience: updatedExperience });
      setSuccess('Experience deleted successfully!');
    } catch (err) {
      console.error('Error deleting experience:', err);
      setError('Failed to delete experience');
      setExperience(experience); // Revert on error
    }
  };

  // Interests functions
  const handleAddInterest = async () => {
    if (!newInterest.trim() || !user) return;
    
    const interestExists = interests.some(i => i.name.toLowerCase() === newInterest.trim().toLowerCase());
    if (interestExists) {
      setError('This interest already exists');
      return;
    }

    const newInterestObj: Interest = {
      id: Date.now().toString(),
      name: newInterest.trim(),
    };

    const updatedInterests = [...interests, newInterestObj];
    setInterests(updatedInterests);
    setNewInterest('');

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { interests: updatedInterests });
      setSuccess('Interest added successfully!');
    } catch (err) {
      console.error('Error adding interest:', err);
      setError('Failed to add interest');
      setInterests(interests); // Revert on error
    }
  };

  const handleEditInterest = (interest: Interest) => {
    setEditingInterestId(interest.id);
    setEditingInterestName(interest.name);
  };

  const handleSaveInterest = async (interestId: string) => {
    if (!editingInterestName.trim() || !user) return;

    const interestExists = interests.some(i => i.id !== interestId && i.name.toLowerCase() === editingInterestName.trim().toLowerCase());
    if (interestExists) {
      setError('This interest already exists');
      return;
    }

    const updatedInterests = interests.map(i => 
      i.id === interestId ? { ...i, name: editingInterestName.trim() } : i
    );
    setInterests(updatedInterests);
    setEditingInterestId(null);
    setEditingInterestName('');

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { interests: updatedInterests });
      setSuccess('Interest updated successfully!');
    } catch (err) {
      console.error('Error updating interest:', err);
      setError('Failed to update interest');
      setInterests(interests); // Revert on error
    }
  };

  const handleDeleteInterest = async (interestId: string) => {
    if (!user) return;

    const updatedInterests = interests.filter(i => i.id !== interestId);
    setInterests(updatedInterests);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { interests: updatedInterests });
      setSuccess('Interest deleted successfully!');
    } catch (err) {
      console.error('Error deleting interest:', err);
      setError('Failed to delete interest');
      setInterests(interests); // Revert on error
    }
  };

  // Links functions
  const handleAddLink = () => {
    setEditingLink(null);
    setLinkForm({
      platform: '',
      url: '',
    });
    setShowPlatformDropdown(false);
    setShowLinkForm(true);
  };

  const handleEditLink = (link: Link) => {
    setEditingLink(link);
    setLinkForm({
      platform: link.platform,
      url: link.url,
    });
    setShowPlatformDropdown(false);
    setShowLinkForm(true);
  };

  const handleSaveLink = async () => {
    if (!linkForm.platform.trim() || !linkForm.url.trim() || !user) {
      setError('Please fill in all required fields');
      return;
    }

    // Validate URL format
    try {
      new URL(linkForm.url);
    } catch {
      setError('Please enter a valid URL (e.g., https://github.com/username)');
      return;
    }

    const linkData: Link = {
      id: editingLink?.id || Date.now().toString(),
      platform: linkForm.platform.trim(),
      url: linkForm.url.trim(),
    };

    let updatedLinks: Link[];
    if (editingLink) {
      updatedLinks = links.map(l => 
        l.id === editingLink.id ? linkData : l
      );
    } else {
      // Check if platform already exists
      const platformExists = links.some(l => l.platform.toLowerCase() === linkForm.platform.trim().toLowerCase());
      if (platformExists) {
        setError('This platform link already exists');
        return;
      }
      updatedLinks = [...links, linkData];
    }

    setLinks(updatedLinks);
    setShowLinkForm(false);
    setEditingLink(null);
    setLinkForm({
      platform: '',
      url: '',
    });
    setShowPlatformDropdown(false);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { links: updatedLinks });
      setSuccess(`Link ${editingLink ? 'updated' : 'added'} successfully!`);
    } catch (err) {
      console.error('Error saving link:', err);
      setError('Failed to save link');
      setLinks(links); // Revert on error
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    if (!user) return;

    const updatedLinks = links.filter(l => l.id !== linkId);
    setLinks(updatedLinks);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { links: updatedLinks });
      setSuccess('Link deleted successfully!');
    } catch (err) {
      console.error('Error deleting link:', err);
      setError('Failed to delete link');
      setLinks(links); // Revert on error
    }
  };

  // Projects functions
  const handleAddProject = () => {
    setEditingProject(null);
    setProjectForm({
      name: '',
      description: '',
      technologies: '',
      startDate: '',
      endDate: '',
      current: false,
      projectUrl: '',
      repositoryUrl: '',
      status: 'in-progress',
    });
    setShowProjectForm(true);
  };

  const handleEditProject = (project: Project) => {
    setEditingProject(project);
    setProjectForm({
      name: project.name,
      description: project.description || '',
      technologies: project.technologies?.join(', ') || '',
      startDate: project.startDate,
      endDate: project.endDate || '',
      current: project.current,
      projectUrl: project.projectUrl || '',
      repositoryUrl: project.repositoryUrl || '',
      status: project.status || 'in-progress',
    });
    setShowProjectForm(true);
  };

  const handleSaveProject = async () => {
    if (!projectForm.name.trim() || !projectForm.startDate || !user) {
      setError('Please fill in all required fields');
      return;
    }

    if (!projectForm.current && !projectForm.endDate) {
      setError('Please provide an end date or mark as current project');
      return;
    }

    // Parse technologies string into array
    const technologiesArray = projectForm.technologies
      .split(',')
      .map(tech => tech.trim())
      .filter(tech => tech.length > 0);

    // Build project data object
    const projectData: Project = {
      id: editingProject?.id || Date.now().toString(),
      name: projectForm.name.trim(),
      startDate: projectForm.startDate,
      current: projectForm.current,
      status: projectForm.status,
    };

    // Only add optional fields if they have values
    const descriptionTrimmed = projectForm.description.trim();
    if (descriptionTrimmed) {
      projectData.description = descriptionTrimmed;
    }

    if (technologiesArray.length > 0) {
      projectData.technologies = technologiesArray;
    }

    if (!projectForm.current && projectForm.endDate) {
      projectData.endDate = projectForm.endDate;
    }

    const projectUrlTrimmed = projectForm.projectUrl.trim();
    if (projectUrlTrimmed) {
      try {
        new URL(projectUrlTrimmed);
        projectData.projectUrl = projectUrlTrimmed;
      } catch {
        setError('Please enter a valid project URL');
        return;
      }
    }

    const repositoryUrlTrimmed = projectForm.repositoryUrl.trim();
    if (repositoryUrlTrimmed) {
      try {
        new URL(repositoryUrlTrimmed);
        projectData.repositoryUrl = repositoryUrlTrimmed;
      } catch {
        setError('Please enter a valid repository URL');
        return;
      }
    }

    let updatedProjects: Project[];
    if (editingProject) {
      updatedProjects = projects.map(p => 
        p.id === editingProject.id ? projectData : p
      );
    } else {
      updatedProjects = [...projects, projectData];
    }

    setProjects(updatedProjects);
    setShowProjectForm(false);
    setEditingProject(null);
    setProjectForm({
      name: '',
      description: '',
      technologies: '',
      startDate: '',
      endDate: '',
      current: false,
      projectUrl: '',
      repositoryUrl: '',
      status: 'in-progress',
    });

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { projects: updatedProjects });
      setSuccess(`Project ${editingProject ? 'updated' : 'added'} successfully!`);
    } catch (err) {
      console.error('Error saving project:', err);
      setError('Failed to save project');
      setProjects(projects); // Revert on error
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!user) return;

    const updatedProjects = projects.filter(p => p.id !== projectId);
    setProjects(updatedProjects);

    try {
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, { projects: updatedProjects });
      setSuccess('Project deleted successfully!');
    } catch (err) {
      console.error('Error deleting project:', err);
      setError('Failed to delete project');
      setProjects(projects); // Revert on error
    }
  };

  // Sort projects by start date (most recent first)
  const getSortedProjects = () => {
    return [...projects].sort((a, b) => {
      // Current projects should appear first
      if (a.current && !b.current) return -1;
      if (!a.current && b.current) return 1;
      
      // Then sort by start date (most recent first)
      const dateA = new Date(a.startDate).getTime();
      const dateB = new Date(b.startDate).getTime();
      return dateB - dateA;
    });
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-700';
      case 'in-progress':
        return 'bg-blue-100 text-blue-700';
      case 'on-hold':
        return 'bg-yellow-100 text-yellow-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getLinkIcon = (platform: string) => {
    const platformLower = platform.toLowerCase();
    if (platformLower.includes('github')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
        </svg>
      );
    } else if (platformLower.includes('linkedin')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
        </svg>
      );
    } else if (platformLower.includes('leetcode')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M16.102 17.57l-2.172-2.172a1.5 1.5 0 00-2.122 0l-2.172 2.172a1.5 1.5 0 001.061 2.561h6.444a1.5 1.5 0 001.061-2.561zM12.5 8.5a1.5 1.5 0 00-3 0v4.5a1.5 1.5 0 003 0V8.5zM11.5 1.5a1.5 1.5 0 00-3 0v3a1.5 1.5 0 003 0v-3zM16.5 1.5a1.5 1.5 0 00-3 0v3a1.5 1.5 0 003 0v-3zM6.5 1.5a1.5 1.5 0 00-3 0v3a1.5 1.5 0 003 0v-3z"/>
        </svg>
      );
    } else if (platformLower.includes('hackerrank')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M0 0v24h24V0zm9.95 8.002h1.805c.061 0 .111.05.111.111v7.767c0 .061-.05.111-.11.111H9.95a.111.111 0 01-.111-.11v-2.87H7.894v2.87c0 .06-.05.11-.11.11H5.976a.11.11 0 01-.11-.11V8.112c0-.06.05-.11.11-.11h1.806c.061 0 .11.05.11.11v2.869H9.84v-2.87c0-.06.05-.11.11-.11zm2.999 0h5.778c.061 0 .111.05.111.11v7.767a.11.11 0 01-.11.112h-5.78a.11.11 0 01-.11-.11v-7.77c0-.06.05-.11.11-.11z"/>
        </svg>
      );
    } else if (platformLower.includes('codechef')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm0 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
          <path d="M8.5 8.5h7v7h-7v-7zm1 1v5h5v-5h-5z"/>
        </svg>
      );
    } else if (platformLower.includes('codeforces')) {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M4.5 7.5C5.328 7.5 6 8.172 6 9v10.5c0 .828-.672 1.5-1.5 1.5S3 20.328 3 19.5V9c0-.828.672-1.5 1.5-1.5zM19.5 7.5c.828 0 1.5.672 1.5 1.5v10.5c0 .828-.672 1.5-1.5 1.5S18 20.328 18 19.5V9c0-.828.672-1.5 1.5-1.5z"/>
        </svg>
      );
    } else if (platformLower.includes('twitter') || platformLower === 'x') {
      return (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
        </svg>
      );
    } else if (platformLower.includes('portfolio')) {
      return <Briefcase className="w-5 h-5" />;
    } else if (platformLower.includes('website')) {
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
        </svg>
      );
    }
    return <Briefcase className="w-5 h-5" />;
  };

  // Platform options list
  const platformOptions = [
    { value: 'GitHub', label: 'GitHub' },
    { value: 'LinkedIn', label: 'LinkedIn' },
    { value: 'LeetCode', label: 'LeetCode' },
    { value: 'HackerRank', label: 'HackerRank' },
    { value: 'CodeChef', label: 'CodeChef' },
    { value: 'Codeforces', label: 'Codeforces' },
    { value: 'Twitter', label: 'Twitter' },
    { value: 'X', label: 'X (Twitter)' },
    { value: 'Portfolio', label: 'Portfolio' },
    { value: 'Website', label: 'Website' },
  ];

  // Format URL for display (show cleaner version)
  const formatUrl = (url: string) => {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace('www.', '') + urlObj.pathname;
    } catch {
      return url;
    }
  };

  // Get company logo from website URL
  const getCompanyLogo = (websiteUrl?: string) => {
    if (!websiteUrl) return null;
    try {
      const urlObj = new URL(websiteUrl);
      const domain = urlObj.hostname.replace('www.', '');
      // Use Google's favicon service
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
    } catch {
      return null;
    }
  };

  // Sort experiences by start date (most recent first)
  const getSortedExperiences = () => {
    return [...experience].sort((a, b) => {
      // Current experiences should appear first
      if (a.current && !b.current) return -1;
      if (!a.current && b.current) return 1;
      
      // Then sort by start date (most recent first)
      const dateA = new Date(a.startDate).getTime();
      const dateB = new Date(b.startDate).getTime();
      return dateB - dateA;
    });
  };

  // Delete post function with security checks
  const handleDeletePost = async (postId: string) => {
    if (!user) {
      setError('You must be logged in to delete posts');
      return;
    }

    const post = posts.find(p => p.id === postId);
    if (!post) {
      setError('Post not found');
      return;
    }

    // Security check: Only allow deleting own posts
    if (post.userId !== user.uid) {
      setError('You can only delete your own posts');
      return;
    }

    // Additional security: Verify in database before deletion
    try {
      const postRef = doc(db, 'posts', postId);
      const postDoc = await getDoc(postRef);
      
      if (!postDoc.exists()) {
        setError('Post not found');
        return;
      }

      const postData = postDoc.data();
      if (postData.userId !== user.uid) {
        setError('You can only delete your own posts');
        return;
      }
    } catch (error) {
      console.error('Error verifying post ownership:', error);
      setError('Failed to verify post ownership');
      return;
    }

    if (!window.confirm('Are you sure you want to delete this post? This action cannot be undone.')) return;

    try {
      // Delete all comments subcollection
      const commentsRef = collection(db, 'posts', postId, 'comments');
      const commentsSnapshot = await getDocs(commentsRef);
      const deletePromises = commentsSnapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);

      // Delete the post
      await deleteDoc(doc(db, 'posts', postId));
      
      // Update local state
      setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
      setSuccess('Post deleted successfully!');
      setShowPostMenu(null);
      
      // Refresh posts list
      await fetchUserPosts();
    } catch (error) {
      console.error('Error deleting post:', error);
      setError('Failed to delete post');
    }
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  // Calculate profile completion percentage
  const calculateProfileCompletion = () => {
    if (!userData) return { percentage: 0, missingFields: [] };

    const fields = [
      { name: 'Profile Image', completed: !!userData.profileImage },
      { name: 'Background Image', completed: !!userData.backgroundImage },
      { name: 'Phone Number', completed: !!userData.phoneNumber },
      { name: 'PRN/Student ID', completed: !!userData.prnOrStudentId },
      { name: 'Skills', completed: skills.length > 0 },
      { name: 'Certifications', completed: certifications.length > 0 },
      { name: 'Experience', completed: experience.length > 0 },
      { name: 'Interests', completed: interests.length > 0 },
      { name: 'Social Connect', completed: links.length > 0 },
      { name: 'Projects', completed: projects.length > 0 },
    ];

    const completedCount = fields.filter(f => f.completed).length;
    const percentage = Math.round((completedCount / fields.length) * 100);
    const missingFields = fields.filter(f => !f.completed).map(f => f.name);

    return { percentage, missingFields };
  };

  if (loading) {
    return (
      <RedditLayout showRightSidebar={false}>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading profile...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  if (!user || !userData) {
    return (
      <RedditLayout showRightSidebar={false}>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <p className="text-gray-600">No user data found</p>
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

          {/* Profile Completion Progress Bar */}
          {userData && (() => {
            const { percentage, missingFields } = calculateProfileCompletion();
            return (
              <div className="mb-4 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-semibold text-gray-900">Profile Completion</h3>
                    <span className={`text-2xl font-bold ${percentage === 100 ? 'text-green-600' : 'text-orange-600'}`}>
                      {percentage}%
                    </span>
                  </div>
                  {percentage < 100 && (
                    <p className="text-sm text-gray-600">
                      {100 - percentage}% remaining to complete your profile
                    </p>
                  )}
                </div>
                
                {/* Progress Bar */}
                <div className="w-full bg-gray-200 rounded-full h-3 mb-4 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      percentage === 100 
                        ? 'bg-gradient-to-r from-green-500 to-green-600' 
                        : 'bg-gradient-to-r from-orange-500 to-orange-600'
                    }`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                {/* Missing Fields */}
                {percentage < 100 && missingFields.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <p className="text-sm font-medium text-gray-700 mb-2">
                      Complete your profile by adding:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {missingFields.map((field, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-orange-50 text-orange-700 rounded-full text-xs font-medium"
                        >
                          <Plus className="w-3 h-3" />
                          {field}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {percentage === 100 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="flex items-center gap-2 text-green-600">
                      <CheckCircle2 className="w-5 h-5" />
                      <p className="text-sm font-medium">Your profile is complete! 🎉</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Profile Header Card */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-4">
            {/* Cover Image */}
            <div 
              className="h-48 bg-gradient-to-r from-orange-500 via-orange-500 to-orange-600 relative group"
              style={{
                backgroundImage: `url(${userData.backgroundImage || 'https://wallpapers.com/images/hd/technology-linkedin-background-mjv7fb4mwtkupgw7.jpg'})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              <div className="absolute inset-0 bg-black/10"></div>
              {editingProfile && (
                <label className="absolute top-4 right-4 flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white rounded-lg cursor-pointer transition-colors text-sm font-semibold text-gray-700 shadow-md">
                  <ImageIcon className="w-4 h-4" />
                  {uploadingImage === 'background' ? 'Uploading...' : 'Change Cover'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleBackgroundImageChange}
                    className="hidden"
                    disabled={uploadingImage !== null}
                  />
                </label>
              )}
            </div>
            
            {/* Profile Info Section */}
            <div className="relative px-6 pb-6">
              {/* Avatar */}
              <div className="absolute -top-16 left-6">
                <div className="relative group">
                  <div 
                    className="w-32 h-32 rounded-full border-4 border-white flex items-center justify-center shadow-lg overflow-hidden bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600"
                  >
                    {userData.profileImage ? (
                      <img 
                        src={userData.profileImage} 
                        alt={userData.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-white font-bold text-3xl">
                        {getInitials(userData.fullName)}
                      </span>
                    )}
                  </div>
                  {editingProfile && (
                    <label className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity">
                      <Upload className="w-6 h-6 text-white" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProfileImageChange}
                        className="hidden"
                        disabled={uploadingImage !== null}
                      />
                    </label>
                  )}
                  {uploadingImage === 'profile' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
                    </div>
                  )}
                </div>
              </div>
              
              {/* Edit Button */}
              <div className="flex justify-end pt-4">
                <button 
                  onClick={() => setEditingProfile(!editingProfile)}
                  className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-full hover:bg-gray-50 transition-colors text-sm font-semibold text-gray-700"
                >
                  <Edit2 className="w-4 h-4" />
                  {editingProfile ? 'Cancel Edit' : 'Edit Profile'}
                </button>
              </div>

              {/* User Info */}
              <div className="mt-12">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold text-gray-900">
                    {userData.fullName}
                  </h1>
                  {verificationData.isVerified && (
                    <div className="flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      Verified
                    </div>
                  )}
                  {verificationData.status === 'current' && (
                    <div className="flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">
                      <User className="w-4 h-4" />
                      Student
                    </div>
                  )}
                  {verificationData.status === 'alumni' && (
                    <div className="flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-semibold">
                      <GraduationCap className="w-4 h-4" />
                      Alumni
                    </div>
                  )}
                </div>
                
                {/* Quick Stats */}
                <div className="flex flex-wrap items-center gap-6 text-sm text-gray-600">
                  {verificationData.department && (
                    <div className="flex items-center gap-1">
                      <Briefcase className="w-4 h-4" />
                      <span>{verificationData.department}</span>
                    </div>
                  )}
                  {verificationData.status === 'alumni' && verificationData.graduationYear && (
                    <div className="flex items-center gap-1">
                      <GraduationCap className="w-4 h-4" />
                      <span>Graduated {verificationData.graduationYear}</span>
                    </div>
                  )}
                  {verificationData.status === 'current' && (
                    <div className="flex items-center gap-1">
                      <User className="w-4 h-4" />
                      <span>Student</span>
                    </div>
                  )}
                  {verificationData.status === 'alumni' && (
                    <div className="flex items-center gap-1">
                      <GraduationCap className="w-4 h-4" />
                      <span>Passed Out</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Content Grid */}
          <div className="grid grid-cols-12 gap-6">
            {/* Left Column - Main Info */}
            <div className="col-span-12 space-y-4">
              {/* About Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">About</h2>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Full Name</p>
                      <p className="text-sm text-gray-600">{userData.fullName}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Mail className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Email</p>
                      <p className="text-sm text-gray-600">{userData.email}</p>
                    </div>
                  </div>

                  {userData.phoneNumber && (
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                        <Phone className="w-5 h-5 text-orange-600" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-700 mb-1">Phone Number</p>
                        <p className="text-sm text-gray-600">{userData.phoneNumber}</p>
                      </div>
                    </div>
                  )}

                  {userData.prnOrStudentId && (
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                        <CreditCard className="w-5 h-5 text-orange-600" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-700 mb-1">PRN / Student ID</p>
                        <div className="flex items-center gap-2">
                          <p className="text-sm text-gray-600">{userData.prnOrStudentId}</p>
                          {!verificationData.isVerified && verificationData.status !== 'none' && (
                            <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
                              Name mismatch with records
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {verificationData.department && (
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                        <Briefcase className="w-5 h-5 text-orange-600" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-700 mb-1">Department</p>
                        <p className="text-sm text-gray-600">{verificationData.department}</p>
                      </div>
                    </div>
                  )}

                  {verificationData.status === 'alumni' && verificationData.graduationYear && (
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                        <GraduationCap className="w-5 h-5 text-orange-600" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-700 mb-1">Graduation Year</p>
                        <p className="text-sm text-gray-600">{verificationData.graduationYear}</p>
                      </div>
                    </div>
                  )}

                  {verificationData.status !== 'none' && (
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                        {verificationData.isVerified ? (
                          <CheckCircle2 className="w-5 h-5 text-green-600" />
                        ) : (
                          <User className="w-5 h-5 text-orange-600" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-700 mb-1">Verification Status</p>
                        <p className="text-sm text-gray-600">
                          {verificationData.isVerified 
                            ? 'Verified Student Record' 
                            : verificationData.status === 'current'
                            ? 'PRN found but name does not match records'
                            : verificationData.status === 'alumni'
                            ? 'Alumni PRN found but name does not match records'
                            : 'Not verified'}
                        </p>
                        {verificationData.verifiedName && !verificationData.isVerified && (
                          <p className="text-xs text-gray-500 mt-1">
                            Recorded name: {verificationData.verifiedName}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <Calendar className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700 mb-1">Member Since</p>
                      <p className="text-sm text-gray-600">{formatDate(userData.createdAt)}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Skills Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Skills</h2>
                  <button
                    onClick={handleAddSkill}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Skill
                  </button>
                </div>
                
                <div className="mb-4 flex gap-2 relative">
                  <div className="flex-1 relative">
                    <input
                      ref={skillInputRef}
                      type="text"
                      value={newSkill}
                      onChange={(e) => handleSkillInputChange(e.target.value)}
                      onKeyDown={handleSkillInputKeyDown}
                      onFocus={() => {
                        if (newSkill.trim().length > 0 && skillSuggestions.length > 0) {
                          setShowSuggestions(true);
                        }
                      }}
                      placeholder="Add a skill (e.g., JavaScript, React)"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm"
                    />
                    {/* Suggestions Dropdown */}
                    {showSuggestions && skillSuggestions.length > 0 && (
                      <div
                        ref={suggestionsRef}
                        className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto"
                      >
                        <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100">
                          Suggested Skills
                        </div>
                        {skillSuggestions.map((suggestion, index) => (
                          <button
                            key={index}
                            type="button"
                            onClick={() => handleSelectSuggestion(suggestion)}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors flex items-center gap-2 ${
                              selectedSuggestionIndex === index
                                ? 'bg-orange-100 text-orange-700'
                                : 'text-gray-700 hover:bg-orange-50 hover:text-orange-700'
                            }`}
                            onMouseEnter={() => setSelectedSuggestionIndex(index)}
                          >
                            <span className="flex-1">{suggestion}</span>
                            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleAddSkill}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                  >
                    Add
                  </button>
                </div>

                {skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <div
                        key={skill.id}
                        className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 text-orange-700 rounded-full text-sm font-medium group"
                      >
                        {editingSkillId === skill.id ? (
                          <>
                            <input
                              type="text"
                              value={editingSkillName}
                              onChange={(e) => setEditingSkillName(e.target.value)}
                              onKeyPress={(e) => e.key === 'Enter' && handleSaveSkill(skill.id)}
                              className="px-2 py-0.5 border border-orange-300 rounded text-sm w-32 focus:outline-none focus:ring-1 focus:ring-orange-500"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSaveSkill(skill.id)}
                              className="text-green-600 hover:text-green-700"
                            >
                              <Save className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditingSkillId(null);
                                setEditingSkillName('');
                              }}
                              className="text-gray-600 hover:text-gray-700"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <span>{skill.name}</span>
                            <>
                              <button
                                onClick={() => handleEditSkill(skill)}
                                className="opacity-0 group-hover:opacity-100 text-orange-600 hover:text-orange-700 transition-opacity"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => handleDeleteSkill(skill.id)}
                                className="opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-700 transition-opacity"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-8">
                    <button
                      onClick={handleAddSkill}
                      className="flex flex-col items-center gap-2 px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50 transition-colors text-gray-500 hover:text-orange-600"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-sm font-medium">Add your first skill</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Certifications Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Certifications</h2>
                  <button
                    onClick={handleAddCertification}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Certification
                  </button>
                </div>

                {certifications.length > 0 ? (
                  <div className="space-y-4">
                    {certifications.map((cert) => (
                      <div
                        key={cert.id}
                        className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 transition-colors group"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <Award className="w-5 h-5 text-orange-600" />
                              <h3 className="font-semibold text-gray-900">{cert.name}</h3>
                            </div>
                            <p className="text-sm text-gray-600 mb-2">{cert.issuer}</p>
                            <div className="flex flex-wrap gap-4 text-xs text-gray-500">
                              <span>Issued: {formatMonthYear(cert.issueDate)}</span>
                              {cert.expiryDate && <span>Expires: {formatMonthYear(cert.expiryDate)}</span>}
                              {cert.credentialId && <span>ID: {cert.credentialId}</span>}
                            </div>
                            <div className="flex flex-wrap gap-3 mt-2">
                              {cert.credentialUrl && (
                                <a
                                  href={cert.credentialUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-orange-600 hover:text-orange-700 inline-block"
                                >
                                  View Credential →
                                </a>
                              )}
                              {cert.applyLink && (
                                <a
                                  href={cert.applyLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-green-600 hover:text-green-700 inline-block"
                                >
                                  Apply for Certification →
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleEditCertification(cert)}
                              className="p-2 text-orange-600 hover:bg-orange-50 rounded-md transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteCertification(cert.id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-8">
                    <button
                      onClick={handleAddCertification}
                      className="flex flex-col items-center gap-2 px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50 transition-colors text-gray-500 hover:text-orange-600"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-sm font-medium">Add your first certification</span>
                    </button>
                  </div>
                )}

                {/* Certification Form Modal */}
                {showCertificationForm && (
                  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                      <div className="p-6 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {editingCertification ? 'Edit Certification' : 'Add Certification'}
                          </h3>
                          <button
                            onClick={() => {
                              setShowCertificationForm(false);
                              setEditingCertification(null);
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="p-6 space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Certification Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={certificationForm.name}
                            onChange={(e) => setCertificationForm({ ...certificationForm, name: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., AWS Certified Solutions Architect"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Issuing Organization <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={certificationForm.issuer}
                            onChange={(e) => setCertificationForm({ ...certificationForm, issuer: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., Amazon Web Services"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Issue Date <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="date"
                              value={certificationForm.issueDate}
                              onChange={(e) => setCertificationForm({ ...certificationForm, issueDate: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Expiry Date
                            </label>
                            <input
                              type="date"
                              value={certificationForm.expiryDate}
                              onChange={(e) => setCertificationForm({ ...certificationForm, expiryDate: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Credential ID
                          </label>
                          <input
                            type="text"
                            value={certificationForm.credentialId}
                            onChange={(e) => setCertificationForm({ ...certificationForm, credentialId: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., ABC123XYZ"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Credential URL
                          </label>
                          <input
                            type="url"
                            value={certificationForm.credentialUrl}
                            onChange={(e) => setCertificationForm({ ...certificationForm, credentialUrl: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="https://..."
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Apply Link
                          </label>
                          <input
                            type="url"
                            value={certificationForm.applyLink}
                            onChange={(e) => setCertificationForm({ ...certificationForm, applyLink: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="https://... (Link to apply for this certification)"
                          />
                          <p className="text-xs text-gray-500 mt-1">Link to apply for or learn more about this certification</p>
                        </div>
                      </div>
                      <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowCertificationForm(false);
                            setEditingCertification(null);
                          }}
                          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveCertification}
                          className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Experience Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Experience</h2>
                  <button
                    onClick={handleAddExperience}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Experience
                  </button>
                </div>

                {experience.length > 0 ? (
                  <div className="space-y-4">
                    {getSortedExperiences().map((exp) => {
                      const companyLogo = getCompanyLogo(exp.companyWebsite);
                      return (
                      <div
                        key={exp.id}
                          className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 transition-colors group"
                      >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-4 flex-1 min-w-0">
                              {/* Company Logo */}
                              {companyLogo ? (
                                <div className="flex-shrink-0">
                                  <div className="w-16 h-16 rounded-lg bg-white border border-gray-200 flex items-center justify-center overflow-hidden shadow-sm">
                                    <img
                                      src={companyLogo}
                                      alt={exp.company}
                                      className="w-full h-full object-contain p-2"
                                      onError={(e) => {
                                        // Fallback to icon if logo fails to load
                                        const target = e.target as HTMLImageElement;
                                        target.style.display = 'none';
                                        if (target.parentElement) {
                                          target.parentElement.innerHTML = '<svg class="w-8 h-8 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>';
                                        }
                                      }}
                                    />
                            </div>
                                </div>
                              ) : (
                                <div className="flex-shrink-0">
                                  <div className="w-16 h-16 rounded-lg bg-orange-50 border border-orange-200 flex items-center justify-center">
                                    <Briefcase className="w-8 h-8 text-orange-600" />
                                  </div>
                                </div>
                              )}
                              
                              {/* Experience Details */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between gap-2 mb-2">
                                  <div className="flex-1 min-w-0">
                                    <h3 className="font-semibold text-gray-900 text-lg mb-1">{exp.position}</h3>
                                    <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-gray-700">{exp.company}</p>
                              {exp.companyWebsite && (
                                <a
                                  href={exp.companyWebsite}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                          className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 transition-colors"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                          <span>Visit Website</span>
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              )}
                            </div>
                                  </div>
                                </div>
                                
                            {exp.location && (
                                  <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    {exp.location}
                                  </p>
                            )}
                                
                                <div className="flex items-center gap-2 text-xs text-gray-500 mb-2 flex-wrap">
                                  <span className="flex items-center gap-1">
                                    <Calendar className="w-3 h-3" />
                                    {formatMonthYear(exp.startDate)}
                                  </span>
                              <span>—</span>
                              <span>{exp.current ? 'Present' : formatMonthYear(exp.endDate!)}</span>
                              {exp.current && (
                                <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                  Current
                                </span>
                              )}
                            </div>
                                
                            {exp.description && (
                                  <p className="text-sm text-gray-600 mt-2 whitespace-pre-line leading-relaxed">{exp.description}</p>
                            )}
                          </div>
                            </div>
                            
                            {/* Action Buttons */}
                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                            <button
                              onClick={() => handleEditExperience(exp)}
                                className="p-2 text-orange-600 hover:bg-orange-50 rounded-md transition-colors"
                                title="Edit experience"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteExperience(exp.id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                title="Delete experience"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-8">
                    <button
                      onClick={handleAddExperience}
                      className="flex flex-col items-center gap-2 px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50 transition-colors text-gray-500 hover:text-orange-600"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-sm font-medium">Add your first experience</span>
                    </button>
                  </div>
                )}

                {/* Experience Form Modal */}
                {showExperienceForm && (
                  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                      <div className="p-6 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {editingExperience ? 'Edit Experience' : 'Add Experience'}
                          </h3>
                          <button
                            onClick={() => {
                              setShowExperienceForm(false);
                              setEditingExperience(null);
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="p-6 space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Company <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={experienceForm.company}
                            onChange={(e) => setExperienceForm({ ...experienceForm, company: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., Google"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Position/Title <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={experienceForm.position}
                            onChange={(e) => setExperienceForm({ ...experienceForm, position: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., Software Engineer"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Location
                          </label>
                          <input
                            type="text"
                            value={experienceForm.location}
                            onChange={(e) => setExperienceForm({ ...experienceForm, location: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., San Francisco, CA"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Company Website
                          </label>
                          <input
                            type="url"
                            value={experienceForm.companyWebsite}
                            onChange={(e) => setExperienceForm({ ...experienceForm, companyWebsite: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="https://..."
                          />
                          <p className="text-xs text-gray-500 mt-1">Link to the company's website</p>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Start Date <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="date"
                              value={experienceForm.startDate}
                              onChange={(e) => setExperienceForm({ ...experienceForm, startDate: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              End Date
                            </label>
                            <input
                              type="date"
                              value={experienceForm.endDate}
                              onChange={(e) => setExperienceForm({ ...experienceForm, endDate: e.target.value, current: false })}
                              disabled={experienceForm.current}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="current"
                            checked={experienceForm.current}
                            onChange={(e) => setExperienceForm({ ...experienceForm, current: e.target.checked, endDate: e.target.checked ? '' : experienceForm.endDate })}
                            className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                          />
                          <label htmlFor="current" className="text-sm font-medium text-gray-700">
                            I currently work here
                          </label>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Description
                          </label>
                          <textarea
                            value={experienceForm.description}
                            onChange={(e) => setExperienceForm({ ...experienceForm, description: e.target.value })}
                            rows={4}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="Describe your role and achievements..."
                          />
                        </div>
                      </div>
                      <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowExperienceForm(false);
                            setEditingExperience(null);
                          }}
                          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveExperience}
                          className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Social Connect Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Social Connect</h2>
                  <button
                    onClick={handleAddLink}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Social Link
                  </button>
                </div>

                {links.length > 0 ? (
                  <div className="space-y-3">
                    {[...links].sort((a, b) => a.platform.localeCompare(b.platform)).map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:border-orange-300 transition-colors group"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0 text-orange-600">
                            {getLinkIcon(link.platform)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">{link.platform}</p>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-orange-600 hover:text-orange-700 truncate block"
                              onClick={(e) => e.stopPropagation()}
                              title={link.url}
                            >
                              {formatUrl(link.url)}
                            </a>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => handleEditLink(link)}
                            className="p-2 text-orange-600 hover:bg-orange-50 rounded-md transition-colors"
                            title="Edit link"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteLink(link.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete link"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-8">
                    <button
                      onClick={handleAddLink}
                      className="flex flex-col items-center gap-2 px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50 transition-colors text-gray-500 hover:text-orange-600"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-sm font-medium">Add your first social link</span>
                    </button>
                  </div>
                )}

                {/* Link Form Modal */}
                {showLinkForm && (
                  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
                      <div className="p-6 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {editingLink ? 'Edit Social Link' : 'Add Social Link'}
                          </h3>
                          <button
                            onClick={() => {
                              setShowLinkForm(false);
                              setEditingLink(null);
                              setLinkForm({ platform: '', url: '' });
                              setShowPlatformDropdown(false);
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="p-6 space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Platform <span className="text-red-500">*</span>
                          </label>
                          <div className="relative" ref={platformDropdownRef}>
                            <button
                              type="button"
                              onClick={() => setShowPlatformDropdown(!showPlatformDropdown)}
                              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 bg-white text-left flex items-center justify-between hover:border-gray-400 transition-colors"
                            >
                              <div className="flex items-center gap-3">
                                {linkForm.platform ? (
                                  <>
                                    <div className="w-5 h-5 text-orange-600 flex-shrink-0">
                                      {getLinkIcon(linkForm.platform)}
                                    </div>
                                    <span className="text-gray-900 font-medium">{linkForm.platform}</span>
                                  </>
                                ) : (
                                  <span className="text-gray-500">Select Platform</span>
                                )}
                              </div>
                              <svg
                                className={`w-5 h-5 text-gray-400 transition-transform ${showPlatformDropdown ? 'transform rotate-180' : ''}`}
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                            
                            {showPlatformDropdown && (
                              <div className="absolute z-50 w-full mt-2 bg-white border border-gray-200 rounded-lg shadow-lg max-h-80 overflow-y-auto">
                                <div className="p-2">
                                  {platformOptions.map((platform) => (
                                    <button
                                      key={platform.value}
                                      type="button"
                                      onClick={() => {
                                        setLinkForm({ ...linkForm, platform: platform.value });
                                        setShowPlatformDropdown(false);
                                      }}
                                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${
                                        linkForm.platform === platform.value
                                          ? 'bg-orange-50 text-orange-700'
                                          : 'text-gray-700 hover:bg-gray-50'
                                      }`}
                                    >
                                      <div className="w-5 h-5 text-orange-600 flex-shrink-0">
                                        {getLinkIcon(platform.value)}
                                      </div>
                                      <span className="font-medium">{platform.label}</span>
                                      {linkForm.platform === platform.value && (
                                        <svg className="w-4 h-4 ml-auto text-orange-600" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                        </svg>
                                      )}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            URL <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="url"
                            value={linkForm.url}
                            onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="https://..."
                          />
                          <p className="text-xs text-gray-500 mt-1">Enter the full URL (e.g., https://github.com/username)</p>
                        </div>
                      </div>
                      <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowLinkForm(false);
                            setEditingLink(null);
                            setLinkForm({ platform: '', url: '' });
                            setShowPlatformDropdown(false);
                          }}
                          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveLink}
                          className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Projects Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Projects</h2>
                  <button
                    onClick={handleAddProject}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Project
                  </button>
                </div>

                {projects.length > 0 ? (
                  <div className="space-y-4">
                    {getSortedProjects().map((project) => (
                      <div
                        key={project.id}
                        className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 transition-colors group"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <h3 className="font-semibold text-gray-900 text-lg">{project.name}</h3>
                                  {project.status && (
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(project.status)}`}>
                                      {project.status === 'in-progress' ? 'In Progress' : project.status === 'on-hold' ? 'On Hold' : 'Completed'}
                                    </span>
                                  )}
                                  {project.current && (
                                    <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                      Current
                                    </span>
                                  )}
                                </div>
                                {project.description && (
                                  <p className="text-sm text-gray-600 mt-2 leading-relaxed">{project.description}</p>
                                )}
                              </div>
                            </div>

                            {project.technologies && project.technologies.length > 0 && (
                              <div className="flex flex-wrap gap-2 mt-3 mb-3">
                                {project.technologies.map((tech, index) => (
                                  <span
                                    key={index}
                                    className="px-2 py-1 bg-orange-50 text-orange-700 rounded-md text-xs font-medium"
                                  >
                                    {tech}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-4 text-xs text-gray-500 mb-2 flex-wrap">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {formatMonthYear(project.startDate)}
                              </span>
                              <span>—</span>
                              <span>{project.current ? 'Present' : project.endDate ? formatMonthYear(project.endDate) : 'Ongoing'}</span>
                            </div>

                            <div className="flex flex-wrap gap-3 mt-3">
                              {project.projectUrl && (
                                <a
                                  href={project.projectUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 transition-colors"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <span>Live Demo</span>
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              )}
                              {project.repositoryUrl && (
                                <a
                                  href={project.repositoryUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-gray-600 hover:text-gray-700 inline-flex items-center gap-1 transition-colors"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                                  </svg>
                                  <span>Repository</span>
                                </a>
                              )}
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                            <button
                              onClick={() => handleEditProject(project)}
                              className="p-2 text-orange-600 hover:bg-orange-50 rounded-md transition-colors"
                              title="Edit project"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteProject(project.id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                              title="Delete project"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-8">
                    <button
                      onClick={handleAddProject}
                      className="flex flex-col items-center gap-2 px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50 transition-colors text-gray-500 hover:text-orange-600"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-sm font-medium">Add your first project</span>
                    </button>
                  </div>
                )}

                {/* Project Form Modal */}
                {showProjectForm && (
                  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                      <div className="p-6 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {editingProject ? 'Edit Project' : 'Add Project'}
                          </h3>
                          <button
                            onClick={() => {
                              setShowProjectForm(false);
                              setEditingProject(null);
                            }}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                      <div className="p-6 space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Project Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={projectForm.name}
                            onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., E-Commerce Website"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Description
                          </label>
                          <textarea
                            value={projectForm.description}
                            onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                            rows={4}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="Describe your project, its features, and your role..."
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Technologies
                          </label>
                          <input
                            type="text"
                            value={projectForm.technologies}
                            onChange={(e) => setProjectForm({ ...projectForm, technologies: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="e.g., React, Node.js, MongoDB (comma-separated)"
                          />
                          <p className="text-xs text-gray-500 mt-1">Separate technologies with commas</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Status
                          </label>
                          <select
                            value={projectForm.status}
                            onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value as 'completed' | 'in-progress' | 'on-hold' })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="in-progress">In Progress</option>
                            <option value="completed">Completed</option>
                            <option value="on-hold">On Hold</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Start Date <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="date"
                              value={projectForm.startDate}
                              onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              End Date
                            </label>
                            <input
                              type="date"
                              value={projectForm.endDate}
                              onChange={(e) => setProjectForm({ ...projectForm, endDate: e.target.value, current: false })}
                              disabled={projectForm.current}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="current-project"
                            checked={projectForm.current}
                            onChange={(e) => setProjectForm({ ...projectForm, current: e.target.checked, endDate: e.target.checked ? '' : projectForm.endDate })}
                            className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                          />
                          <label htmlFor="current-project" className="text-sm font-medium text-gray-700">
                            I'm currently working on this project
                          </label>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Live Demo URL
                          </label>
                          <input
                            type="url"
                            value={projectForm.projectUrl}
                            onChange={(e) => setProjectForm({ ...projectForm, projectUrl: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="https://..."
                          />
                          <p className="text-xs text-gray-500 mt-1">Link to the live project/demo</p>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Repository URL
                          </label>
                          <input
                            type="url"
                            value={projectForm.repositoryUrl}
                            onChange={(e) => setProjectForm({ ...projectForm, repositoryUrl: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            placeholder="https://github.com/..."
                          />
                          <p className="text-xs text-gray-500 mt-1">Link to the source code repository</p>
                        </div>
                      </div>
                      <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                        <button
                          onClick={() => {
                            setShowProjectForm(false);
                            setEditingProject(null);
                          }}
                          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveProject}
                          className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Interests Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Interests</h2>
                  <button
                    onClick={handleAddInterest}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-md transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Interest
                  </button>
                </div>
                
                <div className="mb-4 flex gap-2">
                  <input
                    type="text"
                    value={newInterest}
                    onChange={(e) => setNewInterest(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleAddInterest()}
                    placeholder="Add an interest (e.g., Machine Learning, Web Development)"
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm"
                  />
                  <button
                    onClick={handleAddInterest}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors text-sm font-medium"
                  >
                    Add
                  </button>
                </div>

                {interests.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {interests.map((interest) => (
                      <div
                        key={interest.id}
                        className="flex items-center gap-2 px-3 py-1.5 bg-orange-50 text-orange-700 rounded-full text-sm font-medium group"
                      >
                        {editingInterestId === interest.id ? (
                          <>
                            <input
                              type="text"
                              value={editingInterestName}
                              onChange={(e) => setEditingInterestName(e.target.value)}
                              onKeyPress={(e) => e.key === 'Enter' && handleSaveInterest(interest.id)}
                              className="px-2 py-0.5 border border-orange-300 rounded text-sm w-32 focus:outline-none focus:ring-1 focus:ring-orange-500"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSaveInterest(interest.id)}
                              className="text-green-600 hover:text-green-700"
                            >
                              <Save className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditingInterestId(null);
                                setEditingInterestName('');
                              }}
                              className="text-gray-600 hover:text-gray-700"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <span>{interest.name}</span>
                            <>
                              <button
                                onClick={() => handleEditInterest(interest)}
                                className="opacity-0 group-hover:opacity-100 text-orange-600 hover:text-orange-700 transition-opacity"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => handleDeleteInterest(interest.id)}
                                className="opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-700 transition-opacity"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-8">
                    <button
                      onClick={handleAddInterest}
                      className="flex flex-col items-center gap-2 px-6 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-400 hover:bg-orange-50 transition-colors text-gray-500 hover:text-orange-600"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-sm font-medium">Add your first interest</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Posts Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">My Posts</h2>
                  <span className="text-sm text-gray-500">{posts.length} {posts.length === 1 ? 'post' : 'posts'}</span>
                </div>

                {loadingPosts ? (
                  <div className="text-center py-8">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
                    <p className="mt-4 text-sm text-gray-600">Loading posts...</p>
                  </div>
                ) : posts.length > 0 ? (
                  <div className="space-y-4">
                    {posts.map((post) => (
                      <div
                        key={post.id}
                        className="border border-gray-200 rounded-lg p-4 hover:border-orange-300 transition-colors group"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              <span className="text-xs text-gray-500">
                                {formatTimeAgo(post.createdAt)}
                                {post.updatedAt && post.updatedAt !== post.createdAt && (
                                  <span className="text-gray-400 ml-1">• Edited</span>
                                )}
                              </span>
                              {post.postType === 'event' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-semibold">
                                  <Calendar className="w-3 h-3" />
                                  Event
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line mb-2">
                              {post.content}
                            </p>
                            {post.imageUrl && (
                              <div className="mb-2 rounded-lg overflow-hidden border border-gray-100">
                                <img
                                  src={post.imageUrl}
                                  alt="Post"
                                  className="w-full h-auto max-h-64 object-cover"
                                />
                                {post.photoDescription && (
                                  <div className="p-2 bg-gray-50 border-t border-gray-100">
                                    <p className="text-xs text-gray-600 italic">{post.photoDescription}</p>
                                  </div>
                                )}
                              </div>
                            )}
                            {post.videoUrl && (
                              <div className="mb-2 rounded-lg overflow-hidden border border-gray-100">
                                <video
                                  src={post.videoUrl}
                                  controls
                                  className="w-full h-auto max-h-64"
                                />
                              </div>
                            )}
                            {post.postType === 'event' && post.eventDetails && (
                              <div className="mt-2 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                                <h4 className="font-semibold text-sm text-gray-900 mb-1">{post.eventDetails.title}</h4>
                                <div className="text-xs text-gray-600 space-y-1">
                                  <div className="flex items-center gap-1">
                                    <Calendar className="w-3 h-3" />
                                    <span>{new Date(post.eventDetails.date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span>📍</span>
                                    <span>{post.eventDetails.location}</span>
                                  </div>
                                </div>
                              </div>
                            )}
                            <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
                              {post.likes && post.likes.length > 0 && (
                                <span>{post.likes.length} {post.likes.length === 1 ? 'like' : 'likes'}</span>
                              )}
                              {post.commentsCount && post.commentsCount > 0 && (
                                <span>{post.commentsCount} {post.commentsCount === 1 ? 'comment' : 'comments'}</span>
                              )}
                            </div>
                          </div>
                          <div className="relative ml-4">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowPostMenu(showPostMenu === post.id ? null : post.id);
                              }}
                              className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600 opacity-0 group-hover:opacity-100"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                            {showPostMenu === post.id && (
                              <div 
                                className="absolute right-0 top-10 bg-white border border-gray-200 rounded-lg shadow-lg z-50 min-w-[150px]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {post.userId === user?.uid && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeletePost(post.id);
                                      setShowPostMenu(null);
                                    }}
                                    className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    Delete Post
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-sm text-gray-500">You haven't posted anything yet</p>
                  </div>
                )}
              </div>

              {/* Activity Section */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Activity</h2>
                <div className="text-center py-8">
                  <p className="text-sm text-gray-500">No activity to show yet</p>
                </div>
              </div>
            </div>

          </div>
      </div>

      {/* Click outside handler for post menu */}
      {showPostMenu && (
        <div
          className="fixed inset-0 z-30"
          onClick={(e) => {
            // Only close if clicking directly on the backdrop, not on menu items
            if (e.target === e.currentTarget) {
              setShowPostMenu(null);
            }
          }}
        />
      )}
    </RedditLayout>
  );
};

export default ProfilePage;
