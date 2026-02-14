import { Calendar, Copy, FileText, Image as ImageIcon, MessageCircle, MoreVertical, Send, Share2, Tag, ThumbsUp, Trash2, Video, X } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db, storage } from '@/config/firebase';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { onAuthStateChanged } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

interface UserData {
  fullName?: string;
  profileImage?: string;
  prnOrStudentId?: string;
}

interface Comment {
  id: string;
  userId: string;
  userName: string;
  userProfileImage?: string;
  content: string;
  createdAt: { toDate?: () => Date } | string | Date;
}

interface Post {
  id: string;
  userId: string;
  userName?: string;
  userProfileImage?: string;
  userPrn?: string;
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
  taggedUsers?: Array<{
    userId: string;
    userName: string;
    prnOrStudentId?: string;
  }>;
  createdAt: string;
  updatedAt?: string;
  likes?: string[];
  commentsCount?: number;
  shares?: number;
  sends?: number;
}

interface StudentUser {
  uid: string;
  fullName: string;
  profileImage?: string;
  prnOrStudentId?: string;
}

const FeedSection = () => {
  const navigate = useNavigate();
  const [userData, setUserData] = useState<UserData | null>(null);
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isAlumni, setIsAlumni] = useState(false);
  const [showPostForm, setShowPostForm] = useState(false);
  const [postForm, setPostForm] = useState({
    content: '',
    postType: 'text' as 'text' | 'photo' | 'video' | 'event',
    imageUrl: '',
    videoUrl: '',
    photoDescription: '',
    eventDetails: {
      title: '',
      date: '',
      location: '',
      description: '',
    },
    taggedUsers: [] as Array<{ userId: string; userName: string }>,
  });
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [tagSearchTerm, setTagSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const postsUnsubscribeRef = useRef<(() => void) | null>(null);
  const [showComments, setShowComments] = useState<Record<string, boolean>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [newComment, setNewComment] = useState<Record<string, string>>({});
  const [showLikeUsers, setShowLikeUsers] = useState<string | null>(null);
  const [likeUsers, setLikeUsers] = useState<Record<string, Array<{ uid: string; name: string; image?: string }>>>({});
  const [showShareMenu, setShowShareMenu] = useState<string | null>(null);
  const [showSendMenu, setShowSendMenu] = useState<string | null>(null);
  const [showPostMenu, setShowPostMenu] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<Array<{ uid: string; name: string; prnOrStudentId?: string; image?: string }>>([]);
  const commentsUnsubscribeRef = useRef<Record<string, () => void>>({});

  const fetchPostsFallback = useCallback(async () => {
    try {
      const postsQuery = query(collection(db, 'posts'));
      const postsSnapshot = await getDocs(postsQuery);
      const postsData: Post[] = [];
      
      for (const postDoc of postsSnapshot.docs) {
        const postData = postDoc.data();
        const userDocRef = doc(db, 'users', postData.userId);
        const userDocSnap = await getDoc(userDocRef);
        
        let userName = 'Unknown User';
        let userProfileImage: string | undefined;
        let userPrn: string | undefined;
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          userName = userData.fullName || 'Unknown User';
          userProfileImage = userData.profileImage || undefined;
          userPrn = userData.prnOrStudentId || undefined;
        }
        
        postsData.push({
          id: postDoc.id,
          ...postData,
          userName,
          userProfileImage,
          userPrn,
        } as Post);
      }
      
      // Sort by createdAt descending
      postsData.sort((a, b) => {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return dateB - dateA;
      });
      
      setPosts(postsData);
    } catch (error) {
      console.error('Error fetching posts:', error);
    }
  }, []);

  const setupPostsListener = useCallback(() => {
    // Cleanup previous listener
    if (postsUnsubscribeRef.current) {
      postsUnsubscribeRef.current();
      postsUnsubscribeRef.current = null;
    }

    try {
      const postsQuery = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
      
      const unsubscribe = onSnapshot(
        postsQuery,
        async (snapshot) => {
          // Process all posts
          const postPromises = snapshot.docs.map(async (postDoc) => {
            const postData = postDoc.data();
            const userDocRef = doc(db, 'users', postData.userId);
            const userDocSnap = await getDoc(userDocRef);
            
            let userName = 'Unknown User';
            let userProfileImage: string | undefined;
            let userPrn: string | undefined;
            
            if (userDocSnap.exists()) {
              const userData = userDocSnap.data();
              userName = userData.fullName || 'Unknown User';
              userProfileImage = userData.profileImage || undefined;
              userPrn = userData.prnOrStudentId || undefined;
            }
            
            return {
              id: postDoc.id,
              ...postData,
              userName,
              userProfileImage,
              userPrn,
            } as Post;
          });
          
          const resolvedPosts = await Promise.all(postPromises);
          
          // Sort by createdAt to ensure newest first (in case of any timing issues)
          resolvedPosts.sort((a, b) => {
            const dateA = new Date(a.createdAt).getTime();
            const dateB = new Date(b.createdAt).getTime();
            return dateB - dateA;
          });
          
          setPosts(resolvedPosts);
        },
        (error) => {
          console.error('Error in posts snapshot:', error);
          // Fallback: try fetching without orderBy if index doesn't exist
          fetchPostsFallback();
        }
      );
      
      postsUnsubscribeRef.current = unsubscribe;
    } catch (error) {
      console.error('Error setting up posts listener:', error);
      // Fallback to regular fetch
      fetchPostsFallback();
    }
  }, [fetchPostsFallback]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setCurrentUser(currentUser);
      if (currentUser) {
        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);
          
          let fetchedUserData: UserData = {
            fullName: currentUser.displayName || 'User',
            profileImage: currentUser.photoURL || undefined,
          };
          
          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            fetchedUserData = {
              fullName: data.fullName || currentUser.displayName || 'User',
              profileImage: data.profileImage || currentUser.photoURL || undefined,
              prnOrStudentId: data.prnOrStudentId || undefined,
            };
          }
          
          setUserData(fetchedUserData);
          
          // Check if user is alumni
          if (fetchedUserData.prnOrStudentId) {
            await checkAlumniStatus(fetchedUserData.prnOrStudentId);
          }
          
          // Fetch all students for tagging
          await fetchStudents();
          
          // Set up real-time posts listener
          setupPostsListener();
        } catch (error) {
          console.error('Error fetching user data:', error);
        }
      } else {
        // Cleanup listener when user logs out
        if (postsUnsubscribeRef.current) {
          postsUnsubscribeRef.current();
          postsUnsubscribeRef.current = null;
        }
      }
      setLoading(false);
    });

    return () => {
      unsubscribe();
      // Cleanup posts listener
      if (postsUnsubscribeRef.current) {
        postsUnsubscribeRef.current();
        postsUnsubscribeRef.current = null;
      }
      // Cleanup comments listeners
      Object.values(commentsUnsubscribeRef.current).forEach(unsubscribe => unsubscribe());
      commentsUnsubscribeRef.current = {};
    };
  }, [setupPostsListener]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (showPostForm) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [showPostForm]);

  const checkAlumniStatus = async (prn: string) => {
    try {
      const alumniRef = doc(db, 'alumni', prn);
      const alumniDoc = await getDoc(alumniRef);
      setIsAlumni(alumniDoc.exists());
    } catch (error) {
      console.error('Error checking alumni status:', error);
    }
  };

  const fetchStudents = async () => {
    try {
      const usersQuery = query(collection(db, 'users'), where('role', '==', 'student'));
      const usersSnapshot = await getDocs(usersQuery);
      const studentsData: StudentUser[] = [];
      const allUsersData: Array<{ uid: string; name: string; prnOrStudentId?: string; image?: string }> = [];
      
      usersSnapshot.forEach((doc) => {
        const data = doc.data();
        const userData = {
          uid: doc.id,
          fullName: data.fullName || 'Unknown',
          profileImage: data.profileImage || undefined,
          prnOrStudentId: data.prnOrStudentId || undefined,
        };
        studentsData.push(userData);
        allUsersData.push({
          uid: doc.id,
          name: data.fullName || 'Unknown',
          prnOrStudentId: data.prnOrStudentId,
          image: data.profileImage,
        });
      });
      
      setStudents(studentsData);
      setAllUsers(allUsersData);
    } catch (error) {
      console.error('Error fetching students:', error);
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

  const handleMediaUpload = async (file: File, type: 'image' | 'video') => {
    if (!currentUser) return;

    setUploadingMedia(true);
    setError(null);

    try {
      // Validate file
      if (type === 'image' && !file.type.startsWith('image/')) {
        setError('Please select an image file');
        return;
      }
      if (type === 'video' && !file.type.startsWith('video/')) {
        setError('Please select a video file');
        return;
      }

      // Validate file size (10MB for images, 50MB for videos)
      const maxSize = type === 'image' ? 10 * 1024 * 1024 : 50 * 1024 * 1024;
      if (file.size > maxSize) {
        setError(`File size should be less than ${type === 'image' ? '10MB' : '50MB'}`);
        return;
      }

      const fileExtension = file.name.split('.').pop();
      const fileName = `${type}_${currentUser.uid}_${Date.now()}.${fileExtension}`;
      const storageRef = ref(storage, `posts/${currentUser.uid}/${fileName}`);

      await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(storageRef);

      if (type === 'image') {
        setPostForm({ ...postForm, imageUrl: downloadURL });
      } else {
        setPostForm({ ...postForm, videoUrl: downloadURL });
      }

      setSuccess(`${type === 'image' ? 'Image' : 'Video'} uploaded successfully!`);
    } catch (err) {
      console.error('Error uploading media:', err);
      setError(`Failed to upload ${type}`);
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAddTag = (student: StudentUser) => {
    if (!postForm.taggedUsers.some(t => t.userId === student.uid)) {
      setPostForm({
        ...postForm,
        taggedUsers: [...postForm.taggedUsers, { userId: student.uid, userName: student.fullName }],
      });
    }
    setShowTagDropdown(false);
    setTagSearchTerm('');
  };

  const handleRemoveTag = (userId: string) => {
    setPostForm({
      ...postForm,
      taggedUsers: postForm.taggedUsers.filter(t => t.userId !== userId),
    });
  };

  const handleCreatePost = async () => {
    if (!currentUser || !postForm.content.trim()) {
      setError('Please enter post content');
      return;
    }

    if (postForm.postType === 'photo' && !postForm.imageUrl) {
      setError('Please upload a photo');
      return;
    }

    if (postForm.postType === 'video' && !postForm.videoUrl) {
      setError('Please upload a video');
      return;
    }

    if (postForm.postType === 'event') {
      if (!postForm.eventDetails.title || !postForm.eventDetails.date || !postForm.eventDetails.location) {
        setError('Please fill in all event details');
        return;
      }
    }

    try {
      const postRef = doc(collection(db, 'posts'));
      
      // Build post data object, only including defined fields (Firestore doesn't allow undefined)
      const postData: Record<string, unknown> = {
        id: postRef.id,
        userId: currentUser.uid,
        content: postForm.content.trim(),
        postType: postForm.postType,
        createdAt: new Date().toISOString(),
        likes: [],
        comments: [],
        shares: 0,
      };

      // Only add optional fields if they have values
      if (postForm.imageUrl) {
        postData.imageUrl = postForm.imageUrl;
      }
      if (postForm.videoUrl) {
        postData.videoUrl = postForm.videoUrl;
      }
      if (postForm.photoDescription.trim()) {
        postData.photoDescription = postForm.photoDescription.trim();
      }
      if (postForm.postType === 'event' && postForm.eventDetails) {
        postData.eventDetails = postForm.eventDetails;
      }
      if (postForm.taggedUsers.length > 0) {
        // Include PRN in tagged users
        const taggedWithPrn = postForm.taggedUsers.map(tag => {
          const user = students.find(s => s.uid === tag.userId);
          return {
            ...tag,
            prnOrStudentId: user?.prnOrStudentId,
          };
        });
        postData.taggedUsers = taggedWithPrn;
      }
      postData.commentsCount = 0;
      postData.sends = 0;

      await setDoc(postRef, postData);

      setSuccess('Post created successfully!');
      setShowPostForm(false);
      setPostForm({
        content: '',
        postType: 'text',
        imageUrl: '',
        videoUrl: '',
        photoDescription: '',
        eventDetails: {
          title: '',
          date: '',
          location: '',
          description: '',
        },
        taggedUsers: [],
      });
      // Posts will automatically update via real-time listener
    } catch (err) {
      console.error('Error creating post:', err);
      setError('Failed to create post');
    }
  };

  const createNotification = async (
    recipientId: string,
    type: 'like' | 'comment' | 'connection_request' | 'connection_accepted' | 'post_shared' | 'job_application',
    data: {
      actorId: string;
      actorName: string;
      actorImage?: string;
      postId?: string;
      postType?: string;
      commentId?: string;
      connectionRequestId?: string;
      jobId?: string;
    }
  ) => {
    try {
      // Don't create notification if user is notifying themselves
      if (recipientId === currentUser?.uid) return;

      const notificationsRef = collection(db, 'notifications');
      const notificationData: Record<string, unknown> = {
        recipientId,
        type,
        actorId: data.actorId,
        actorName: data.actorName,
        read: false,
        createdAt: serverTimestamp(),
      };

      // Only add optional fields if they exist
      if (data.actorImage) {
        notificationData.actorImage = data.actorImage;
      }
      if (data.postId) {
        notificationData.postId = data.postId;
      }
      if (data.postType) {
        notificationData.postType = data.postType;
      }
      if (data.commentId) {
        notificationData.commentId = data.commentId;
      }
      if (data.connectionRequestId) {
        notificationData.connectionRequestId = data.connectionRequestId;
      }
      if (data.jobId) {
        notificationData.jobId = data.jobId;
      }

      await addDoc(notificationsRef, notificationData);
      console.log('Notification created successfully:', { recipientId, type, postId: data.postId });
    } catch (error) {
      console.error('Error creating notification:', error);
    }
  };

  const handleLike = async (postId: string) => {
    if (!currentUser || !userData) return;

    const post = posts.find(p => p.id === postId);
    if (!post) return;

    const likes = post.likes || [];
    const isLiked = likes.includes(currentUser.uid);

    try {
      const postRef = doc(db, 'posts', postId);
      await updateDoc(postRef, {
        likes: isLiked
          ? likes.filter(uid => uid !== currentUser.uid)
          : [...likes, currentUser.uid],
      });

      // Create notification if user liked the post (not their own)
      if (!isLiked && post.userId !== currentUser.uid) {
        await createNotification(post.userId, 'like', {
          actorId: currentUser.uid,
          actorName: userData.fullName || 'Someone',
          actorImage: userData.profileImage || undefined,
          postId: post.id,
          postType: post.postType,
        });
      }

      // Posts will automatically update via real-time listener
    } catch (err) {
      console.error('Error updating like:', err);
    }
  };

  const fetchLikeUsers = async (postId: string) => {
    const post = posts.find(p => p.id === postId);
    if (!post || !post.likes || post.likes.length === 0) {
      setLikeUsers(prev => ({ ...prev, [postId]: [] }));
      return;
    }

    try {
      const userPromises = post.likes.map(async (uid) => {
        try {
          const userDocRef = doc(db, 'users', uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            return {
              uid,
              name: userData.fullName || 'Unknown User',
              image: userData.profileImage,
            };
          }
          return { uid, name: 'Unknown User' };
        } catch {
          return { uid, name: 'Unknown User' };
        }
      });

      const users = await Promise.all(userPromises);
      setLikeUsers(prev => ({ ...prev, [postId]: users }));
    } catch (error) {
      console.error('Error fetching like users:', error);
    }
  };

  const setupCommentsListener = useCallback((postId: string) => {
    // Cleanup previous listener
    if (commentsUnsubscribeRef.current[postId]) {
      commentsUnsubscribeRef.current[postId]();
      delete commentsUnsubscribeRef.current[postId];
    }

    try {
      const commentsRef = collection(db, 'posts', postId, 'comments');
      const commentsQuery = query(commentsRef, orderBy('createdAt', 'asc'));

      const unsubscribe = onSnapshot(
        commentsQuery,
        (snapshot) => {
          const commentsData: Comment[] = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            commentsData.push({
              id: doc.id,
              userId: data.userId || '',
              userName: data.userName || 'Unknown User',
              userProfileImage: data.userProfileImage,
              content: data.content || '',
              createdAt: data.createdAt,
            });
          });

          setComments(prev => ({ ...prev, [postId]: commentsData }));

          // Update comments count in post
          const postRef = doc(db, 'posts', postId);
          updateDoc(postRef, { commentsCount: commentsData.length }).catch(console.error);
        },
        (error) => {
          console.error('Error in comments snapshot:', error);
        }
      );

      commentsUnsubscribeRef.current[postId] = unsubscribe;
    } catch (error) {
      console.error('Error setting up comments listener:', error);
    }
  }, []);

  const handleAddComment = async (postId: string) => {
    if (!currentUser || !userData || !newComment[postId]?.trim()) return;

    try {
      const post = posts.find(p => p.id === postId);
      if (!post) return;

      const commentsRef = collection(db, 'posts', postId, 'comments');
      const commentDocRef = await addDoc(commentsRef, {
        userId: currentUser.uid,
        userName: userData.fullName || 'User',
        userProfileImage: userData.profileImage || null,
        content: newComment[postId].trim(),
        createdAt: serverTimestamp(),
      });

      // Create notification if user commented on someone else's post
      if (post.userId !== currentUser.uid) {
        await createNotification(post.userId, 'comment', {
          actorId: currentUser.uid,
          actorName: userData.fullName || 'Someone',
          actorImage: userData.profileImage || undefined,
          postId: post.id,
          postType: post.postType,
          commentId: commentDocRef.id,
        });
      }

      setNewComment(prev => ({ ...prev, [postId]: '' }));
    } catch (error) {
      console.error('Error adding comment:', error);
      setError('Failed to add comment');
    }
  };

  const handleSharePost = async (postId: string) => {
    const postUrl = `${window.location.origin}/post/${postId}`;
    
    try {
      await navigator.clipboard.writeText(postUrl);
      setSuccess('Post link copied to clipboard!');
      setShowShareMenu(null);

      // Increment shares count
      const postRef = doc(db, 'posts', postId);
      const postDoc = await getDoc(postRef);
      if (postDoc.exists()) {
        const currentShares = postDoc.data().shares || 0;
        await updateDoc(postRef, { shares: currentShares + 1 });
      }
    } catch (error) {
      console.error('Error copying to clipboard:', error);
      setError('Failed to copy link');
    }
  };

  const handleSendPost = async (postId: string, recipientId: string) => {
    if (!currentUser || !userData) return;

    try {
      // Get recipient's PRN
      const recipientDoc = await getDoc(doc(db, 'users', recipientId));
      if (!recipientDoc.exists()) {
        setError('Recipient not found');
        return;
      }

      const recipientData = recipientDoc.data();
      const recipientPrn = recipientData.prnOrStudentId;

      if (!recipientPrn) {
        setError('Recipient PRN not found');
        return;
      }

      // Create or get conversation
      const sortedUserIds = [currentUser.uid, recipientId].sort();
      const conversationId = `${sortedUserIds[0]}_${sortedUserIds[1]}`;
      const conversationRef = doc(db, 'conversations', conversationId);
      const conversationDoc = await getDoc(conversationRef);

      if (!conversationDoc.exists()) {
        await setDoc(conversationRef, {
          participant1Id: sortedUserIds[0],
          participant2Id: sortedUserIds[1],
          lastMessage: `Shared a post`,
          lastMessageAt: serverTimestamp(),
          unreadCount1: sortedUserIds[0] === currentUser.uid ? 0 : 1,
          unreadCount2: sortedUserIds[1] === currentUser.uid ? 0 : 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Send message with post link
      const messagesRef = collection(db, 'conversations', conversationId, 'messages');
      const postUrl = `${window.location.origin}/post/${postId}`;
      const post = posts.find(p => p.id === postId);
      
      await addDoc(messagesRef, {
        senderId: currentUser.uid,
        senderPrn: userData.prnOrStudentId || '',
        senderName: userData.fullName || 'User',
        senderImage: userData.profileImage || null,
        content: `Check out this post: ${postUrl}\n\n${post?.content?.substring(0, 100)}${post?.content && post.content.length > 100 ? '...' : ''}`,
        createdAt: serverTimestamp(),
        read: false,
        postId: postId,
        postUrl: postUrl,
      });

      // Update conversation
      await updateDoc(conversationRef, {
        lastMessage: `Shared a post`,
        lastMessageAt: serverTimestamp(),
        unreadCount1: sortedUserIds[0] === currentUser.uid ? (conversationDoc.data()?.unreadCount1 || 0) : (conversationDoc.data()?.unreadCount1 || 0) + 1,
        unreadCount2: sortedUserIds[1] === currentUser.uid ? (conversationDoc.data()?.unreadCount2 || 0) : (conversationDoc.data()?.unreadCount2 || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      // Increment sends count
      const postRef = doc(db, 'posts', postId);
      const postDoc = await getDoc(postRef);
      if (postDoc.exists()) {
        const currentSends = postDoc.data().sends || 0;
        await updateDoc(postRef, { sends: currentSends + 1 });
      }

      setSuccess('Post sent successfully!');
      setShowSendMenu(null);
      navigate('/messaging', { state: { initialConversationId: conversationId } });
    } catch (error) {
      console.error('Error sending post:', error);
      setError('Failed to send post');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!currentUser) {
      setError('You must be logged in to delete posts');
      return;
    }

    const post = posts.find(p => p.id === postId);
    if (!post) {
      setError('Post not found');
      return;
    }

    // Double-check: Verify ownership before deletion
    if (post.userId !== currentUser.uid) {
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
      if (postData.userId !== currentUser.uid) {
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
      
      // Update local state immediately for better UX
      setPosts(prevPosts => prevPosts.filter(p => p.id !== postId));
      
      setSuccess('Post deleted successfully!');
      setShowPostMenu(null);
    } catch (error) {
      console.error('Error deleting post:', error);
      setError('Failed to delete post');
    }
  };

  const handleToggleComments = (postId: string) => {
    setShowComments(prev => {
      const isOpen = !prev[postId];
      if (isOpen && !comments[postId]) {
        setupCommentsListener(postId);
      }
      return { ...prev, [postId]: isOpen };
    });
  };

  const handleShowLikeUsers = (postId: string) => {
    if (showLikeUsers === postId) {
      setShowLikeUsers(null);
    } else {
      setShowLikeUsers(postId);
      if (!likeUsers[postId]) {
        fetchLikeUsers(postId);
      }
    }
  };

  const handleTagClick = (taggedUser: { userId: string; userName: string; prnOrStudentId?: string }) => {
    if (taggedUser.prnOrStudentId) {
      navigate(`/user/${taggedUser.prnOrStudentId}`);
    } else {
      // Try to find PRN from allUsers
      const user = allUsers.find(u => u.uid === taggedUser.userId);
      if (user?.prnOrStudentId) {
        navigate(`/user/${user.prnOrStudentId}`);
      }
    }
  };

  const handleProfileClick = (post: Post) => {
    // If it's the current user's post, navigate to their own profile page
    if (post.userId === currentUser?.uid) {
      navigate('/profile');
    } else if (post.userPrn) {
      // If it's another user's post, navigate to their user profile page
      navigate(`/user/${post.userPrn}`);
    } else {
      // Fallback: if no PRN is available, still try to navigate to profile
      // This shouldn't happen in normal cases, but provides a fallback
      console.warn('No PRN available for post user, cannot navigate to profile');
    }
  };

  const filteredStudents = students.filter(student =>
    student.fullName.toLowerCase().includes(tagSearchTerm.toLowerCase()) &&
    student.uid !== currentUser?.uid
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="animate-pulse">
            <div className="h-12 bg-gray-200 rounded mb-4"></div>
            <div className="h-8 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Messages */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-red-800">{error}</p>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-r-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-green-800">{success}</p>
            <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Create Post Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 hover:shadow-md transition-shadow">
        <div className="flex items-center gap-3 mb-4">
          <div 
            onClick={() => navigate('/profile')}
            className="w-14 h-14 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 cursor-pointer overflow-hidden hover:ring-2 hover:ring-orange-500 hover:ring-offset-2 transition-all shadow-sm"
          >
            {userData?.profileImage ? (
              <img 
                src={userData.profileImage} 
                alt={userData.fullName || 'User'}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-white font-semibold text-base">
                {userData?.fullName ? getInitials(userData.fullName) : 'U'}
              </span>
            )}
          </div>
          <button 
            onClick={() => setShowPostForm(true)}
            className="flex-1 text-left px-5 py-3.5 rounded-full border-2 border-gray-200 hover:border-orange-300 bg-gray-50 hover:bg-white transition-all duration-200 group"
          >
            <span className="text-sm font-medium text-gray-600 group-hover:text-gray-900">
              What do you want to talk about?
            </span>
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
          <button 
            onClick={() => {
              setPostForm({ ...postForm, postType: 'photo' });
              setShowPostForm(true);
            }}
            className="flex items-center gap-2.5 px-5 py-2.5 rounded-lg hover:bg-orange-50 transition-all duration-200 group flex-1 justify-center"
          >
            <div className="p-1.5 rounded-lg bg-orange-100 group-hover:bg-orange-200 transition-colors">
              <ImageIcon className="w-5 h-5 text-orange-600 group-hover:scale-110 transition-transform" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-orange-700">Photo</span>
          </button>
          <button 
            onClick={() => {
              setPostForm({ ...postForm, postType: 'video' });
              setShowPostForm(true);
            }}
            className="flex items-center gap-2.5 px-5 py-2.5 rounded-lg hover:bg-orange-50 transition-all duration-200 group flex-1 justify-center"
          >
            <div className="p-1.5 rounded-lg bg-orange-100 group-hover:bg-orange-200 transition-colors">
            <Video className="w-5 h-5 text-orange-600 group-hover:scale-110 transition-transform" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-orange-700">Video</span>
          </button>
          {isAlumni && (
            <button 
              onClick={() => {
                setPostForm({ ...postForm, postType: 'event' });
                setShowPostForm(true);
              }}
              className="flex items-center gap-2.5 px-5 py-2.5 rounded-lg hover:bg-orange-50 transition-all duration-200 group flex-1 justify-center"
            >
              <div className="p-1.5 rounded-lg bg-orange-100 group-hover:bg-orange-200 transition-colors">
            <Calendar className="w-5 h-5 text-orange-600 group-hover:scale-110 transition-transform" />
              </div>
              <span className="text-sm font-medium text-gray-700 group-hover:text-orange-700">Event</span>
          </button>
          )}
          <button 
            onClick={() => {
              setPostForm({ ...postForm, postType: 'text' });
              setShowPostForm(true);
            }}
            className="flex items-center gap-2.5 px-5 py-2.5 rounded-lg hover:bg-orange-50 transition-all duration-200 group flex-1 justify-center"
          >
            <div className="p-1.5 rounded-lg bg-orange-100 group-hover:bg-orange-200 transition-colors">
            <FileText className="w-5 h-5 text-orange-600 group-hover:scale-110 transition-transform" />
            </div>
            <span className="text-sm font-medium text-gray-700 group-hover:text-orange-700">Article</span>
          </button>
        </div>
      </div>

      {/* Separator */}
      {posts.length > 0 && (
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200"></div>
        </div>
        <div className="relative flex justify-center">
          <span className="px-3 bg-gray-50 text-xs text-gray-500">Recent Posts</span>
        </div>
      </div>
      )}

      {/* Posts Feed */}
      {posts.length > 0 ? (
        posts.map((post) => {
          const isLiked = currentUser && post.likes?.includes(currentUser.uid);
          
          return (
            <div key={post.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-lg transition-all duration-300">
          {/* Post Header */}
              <div className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start gap-3 flex-1">
                    <div 
                      onClick={() => handleProfileClick(post)}
                      className="w-14 h-14 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 cursor-pointer overflow-hidden hover:ring-2 hover:ring-orange-500 hover:ring-offset-2 transition-all shadow-md"
                    >
                      {post.userProfileImage ? (
                        <img 
                          src={post.userProfileImage} 
                          alt={post.userName || 'User'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-white font-semibold text-base">
                          {post.userName ? getInitials(post.userName) : 'U'}
                        </span>
                      )}
                </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 
                          onClick={() => handleProfileClick(post)}
                          className="text-base font-semibold text-gray-900 hover:text-orange-600 cursor-pointer transition-colors"
                        >
                          {post.userName || 'Unknown User'}
                  </h3>
                        {post.postType === 'event' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-semibold border border-orange-200">
                            <Calendar className="w-3 h-3" />
                            Event
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-xs text-gray-500">{formatTimeAgo(post.createdAt)}</p>
                        <span className="text-gray-300">•</span>
                        <span className="text-xs text-gray-500">🌐 Public</span>
                      </div>
                </div>
              </div>
                  <div className="relative">
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowPostMenu(showPostMenu === post.id ? null : post.id);
                      }}
                      className="p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600"
                    >
                      <MoreVertical className="w-5 h-5" />
                    </button>
                    {showPostMenu === post.id && (
                      <div 
                        className="absolute right-0 top-10 bg-white border border-gray-200 rounded-lg shadow-lg z-50 min-w-[150px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {post.userId === currentUser?.uid && (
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

                {/* Tagged Users */}
                {post.taggedUsers && post.taggedUsers.length > 0 && (
                  <div className="flex items-center gap-2 mb-3 flex-wrap">
                    <Tag className="w-4 h-4 text-orange-500" />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {post.taggedUsers.map((tagged) => (
                        <span 
                          key={tagged.userId}
                          onClick={() => handleTagClick(tagged)}
                          className="inline-flex items-center px-2.5 py-1 bg-orange-50 text-orange-700 rounded-full text-xs font-medium hover:bg-orange-100 transition-colors cursor-pointer"
                        >
                          @{tagged.userName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

            {/* Post Content */}
                <div className="mb-4">
                  <p className="text-[15px] text-gray-800 leading-relaxed whitespace-pre-line">{post.content}</p>
                </div>

                {/* Post Image */}
                {post.imageUrl && (
                  <div className="mb-4 rounded-xl overflow-hidden border border-gray-100 shadow-sm">
                    <img 
                      src={post.imageUrl} 
                      alt="Post" 
                      className="w-full h-auto max-h-[500px] object-cover"
                    />
                    {post.photoDescription && (
                      <div className="p-4 bg-gray-50 border-t border-gray-100">
                        <p className="text-sm text-gray-700 leading-relaxed italic">{post.photoDescription}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Post Video */}
                {post.videoUrl && (
                  <div className="mb-4 rounded-xl overflow-hidden border border-gray-100 shadow-sm">
                    <video 
                      src={post.videoUrl} 
                      controls
                      className="w-full h-auto max-h-[500px]"
                    />
                  </div>
                )}

                {/* Event Details */}
                {post.postType === 'event' && post.eventDetails && (
                  <div className="mb-4 p-5 bg-orange-50 border-2 border-orange-200 rounded-xl shadow-sm">
                    <div className="flex items-start gap-3 mb-3">
                      <div className="p-2 bg-orange-200 rounded-lg">
                        <Calendar className="w-5 h-5 text-orange-700" />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-bold text-lg text-gray-900 mb-2">{post.eventDetails.title}</h4>
                        <div className="space-y-2 text-sm text-gray-700">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-orange-600" />
                            <span className="font-medium">{new Date(post.eventDetails.date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-lg">📍</span>
                            <span className="font-medium">{post.eventDetails.location}</span>
                          </div>
                        </div>
            </div>
                    </div>
                    {post.eventDetails.description && (
                      <div className="pt-3 border-t border-orange-200">
                        <p className="text-sm text-gray-700 leading-relaxed">{post.eventDetails.description}</p>
                      </div>
                    )}
                  </div>
                )}
          </div>

          {/* Post Stats */}
              {(post.likes && post.likes.length > 0) || (post.commentsCount && post.commentsCount > 0) || (post.shares && post.shares > 0) || (post.sends && post.sends > 0) ? (
                <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/50">
            <div className="flex items-center justify-between text-xs text-gray-600">
                    <div className="flex items-center gap-2">
                      {post.likes && post.likes.length > 0 && (
                        <button
                          onClick={() => handleShowLikeUsers(post.id)}
                          className="flex items-center gap-1.5 hover:text-orange-600 transition-colors"
                        >
                          <div className="flex -space-x-1">
                            <div className="w-6 h-6 rounded-full bg-orange-600 flex items-center justify-center border-2 border-white shadow-sm">
                              <ThumbsUp className="w-3.5 h-3.5 text-white fill-white" />
                            </div>
                          </div>
                          <span className="font-medium">
                            {post.likes.length} {post.likes.length === 1 ? 'like' : 'likes'}
                          </span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-4">
                      {post.commentsCount && post.commentsCount > 0 && (
                        <button
                          onClick={() => handleToggleComments(post.id)}
                          className="font-medium hover:text-orange-600 cursor-pointer transition-colors"
                        >
                          {post.commentsCount} {post.commentsCount === 1 ? 'comment' : 'comments'}
                        </button>
                      )}
                      {post.shares && post.shares > 0 && (
                        <span className="font-medium">
                          {post.shares} {post.shares === 1 ? 'share' : 'shares'}
                        </span>
                      )}
                      {post.sends && post.sends > 0 && (
                        <span className="font-medium">
                          {post.sends} {post.sends === 1 ? 'send' : 'sends'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Post Actions */}
              <div className="px-2 py-2 border-t border-gray-100">
                <div className="flex items-center justify-around">
                  <button 
                    onClick={() => handleLike(post.id)}
                    className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg transition-all duration-200 group flex-1 justify-center ${isLiked ? 'text-orange-600 bg-orange-50' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    <ThumbsUp className={`w-5 h-5 ${isLiked ? 'fill-orange-600 text-orange-600' : 'text-gray-600'} group-hover:scale-110 transition-transform`} />
                    <span className={`text-sm font-semibold ${isLiked ? 'text-orange-600' : 'text-gray-700'} group-hover:text-orange-600 transition-colors`}>
                      Like
                    </span>
                  </button>
                  <button 
                    onClick={() => handleToggleComments(post.id)}
                    className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg hover:bg-gray-50 transition-all duration-200 group flex-1 justify-center text-gray-600"
                  >
                    <MessageCircle className="w-5 h-5 text-gray-600 group-hover:text-orange-600 group-hover:scale-110 transition-all" />
                    <span className="text-sm font-semibold text-gray-700 group-hover:text-orange-600 transition-colors">Comment</span>
                  </button>
                  <div className="relative flex-1">
                    <button 
                      onClick={() => setShowShareMenu(showShareMenu === post.id ? null : post.id)}
                      className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg hover:bg-gray-50 transition-all duration-200 group w-full justify-center text-gray-600"
                    >
                      <Share2 className="w-5 h-5 text-gray-600 group-hover:text-orange-600 group-hover:scale-110 transition-all" />
                      <span className="text-sm font-semibold text-gray-700 group-hover:text-orange-600 transition-colors">Share</span>
                    </button>
                    {showShareMenu === post.id && (
                      <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 bg-white border border-gray-200 rounded-lg shadow-lg z-10 min-w-[200px]">
                        <button
                          onClick={() => handleSharePost(post.id)}
                          className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <Copy className="w-4 h-4" />
                          Copy Link
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="relative flex-1">
                    <button 
                      onClick={() => setShowSendMenu(showSendMenu === post.id ? null : post.id)}
                      className="flex items-center gap-2.5 px-4 py-2.5 rounded-lg hover:bg-gray-50 transition-all duration-200 group w-full justify-center text-gray-600"
                    >
                      <Send className="w-5 h-5 text-gray-600 group-hover:text-orange-600 group-hover:scale-110 transition-all" />
                      <span className="text-sm font-semibold text-gray-700 group-hover:text-orange-600 transition-colors">Send</span>
                    </button>
                    {showSendMenu === post.id && (
                      <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 bg-white border border-gray-200 rounded-lg shadow-lg z-10 min-w-[250px] max-h-[300px] overflow-y-auto">
                        <div className="p-2">
                          <input
                            type="text"
                            placeholder="Search users to send to..."
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm mb-2"
                          />
                          {allUsers.filter(u => u.uid !== currentUser?.uid).slice(0, 10).map((user) => (
                            <button
                              key={user.uid}
                              onClick={() => handleSendPost(post.id, user.uid)}
                              className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                            >
                              <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center overflow-hidden">
                                {user.image ? (
                                  <img src={user.image} alt={user.name} className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-xs text-orange-600 font-semibold">
                                    {getInitials(user.name)}
                                  </span>
                                )}
                              </div>
                              <span>{user.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments Section */}
              {showComments[post.id] && (
                <div className="border-t border-gray-100 px-5 py-4 bg-gray-50">
                  <div className="space-y-4">
                    {/* Existing Comments */}
                    {comments[post.id] && comments[post.id].length > 0 ? (
                      <div className="space-y-3 max-h-[400px] overflow-y-auto">
                        {comments[post.id].map((comment) => (
                          <div key={comment.id} className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                              {comment.userProfileImage ? (
                                <img src={comment.userProfileImage} alt={comment.userName} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-xs text-orange-600 font-semibold">
                                  {getInitials(comment.userName)}
                                </span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="bg-white rounded-lg px-3 py-2 border border-gray-200">
                                <p className="text-sm font-semibold text-gray-900">{comment.userName}</p>
                                <p className="text-sm text-gray-700 mt-1">{comment.content}</p>
                              </div>
                              <p className="text-xs text-gray-500 mt-1">
                                {comment.createdAt && typeof comment.createdAt === 'object' && 'toDate' in comment.createdAt && typeof comment.createdAt.toDate === 'function'
                                  ? formatTimeAgo(comment.createdAt.toDate().toISOString())
                                  : comment.createdAt && typeof comment.createdAt === 'string'
                                  ? formatTimeAgo(comment.createdAt)
                                  : comment.createdAt && comment.createdAt instanceof Date
                                  ? formatTimeAgo(comment.createdAt.toISOString())
                                  : 'Just now'}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500 text-center py-4">No comments yet. Be the first to comment!</p>
                    )}

                    {/* Add Comment */}
                    <div className="flex items-start gap-3 pt-2 border-t border-gray-200">
                      <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {userData?.profileImage ? (
                          <img src={userData.profileImage} alt={userData.fullName || 'User'} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs text-orange-600 font-semibold">
                            {userData?.fullName ? getInitials(userData.fullName) : 'U'}
                          </span>
                        )}
                      </div>
                      <div className="flex-1">
                        <textarea
                          value={newComment[post.id] || ''}
                          onChange={(e) => setNewComment(prev => ({ ...prev, [post.id]: e.target.value }))}
                          placeholder="Write a comment..."
                          rows={2}
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 resize-none"
                        />
                        <button
                          onClick={() => handleAddComment(post.id)}
                          disabled={!newComment[post.id]?.trim()}
                          className="mt-2 px-4 py-1.5 bg-orange-600 text-white text-sm font-semibold rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Post Comment
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
        </div>
          );
        })
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
          <p className="text-gray-500">No posts yet. Be the first to share something!</p>
        </div>
      )}

      {/* Post Creation Modal */}
      {showPostForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          {/* Backdrop with blur */}
          <div 
            className="absolute bg-black/60 backdrop-blur-md" 
            style={{ 
              top: 0, 
              left: 0, 
              right: 0, 
              bottom: 0,
              width: '100%',
              height: '100%',
              position: 'fixed'
            }}
            onClick={() => {
              setShowPostForm(false);
              setPostForm({
                content: '',
                postType: 'text',
                imageUrl: '',
                videoUrl: '',
                photoDescription: '',
                eventDetails: { title: '', date: '', location: '', description: '' },
                taggedUsers: [],
              });
            }}
          ></div>
          {/* Modal Content */}
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col z-10 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-gray-200 bg-orange-50">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">Create a Post</h3>
                  <p className="text-sm text-gray-500 mt-0.5">Share your thoughts with the community</p>
                </div>
                <button
                  onClick={() => {
                    setShowPostForm(false);
                    setPostForm({
                      content: '',
                      postType: 'text',
                      imageUrl: '',
                      videoUrl: '',
                      photoDescription: '',
                      eventDetails: { title: '', date: '', location: '', description: '' },
                      taggedUsers: [],
                    });
                  }}
                  className="p-2 rounded-full hover:bg-white/80 transition-colors text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            <div className="overflow-y-auto flex-1">
            <div className="p-6 space-y-6">
              {/* User Info */}
              <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                <div className="w-12 h-12 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-md">
                  {userData?.profileImage ? (
                    <img 
                      src={userData.profileImage} 
                      alt={userData.fullName || 'User'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-white font-semibold text-sm">
                      {userData?.fullName ? getInitials(userData.fullName) : 'U'}
                    </span>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-gray-900">{userData?.fullName || 'User'}</p>
                  <p className="text-xs text-gray-500">Posting as yourself</p>
                </div>
              </div>

              {/* Post Type Selection */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-3">Select Post Type</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <button
                    onClick={() => setPostForm({ ...postForm, postType: 'text' })}
                    className={`px-4 py-4 rounded-xl border-2 transition-all duration-200 ${postForm.postType === 'text' ? 'border-orange-500 bg-orange-50 shadow-md scale-105' : 'border-gray-200 hover:border-orange-300 hover:bg-gray-50'}`}
                  >
                    <div className={`p-2 rounded-lg mb-2 ${postForm.postType === 'text' ? 'bg-orange-100' : 'bg-gray-100'} inline-flex`}>
                      <FileText className={`w-5 h-5 ${postForm.postType === 'text' ? 'text-orange-600' : 'text-gray-600'}`} />
                    </div>
                    <span className={`text-sm font-medium block ${postForm.postType === 'text' ? 'text-orange-700' : 'text-gray-700'}`}>Text</span>
                  </button>
                  <button
                    onClick={() => setPostForm({ ...postForm, postType: 'photo' })}
                    className={`px-4 py-4 rounded-xl border-2 transition-all duration-200 ${postForm.postType === 'photo' ? 'border-orange-500 bg-orange-50 shadow-md scale-105' : 'border-gray-200 hover:border-orange-300 hover:bg-gray-50'}`}
                  >
                    <div className={`p-2 rounded-lg mb-2 ${postForm.postType === 'photo' ? 'bg-orange-100' : 'bg-gray-100'} inline-flex`}>
                      <ImageIcon className={`w-5 h-5 ${postForm.postType === 'photo' ? 'text-orange-600' : 'text-gray-600'}`} />
                    </div>
                    <span className={`text-sm font-medium block ${postForm.postType === 'photo' ? 'text-orange-700' : 'text-gray-700'}`}>Photo</span>
                  </button>
                  <button
                    onClick={() => setPostForm({ ...postForm, postType: 'video' })}
                    className={`px-4 py-4 rounded-xl border-2 transition-all duration-200 ${postForm.postType === 'video' ? 'border-orange-500 bg-orange-50 shadow-md scale-105' : 'border-gray-200 hover:border-orange-300 hover:bg-gray-50'}`}
                  >
                    <div className={`p-2 rounded-lg mb-2 ${postForm.postType === 'video' ? 'bg-orange-100' : 'bg-gray-100'} inline-flex`}>
                      <Video className={`w-5 h-5 ${postForm.postType === 'video' ? 'text-orange-600' : 'text-gray-600'}`} />
                    </div>
                    <span className={`text-sm font-medium block ${postForm.postType === 'video' ? 'text-orange-700' : 'text-gray-700'}`}>Video</span>
                  </button>
                  {isAlumni && (
                    <button
                      onClick={() => setPostForm({ ...postForm, postType: 'event' })}
                      className={`px-4 py-4 rounded-xl border-2 transition-all duration-200 ${postForm.postType === 'event' ? 'border-orange-500 bg-orange-50 shadow-md scale-105' : 'border-gray-200 hover:border-orange-300 hover:bg-gray-50'}`}
                    >
                      <div className={`p-2 rounded-lg mb-2 ${postForm.postType === 'event' ? 'bg-orange-100' : 'bg-gray-100'} inline-flex`}>
                        <Calendar className={`w-5 h-5 ${postForm.postType === 'event' ? 'text-orange-600' : 'text-gray-600'}`} />
                      </div>
                      <span className={`text-sm font-medium block ${postForm.postType === 'event' ? 'text-orange-700' : 'text-gray-700'}`}>Event</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Content */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  What's on your mind? <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={postForm.content}
                  onChange={(e) => setPostForm({ ...postForm, content: e.target.value })}
                  rows={6}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all resize-none text-[15px]"
                  placeholder="Share your thoughts, ideas, or experiences with the community..."
                />
                <p className="text-xs text-gray-500 mt-1.5">{postForm.content.length} characters</p>
              </div>

              {/* Photo Upload */}
              {postForm.postType === 'photo' && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Upload Photo</label>
                    {postForm.imageUrl ? (
                      <div className="relative group">
                        <div className="rounded-xl overflow-hidden border-2 border-gray-200 shadow-sm">
                          <img 
                            src={postForm.imageUrl} 
                            alt="Post preview" 
                            className="w-full h-auto max-h-80 object-cover"
                          />
                        </div>
                        <button
                          onClick={() => setPostForm({ ...postForm, imageUrl: '' })}
                          className="absolute top-3 right-3 p-2 bg-red-600 text-white rounded-full hover:bg-red-700 transition-all shadow-lg hover:scale-110"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-orange-400 hover:bg-orange-50 transition-all duration-200 group">
                        {uploadingMedia ? (
                          <div className="flex flex-col items-center">
                            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-600"></div>
                            <span className="mt-3 text-sm font-medium text-gray-600">Uploading...</span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center">
                            <div className="p-3 bg-orange-100 rounded-full mb-3 group-hover:bg-orange-200 transition-colors">
                              <ImageIcon className="w-8 h-8 text-orange-600" />
                            </div>
                            <span className="text-sm font-medium text-gray-700 group-hover:text-orange-700">Click to upload photo</span>
                            <span className="text-xs text-gray-500 mt-1">PNG, JPG up to 10MB</span>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleMediaUpload(file, 'image');
                          }}
                          className="hidden"
                          disabled={uploadingMedia}
                        />
                      </label>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Photo Description (Optional)</label>
                    <textarea
                      value={postForm.photoDescription}
                      onChange={(e) => setPostForm({ ...postForm, photoDescription: e.target.value })}
                      rows={3}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all resize-none"
                      placeholder="Add a caption or description for your photo..."
                    />
                  </div>
                </>
              )}

              {/* Video Upload */}
              {postForm.postType === 'video' && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Upload Video</label>
                  {postForm.videoUrl ? (
                    <div className="relative group">
                      <div className="rounded-xl overflow-hidden border-2 border-gray-200 shadow-sm">
                        <video 
                          src={postForm.videoUrl} 
                          controls
                          className="w-full h-auto max-h-80"
                        />
                      </div>
                      <button
                        onClick={() => setPostForm({ ...postForm, videoUrl: '' })}
                        className="absolute top-3 right-3 p-2 bg-red-600 text-white rounded-full hover:bg-red-700 transition-all shadow-lg hover:scale-110"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-orange-400 hover:bg-orange-50 transition-all duration-200 group">
                      {uploadingMedia ? (
                        <div className="flex flex-col items-center">
                          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-600"></div>
                          <span className="mt-3 text-sm font-medium text-gray-600">Uploading...</span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <div className="p-3 bg-orange-100 rounded-full mb-3 group-hover:bg-orange-200 transition-colors">
                            <Video className="w-8 h-8 text-orange-600" />
                          </div>
                          <span className="text-sm font-medium text-gray-700 group-hover:text-orange-700">Click to upload video</span>
                          <span className="text-xs text-gray-500 mt-1">MP4, MOV up to 50MB</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="video/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleMediaUpload(file, 'video');
                        }}
                        className="hidden"
                        disabled={uploadingMedia}
                      />
                    </label>
                  )}
                </div>
              )}

              {/* Event Details */}
              {postForm.postType === 'event' && (
                <div className="space-y-4 p-5 bg-orange-50 border-2 border-orange-200 rounded-xl shadow-sm">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="p-2 bg-orange-200 rounded-lg">
                      <Calendar className="w-5 h-5 text-orange-700" />
                    </div>
                    <h4 className="font-semibold text-gray-900">Event Details</h4>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Event Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={postForm.eventDetails.title}
                      onChange={(e) => setPostForm({ 
                        ...postForm, 
                        eventDetails: { ...postForm.eventDetails, title: e.target.value } 
                      })}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                      placeholder="Enter event name..."
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Date <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={postForm.eventDetails.date}
                        onChange={(e) => setPostForm({ 
                          ...postForm, 
                          eventDetails: { ...postForm.eventDetails, date: e.target.value } 
                        })}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Location <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={postForm.eventDetails.location}
                        onChange={(e) => setPostForm({ 
                          ...postForm, 
                          eventDetails: { ...postForm.eventDetails, location: e.target.value } 
                        })}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                        placeholder="Event location..."
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
                    <textarea
                      value={postForm.eventDetails.description}
                      onChange={(e) => setPostForm({ 
                        ...postForm, 
                        eventDetails: { ...postForm.eventDetails, description: e.target.value } 
                      })}
                      rows={3}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all resize-none"
                      placeholder="Describe your event..."
                    />
                  </div>
                </div>
              )}

              {/* Tag Users */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Tag Users <span className="text-xs font-normal text-gray-500">(Students only)</span>
                </label>
                {postForm.taggedUsers.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-3">
                    {postForm.taggedUsers.map((tagged) => (
                      <span 
                        key={tagged.userId}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-100 text-orange-700 rounded-full text-sm font-medium border border-orange-200"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        @{tagged.userName}
                        <button
                          onClick={() => handleRemoveTag(tagged.userId)}
                          className="hover:text-orange-900 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="relative">
                  <div className="relative">
                    <Tag className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      value={tagSearchTerm}
                      onChange={(e) => {
                        setTagSearchTerm(e.target.value);
                        setShowTagDropdown(true);
                      }}
                      onFocus={() => setShowTagDropdown(true)}
                      placeholder="Search students to tag..."
                      className="w-full pl-10 pr-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
                    />
                  </div>
                  {showTagDropdown && tagSearchTerm && (
                    <div className="absolute z-10 w-full mt-2 bg-white border-2 border-gray-200 rounded-xl shadow-xl max-h-60 overflow-y-auto">
                      {filteredStudents.length > 0 ? (
                        filteredStudents.map((student) => (
                          <button
                            key={student.uid}
                            onClick={() => handleAddTag(student)}
                            className="w-full text-left px-4 py-3 hover:bg-orange-50 transition-colors flex items-center gap-3 border-b border-gray-100 last:border-b-0"
                          >
                            <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                              {student.profileImage ? (
                                <img src={student.profileImage} alt={student.fullName} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-xs text-orange-600 font-semibold">
                                  {getInitials(student.fullName)}
                                </span>
                              )}
                            </div>
                            <span className="text-sm font-medium text-gray-700">{student.fullName}</span>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-4 text-sm text-gray-500 text-center">No students found</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowPostForm(false);
                  setPostForm({
                    content: '',
                    postType: 'text',
                    imageUrl: '',
                    videoUrl: '',
                    photoDescription: '',
                    eventDetails: { title: '', date: '', location: '', description: '' },
                    taggedUsers: [],
                  });
                }}
                className="px-6 py-2.5 border-2 border-gray-300 rounded-xl text-gray-700 font-semibold hover:bg-white transition-all duration-200"
              >
                Cancel
              </button>
              <button
                onClick={handleCreatePost}
                className="px-6 py-2.5 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-all duration-200 shadow-md hover:shadow-lg transform hover:scale-105"
              >
                Post
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Like Users Modal */}
      {showLikeUsers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[500px] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">People who liked this</h3>
              <button
                onClick={() => setShowLikeUsers(null)}
                className="p-2 rounded-full hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-4">
              {likeUsers[showLikeUsers] && likeUsers[showLikeUsers].length > 0 ? (
                <div className="space-y-3">
                  {likeUsers[showLikeUsers].map((user) => (
                    <div key={user.uid} className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-lg cursor-pointer">
                      <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center overflow-hidden">
                        {user.image ? (
                          <img src={user.image} alt={user.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm text-orange-600 font-semibold">
                            {getInitials(user.name)}
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-medium text-gray-900">{user.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500 text-center py-8">No likes yet</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Click outside handlers */}
      {(showPostMenu || showShareMenu || showSendMenu) && (
        <div
          className="fixed inset-0 z-30"
          onClick={(e) => {
            // Only close if clicking directly on the backdrop, not on menu items
            if (e.target === e.currentTarget) {
              setShowPostMenu(null);
              setShowShareMenu(null);
              setShowSendMenu(null);
            }
          }}
        />
      )}
    </div>
  );
};

export default FeedSection;

