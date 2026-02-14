import { auth, db } from '@/config/firebase';
import { Timestamp, addDoc, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { Check, CheckCheck, MessageSquare, Search, Send, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import MessageNotification from '@/components/MessageNotification';
import OnlineAlumniNotifications from '@/components/OnlineAlumniNotifications';
import RedditLayout from '@/components/RedditLayout';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { onAuthStateChanged } from 'firebase/auth';

interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderPrn: string;
  senderName: string;
  senderImage?: string;
  content: string;
  createdAt: Timestamp | Date;
  read: boolean;
  readAt?: Timestamp | Date;
}

interface Conversation {
  id: string;
  participant1Id: string;
  participant1Prn: string;
  participant1Name: string;
  participant1Image?: string;
  participant2Id: string;
  participant2Prn: string;
  participant2Name: string;
  participant2Image?: string;
  lastMessage?: string;
  lastMessageAt?: Timestamp | Date;
  lastMessageSenderId?: string;
  unreadCount1: number;
  unreadCount2: number;
  updatedAt: Timestamp | Date;
}

interface UserData {
  uid: string;
  prnOrStudentId: string;
  fullName: string;
  profileImage?: string;
}

const MessagingPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [currentUserData, setCurrentUserData] = useState<UserData | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [isCommunityChat, setIsCommunityChat] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [userRole, setUserRole] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesUnsubscribeRef = useRef<(() => void) | null>(null);
  const conversationsUnsubscribeRef = useRef<(() => void) | null>(null);
  const allMessagesUnsubscribeRefs = useRef<Map<string, () => void>>(new Map());
  const [messageNotification, setMessageNotification] = useState<{
    senderName: string;
    senderImage?: string;
    message: string;
    conversationId: string;
  } | null>(null);
  const COMMUNITY_CHAT_ID = 'COMMUNITY_CHAT';

  // Track online status
  useOnlineStatus();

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
              profileImage: data.profileImage || undefined,
            });
            setUserRole(data.role || '');
          } else {
            // Check if student
            const prnOrStudentId = userDocSnap.data()?.prnOrStudentId;
            if (prnOrStudentId) {
              const studentDocRef = doc(db, 'currentStudents', prnOrStudentId);
              const studentDocSnap = await getDoc(studentDocRef);
              if (studentDocSnap.exists()) {
                setUserRole('student');
              }
            }
          }
        } catch (error) {
          console.error('Error fetching current user data:', error);
        }
      } else {
        navigate('/login');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [navigate]);

  useEffect(() => {
    // Cleanup previous conversation listeners
    if (conversationsUnsubscribeRef.current) {
      conversationsUnsubscribeRef.current();
      conversationsUnsubscribeRef.current = null;
    }

    if (currentUser && currentUserData) {
      fetchConversations();
    }

    // Cleanup on unmount
    return () => {
      if (conversationsUnsubscribeRef.current) {
        conversationsUnsubscribeRef.current();
        conversationsUnsubscribeRef.current = null;
      }
      // Cleanup all message listeners
      allMessagesUnsubscribeRefs.current.forEach((unsubscribe) => {
        unsubscribe();
      });
      allMessagesUnsubscribeRefs.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, currentUserData]);

  // Listen for new messages in all conversations for notifications
  useEffect(() => {
    if (!currentUser || !currentUserData) return;

    // Set up listeners for all conversations
    const setupMessageListeners = () => {
      conversations.forEach((conversation) => {
        // Skip if already listening or if it's community chat
        if (conversation.id === COMMUNITY_CHAT_ID) return;
        if (allMessagesUnsubscribeRefs.current.has(conversation.id)) return;

        // Skip if this is the currently selected conversation (we already have a listener)
        if (selectedConversation?.id === conversation.id) return;

        const messagesRef = collection(db, 'conversations', conversation.id, 'messages');
        const messagesQuery = query(
          messagesRef,
          orderBy('createdAt', 'desc'),
          limit(1)
        );

        const unsubscribe = onSnapshot(
          messagesQuery,
          (snapshot) => {
            if (snapshot.empty) return;

            snapshot.docChanges().forEach((change) => {
              // Only show notification for new messages
              if (change.type === 'added') {
                const messageData = change.doc.data();
                const message: Message = {
                  id: change.doc.id,
                  conversationId: conversation.id,
                  senderId: messageData.senderId || '',
                  senderPrn: messageData.senderPrn || '',
                  senderName: messageData.senderName || '',
                  senderImage: messageData.senderImage || undefined,
                  content: messageData.content || '',
                  createdAt: messageData.createdAt || Timestamp.now(),
                  read: messageData.read || false,
                  readAt: messageData.readAt || undefined,
                };

                // Only show notification if:
                // 1. Message is from someone else
                // 2. User is not currently viewing this conversation
                // 3. Message is recent (within last 10 seconds to avoid old messages triggering notifications)
                const isFromOtherUser = message.senderId !== currentUser.uid;
                const isNotViewingConversation = selectedConversation?.id !== conversation.id && !isCommunityChat;
                const messageTime = message.createdAt instanceof Date 
                  ? message.createdAt.getTime() 
                  : (message.createdAt as Timestamp)?.toMillis() || 0;
                const isRecent = Date.now() - messageTime < 10000; // 10 seconds

                if (isFromOtherUser && isNotViewingConversation && isRecent) {
                  setMessageNotification({
                    senderName: message.senderName,
                    senderImage: message.senderImage,
                    message: message.content,
                    conversationId: conversation.id,
                  });
                }
              }
            });
          },
          (error) => {
            console.error('Error in message notification listener:', error);
          }
        );

        allMessagesUnsubscribeRefs.current.set(conversation.id, unsubscribe);
      });
    };

    setupMessageListeners();

    // Cleanup when conversations change
    return () => {
      allMessagesUnsubscribeRefs.current.forEach((unsubscribe) => {
        unsubscribe();
      });
      allMessagesUnsubscribeRefs.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, selectedConversation?.id, isCommunityChat, currentUser]);

  useEffect(() => {
    // Handle navigation state to select conversation
    const handleConversationSelection = async () => {
      if (!location.state?.conversationId || !currentUser) return;

      // First, try to find in existing conversations
      const existingConversation = conversations.find(c => c.id === location.state.conversationId);
      if (existingConversation) {
        setSelectedConversation(existingConversation);
        return;
      }

      // If not found, fetch it directly
      try {
        const conversationRef = doc(db, 'conversations', location.state.conversationId);
        const conversationDoc = await getDoc(conversationRef);
        
        if (conversationDoc.exists()) {
          const conversationData = {
            id: conversationDoc.id,
            ...conversationDoc.data(),
          } as Conversation;
          
          // Verify current user is a participant
          if (conversationData.participant1Id === currentUser.uid || conversationData.participant2Id === currentUser.uid) {
            setSelectedConversation(conversationData);
            
            // Add to conversations list if not already there
            setConversations(prev => {
              const exists = prev.find(c => c.id === conversationData.id);
              if (!exists) {
                return [conversationData, ...prev].sort((a, b) => {
                  const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : (a.updatedAt as Timestamp)?.toMillis() || 0;
                  const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : (b.updatedAt as Timestamp)?.toMillis() || 0;
                  return bTime - aTime;
                });
              }
              return prev;
            });
          }
        } else {
          console.warn('Conversation not found:', location.state.conversationId);
        }
      } catch (error) {
        console.error('Error fetching conversation:', error);
      }
    };

    handleConversationSelection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state?.conversationId, currentUser, conversations]);

  useEffect(() => {
    // Cleanup previous listener
    if (messagesUnsubscribeRef.current) {
      messagesUnsubscribeRef.current();
      messagesUnsubscribeRef.current = null;
    }

    if (isCommunityChat && currentUser) {
      // Fetch community chat messages
      fetchCommunityMessages().then((unsubscribe) => {
        if (unsubscribe) {
          messagesUnsubscribeRef.current = unsubscribe;
        } else {
          console.error('Failed to set up community message listener');
        }
      }).catch((error) => {
        console.error('Error setting up community message listener:', error);
      });
    } else if (selectedConversation && currentUser) {
      // Verify conversation is accessible
      const isParticipant = selectedConversation.participant1Id === currentUser.uid || 
                           selectedConversation.participant2Id === currentUser.uid;
      
      if (!isParticipant) {
        console.error('User is not a participant in this conversation');
        setSelectedConversation(null);
        setMessages([]);
        return;
      }

      // Fetch messages and set up real-time listener
      fetchMessages(selectedConversation.id).then((unsubscribe) => {
        if (unsubscribe) {
          messagesUnsubscribeRef.current = unsubscribe;
        } else {
          console.error('Failed to set up message listener');
        }
      }).catch((error) => {
        console.error('Error setting up message listener:', error);
      });
      
      // Mark messages as read
      markMessagesAsRead(selectedConversation.id);
    } else {
      // Clear messages if no conversation selected
      setMessages([]);
      setLoadingMessages(false);
    }

    // Cleanup: unsubscribe from messages when conversation changes
    return () => {
      if (messagesUnsubscribeRef.current) {
        messagesUnsubscribeRef.current();
        messagesUnsubscribeRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversation?.id, isCommunityChat, currentUser]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // Initialize or get community chat
  const initializeCommunityChat = async () => {
    try {
      const communityChatRef = doc(db, 'conversations', COMMUNITY_CHAT_ID);
      const communityChatDoc = await getDoc(communityChatRef);
      
      if (!communityChatDoc.exists()) {
        // Create community chat conversation
        await setDoc(communityChatRef, {
          participant1Id: 'COMMUNITY',
          participant1Prn: 'COMMUNITY',
          participant1Name: 'Community Chat',
          participant2Id: 'COMMUNITY',
          participant2Prn: 'COMMUNITY',
          participant2Name: 'Community Chat',
          lastMessage: 'Welcome to the community chat!',
          lastMessageAt: serverTimestamp(),
          lastMessageSenderId: 'SYSTEM',
          unreadCount1: 0,
          unreadCount2: 0,
          updatedAt: serverTimestamp(),
          isCommunity: true,
        });
      }
    } catch (error) {
      console.error('Error initializing community chat:', error);
    }
  };

  const fetchCommunityMessages = async () => {
    if (!currentUser) return;

    setLoadingMessages(true);
    try {
      const messagesRef = collection(db, 'conversations', COMMUNITY_CHAT_ID, 'messages');
      const messagesQuery = query(
        messagesRef,
        orderBy('createdAt', 'asc'),
        limit(100)
      );

      const unsubscribe = onSnapshot(
        messagesQuery,
        (snapshot) => {
          const messagesData: Message[] = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            messagesData.push({
              id: doc.id,
              conversationId: COMMUNITY_CHAT_ID,
              senderId: data.senderId || '',
              senderPrn: data.senderPrn || '',
              senderName: data.senderName || '',
              senderImage: data.senderImage || undefined,
              content: data.content || '',
              createdAt: data.createdAt || Timestamp.now(),
              read: data.read || false,
              readAt: data.readAt || undefined,
            } as Message);
          });
          setMessages(messagesData);
          setLoadingMessages(false);
        },
        (error) => {
          console.error('Error in community messages snapshot:', error);
          setLoadingMessages(false);
        }
      );

      return unsubscribe;
    } catch (error) {
      console.error('Error fetching community messages:', error);
      setLoadingMessages(false);
      return null;
    }
  };

  const fetchConversations = async () => {
    if (!currentUser || !currentUserData) return;

    setLoadingConversations(true);
    try {
      // Initialize community chat
      await initializeCommunityChat();

      const conversationsRef = collection(db, 'conversations');
      
      // Try to fetch with orderBy first, fallback to without if index is missing
      let conversations1Query = query(
        conversationsRef,
        where('participant1Id', '==', currentUser.uid),
        orderBy('updatedAt', 'desc')
      );
      
      let conversations2Query = query(
        conversationsRef,
        where('participant2Id', '==', currentUser.uid),
        orderBy('updatedAt', 'desc')
      );

      let snapshot1, snapshot2;
      
      try {
        [snapshot1, snapshot2] = await Promise.all([
          getDocs(conversations1Query),
          getDocs(conversations2Query),
        ]);
      } catch (indexError) {
        // Fallback: fetch without orderBy if index doesn't exist
        console.warn('Index error, fetching without orderBy:', indexError);
        conversations1Query = query(
          conversationsRef,
          where('participant1Id', '==', currentUser.uid)
        );
        conversations2Query = query(
          conversationsRef,
          where('participant2Id', '==', currentUser.uid)
        );
        
        [snapshot1, snapshot2] = await Promise.all([
          getDocs(conversations1Query),
          getDocs(conversations2Query),
        ]);
      }

      const allConversations: Conversation[] = [];

      snapshot1.forEach((doc) => {
        const conv = { id: doc.id, ...doc.data() } as Conversation;
        allConversations.push(conv);
      });

      snapshot2.forEach((doc) => {
        const conv = { id: doc.id, ...doc.data() } as Conversation;
        // Avoid duplicates
        if (!allConversations.find(c => c.id === conv.id)) {
          allConversations.push(conv);
        }
      });

      // Sort by updatedAt
      allConversations.sort((a, b) => {
        const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : (a.updatedAt as Timestamp)?.toMillis() || 0;
        const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : (b.updatedAt as Timestamp)?.toMillis() || 0;
        return bTime - aTime;
      });

      setConversations(allConversations);
      setLoadingConversations(false);

      // Set up real-time listener for conversations
      const setupListeners = () => {
        const unsubscribe1 = onSnapshot(
          conversations1Query,
          (snapshot) => {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'modified' || change.type === 'added') {
                const updatedConv = { id: change.doc.id, ...change.doc.data() } as Conversation;
                setConversations(prev => {
                  const filtered = prev.filter(c => c.id !== updatedConv.id);
                  const updated = [updatedConv, ...filtered].sort((a, b) => {
                    const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : (a.updatedAt as Timestamp)?.toMillis() || 0;
                    const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : (b.updatedAt as Timestamp)?.toMillis() || 0;
                    return bTime - aTime;
                  });
                  
                  // Update selected conversation if it's the one that changed
                  setSelectedConversation(prevSelected => {
                    if (prevSelected && prevSelected.id === updatedConv.id) {
                      return updatedConv;
                    }
                    return prevSelected;
                  });
                  
                  return updated;
                });
              } else if (change.type === 'removed') {
                setConversations(prev => prev.filter(c => c.id !== change.doc.id));
                setSelectedConversation(prevSelected => 
                  prevSelected && prevSelected.id === change.doc.id ? null : prevSelected
                );
              }
            });
          },
          (error) => {
            console.error('Error in conversations1 snapshot:', error);
          }
        );

        const unsubscribe2 = onSnapshot(
          conversations2Query,
          (snapshot) => {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'modified' || change.type === 'added') {
                const updatedConv = { id: change.doc.id, ...change.doc.data() } as Conversation;
                setConversations(prev => {
                  // Avoid duplicates
                  const exists = prev.find(c => c.id === updatedConv.id);
                  if (exists) {
                    return prev.map(c => c.id === updatedConv.id ? updatedConv : c).sort((a, b) => {
                      const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : (a.updatedAt as Timestamp)?.toMillis() || 0;
                      const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : (b.updatedAt as Timestamp)?.toMillis() || 0;
                      return bTime - aTime;
                    });
                  }
                  const filtered = prev.filter(c => c.id !== updatedConv.id);
                  const updated = [updatedConv, ...filtered].sort((a, b) => {
                    const aTime = a.updatedAt instanceof Date ? a.updatedAt.getTime() : (a.updatedAt as Timestamp)?.toMillis() || 0;
                    const bTime = b.updatedAt instanceof Date ? b.updatedAt.getTime() : (b.updatedAt as Timestamp)?.toMillis() || 0;
                    return bTime - aTime;
                  });
                  
                  // Update selected conversation if it's the one that changed
                  setSelectedConversation(prevSelected => {
                    if (prevSelected && prevSelected.id === updatedConv.id) {
                      return updatedConv;
                    }
                    return prevSelected;
                  });
                  
                  return updated;
                });
              } else if (change.type === 'removed') {
                setConversations(prev => prev.filter(c => c.id !== change.doc.id));
                setSelectedConversation(prevSelected => 
                  prevSelected && prevSelected.id === change.doc.id ? null : prevSelected
                );
              }
            });
          },
          (error) => {
            console.error('Error in conversations2 snapshot:', error);
          }
        );

        return () => {
          unsubscribe1();
          unsubscribe2();
        };
      };

      // Store cleanup function
      conversationsUnsubscribeRef.current = setupListeners();
    } catch (error) {
      console.error('Error fetching conversations:', error);
      setLoadingConversations(false);
    }
  };

  const fetchMessages = async (conversationId: string) => {
    if (!currentUser) return;

    setLoadingMessages(true);
    try {
      const messagesRef = collection(db, 'conversations', conversationId, 'messages');
      const messagesQuery = query(
        messagesRef,
        orderBy('createdAt', 'asc'),
        limit(50)
      );

      const unsubscribe = onSnapshot(
        messagesQuery,
        (snapshot) => {
          const messagesData: Message[] = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            messagesData.push({
              id: doc.id,
              conversationId: conversationId,
              senderId: data.senderId || '',
              senderPrn: data.senderPrn || '',
              senderName: data.senderName || '',
              senderImage: data.senderImage || undefined,
              content: data.content || '',
              createdAt: data.createdAt || Timestamp.now(),
              read: data.read || false,
              readAt: data.readAt || undefined,
            } as Message);
          });
          setMessages(messagesData);
          setLoadingMessages(false);
        },
        (error) => {
          console.error('Error in messages snapshot:', error);
          setLoadingMessages(false);
        }
      );

      return unsubscribe;
    } catch (error) {
      console.error('Error fetching messages:', error);
      setLoadingMessages(false);
      return null;
    }
  };

  const markMessagesAsRead = async (conversationId: string) => {
    if (!currentUser || !selectedConversation) return;

    try {
      const conversationRef = doc(db, 'conversations', conversationId);
      const conversationDoc = await getDoc(conversationRef);
      
      if (conversationDoc.exists()) {
        const data = conversationDoc.data() as Conversation;
        const isParticipant1 = data.participant1Id === currentUser.uid;
        
        // Update unread count
        await updateDoc(conversationRef, {
          [`unreadCount${isParticipant1 ? '1' : '2'}`]: 0,
        });

        // Mark messages as read
        const messagesRef = collection(db, 'conversations', conversationId, 'messages');
        const unreadMessagesQuery = query(
          messagesRef,
          where('senderId', '!=', currentUser.uid),
          where('read', '==', false)
        );
        
        const unreadSnapshot = await getDocs(unreadMessagesQuery);
        const updatePromises = unreadSnapshot.docs.map((msgDoc) =>
          updateDoc(doc(db, 'conversations', conversationId, 'messages', msgDoc.id), {
            read: true,
            readAt: serverTimestamp(),
          })
        );
        
        await Promise.all(updatePromises);
      }
    } catch (error) {
      console.error('Error marking messages as read:', error);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !currentUser || !currentUserData) return;
    if (!selectedConversation && !isCommunityChat) return;

    const messageContent = newMessage.trim();
    setNewMessage(''); // Clear input immediately for better UX

    try {
      let conversationId: string;
      
      if (isCommunityChat) {
        conversationId = COMMUNITY_CHAT_ID;
      } else if (selectedConversation) {
        conversationId = selectedConversation.id;
      } else {
        return;
      }

      const messagesRef = collection(db, 'conversations', conversationId, 'messages');
      
      // Add message
      const messageDocRef = await addDoc(messagesRef, {
        senderId: currentUser.uid,
        senderPrn: currentUserData.prnOrStudentId,
        senderName: currentUserData.fullName,
        senderImage: currentUserData.profileImage || null,
        content: messageContent,
        createdAt: serverTimestamp(),
        read: false,
      });

      console.log('Message sent successfully:', messageDocRef.id);

      // Update conversation - get fresh data first
      const conversationRef = doc(db, 'conversations', conversationId);
      const conversationDoc = await getDoc(conversationRef);
      
      if (conversationDoc.exists()) {
        if (isCommunityChat) {
          // For community chat, just update last message
          await updateDoc(conversationRef, {
            lastMessage: messageContent,
            lastMessageAt: serverTimestamp(),
            lastMessageSenderId: currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          const conversationData = conversationDoc.data() as Conversation;
          const isParticipant1 = conversationData.participant1Id === currentUser.uid;
          const currentUnreadCount = conversationData[`unreadCount${isParticipant1 ? '2' : '1'}`] || 0;
          
          await updateDoc(conversationRef, {
            lastMessage: messageContent,
            lastMessageAt: serverTimestamp(),
            lastMessageSenderId: currentUser.uid,
            updatedAt: serverTimestamp(),
            [`unreadCount${isParticipant1 ? '2' : '1'}`]: currentUnreadCount + 1,
          });

          // Update local conversation state
          setSelectedConversation(prev => {
            if (!prev) return null;
            return {
              ...prev,
              lastMessage: messageContent,
              lastMessageAt: Timestamp.now(),
              lastMessageSenderId: currentUser.uid,
              [`unreadCount${isParticipant1 ? '2' : '1'}`]: currentUnreadCount + 1,
            };
          });
        }
      }
    } catch (error) {
      console.error('Error sending message:', error);
      // Restore message on error
      setNewMessage(messageContent);
      alert('Failed to send message. Please try again.');
    }
  };

  const getConversationPartner = (conversation: Conversation) => {
    if (!currentUser) return null;
    const isParticipant1 = conversation.participant1Id === currentUser.uid;
    return {
      id: isParticipant1 ? conversation.participant2Id : conversation.participant1Id,
      prn: isParticipant1 ? conversation.participant2Prn : conversation.participant1Prn,
      name: isParticipant1 ? conversation.participant2Name : conversation.participant1Name,
      image: isParticipant1 ? conversation.participant2Image : conversation.participant1Image,
    };
  };

  const getUnreadCount = (conversation: Conversation) => {
    if (!currentUser) return 0;
    const isParticipant1 = conversation.participant1Id === currentUser.uid;
    return isParticipant1 ? conversation.unreadCount1 : conversation.unreadCount2;
  };

  const formatTime = (timestamp: Timestamp | Date | undefined) => {
    if (!timestamp) return '';
    let date: Date;
    if (timestamp instanceof Date) {
      date = timestamp;
    } else if (timestamp && typeof timestamp === 'object' && 'toDate' in timestamp) {
      date = (timestamp as Timestamp).toDate();
    } else {
      return '';
    }
    
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handleSelectCommunityChat = () => {
    setIsCommunityChat(true);
    setSelectedConversation(null);
  };

  const handleSelectConversation = (conversation: Conversation) => {
    setIsCommunityChat(false);
    setSelectedConversation(conversation);
  };

  const filteredConversations = conversations.filter((conv) => {
    // Don't show community chat in regular conversations list
    if (conv.id === COMMUNITY_CHAT_ID) return false;
    if (!searchQuery.trim()) return true;
    const partner = getConversationPartner(conv);
    if (!partner) return false;
    return partner.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
           partner.prn.toLowerCase().includes(searchQuery.toLowerCase());
  });

  if (loading) {
    return (
      <RedditLayout showRightSidebar={false}>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  const handleOpenConversation = (conversationId: string) => {
    const conversation = conversations.find(c => c.id === conversationId);
    if (conversation) {
      handleSelectConversation(conversation);
    }
  };

  return (
    <RedditLayout showRightSidebar={false}>
      <OnlineAlumniNotifications userRole={userRole as 'student' | 'alumni' | 'staff' | 'admin' | 'recruiter' | 'employer' | undefined} />
      {messageNotification && (
        <MessageNotification
          senderName={messageNotification.senderName}
          senderImage={messageNotification.senderImage}
          message={messageNotification.message}
          conversationId={messageNotification.conversationId}
          onClose={() => setMessageNotification(null)}
          onOpenConversation={() => handleOpenConversation(messageNotification.conversationId)}
        />
      )}
      <div className="max-w-[1400px] mx-auto">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden h-[calc(100vh-120px)] flex">
            {/* Conversations List */}
            <div className="w-1/3 border-r border-gray-200 flex flex-col">
              {/* Header */}
              <div className="p-4 border-b border-gray-200 bg-gradient-to-r from-orange-50 to-orange-50">
                <div className="flex items-center justify-between mb-4">
                  <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-orange-600" />
                    Messages
                  </h1>
                </div>
                
                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search conversations..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm"
                  />
                </div>
              </div>

              {/* Conversations */}
              <div className="flex-1 overflow-y-auto">
                {loadingConversations ? (
                  <div className="p-8 text-center">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600 mb-3"></div>
                    <p className="text-sm text-gray-600">Loading conversations...</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-200">
                    {/* Community Chat */}
                    <div
                      onClick={handleSelectCommunityChat}
                      className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                        isCommunityChat ? 'bg-orange-50 border-l-4 border-orange-600' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-400 via-green-500 to-emerald-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-green-100">
                          <Users className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                              Community Chat
                              <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                Public
                              </span>
                            </h3>
                          </div>
                          <p className="text-xs text-gray-600 truncate">
                            Chat with everyone in the community
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Personal Conversations */}
                    {filteredConversations.length > 0 ? (
                      filteredConversations.map((conversation) => {
                        const partner = getConversationPartner(conversation);
                        const unreadCount = getUnreadCount(conversation);
                        if (!partner) return null;

                        return (
                          <div
                            key={conversation.id}
                            onClick={() => handleSelectConversation(conversation)}
                            className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                              selectedConversation?.id === conversation.id && !isCommunityChat ? 'bg-orange-50 border-l-4 border-orange-600' : ''
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100">
                                {partner.image ? (
                                  <img
                                    src={partner.image}
                                    alt={partner.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-white font-semibold text-sm">
                                    {getInitials(partner.name)}
                                  </span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between mb-1">
                                  <h3 className="text-sm font-semibold text-gray-900 truncate">
                                    {partner.name}
                                  </h3>
                                  {conversation.lastMessageAt && (
                                    <span className="text-xs text-gray-500 flex-shrink-0 ml-2">
                                      {formatTime(conversation.lastMessageAt)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between">
                                  <p className="text-xs text-gray-600 truncate flex-1">
                                    {conversation.lastMessage || 'No messages yet'}
                                  </p>
                                  {unreadCount > 0 && (
                                    <span className="ml-2 px-2 py-0.5 bg-orange-600 text-white rounded-full text-xs font-semibold flex-shrink-0">
                                      {unreadCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : !searchQuery && (
                      <div className="p-8 text-center">
                        <MessageSquare className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                        <p className="text-sm text-gray-600">No personal conversations yet</p>
                        <p className="text-xs text-gray-500 mt-1">Start a conversation with your connections</p>
                      </div>
                    )}
                    {searchQuery && filteredConversations.length === 0 && (
                      <div className="p-8 text-center">
                        <MessageSquare className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                        <p className="text-sm text-gray-600">No conversations found</p>
                        <p className="text-xs text-gray-500 mt-1">Try a different search term</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Chat Area */}
            <div className="flex-1 flex flex-col">
              {isCommunityChat || selectedConversation ? (
                <>
                  {/* Chat Header */}
                  {isCommunityChat ? (
                    <div className="p-4 border-b border-gray-200 bg-white flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-400 via-green-500 to-emerald-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-green-100">
                          <Users className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                            Community Chat
                            <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                              Public
                            </span>
                          </h2>
                          <p className="text-xs text-gray-500">Chat with everyone in the community</p>
                        </div>
                      </div>
                    </div>
                  ) : selectedConversation ? (
                    (() => {
                      const partner = getConversationPartner(selectedConversation);
                      if (!partner) return null;
                      
                      return (
                        <div className="p-4 border-b border-gray-200 bg-white flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100">
                              {partner.image ? (
                                <img
                                  src={partner.image}
                                  alt={partner.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-white font-semibold text-sm">
                                  {getInitials(partner.name)}
                                </span>
                              )}
                            </div>
                            <div>
                              <h2 className="text-sm font-semibold text-gray-900">{partner.name}</h2>
                              <p className="text-xs text-gray-500">PRN: {partner.prn}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => navigate(`/user/${partner.prn}`)}
                            className="text-sm text-orange-600 hover:text-orange-700 font-medium"
                          >
                            View Profile
                          </button>
                        </div>
                      );
                    })()
                  ) : null}

                  {/* Messages */}
                  <div
                    ref={messagesContainerRef}
                    className="flex-1 overflow-y-auto p-4 bg-gray-50 space-y-4"
                  >
                    {loadingMessages ? (
                      <div className="flex items-center justify-center h-full">
                        <div className="text-center">
                          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
                          <p className="mt-2 text-sm text-gray-600">Loading messages...</p>
                        </div>
                      </div>
                    ) : messages.length > 0 ? (
                      messages.map((message) => {
                        const isOwnMessage = message.senderId === currentUser?.uid;
                        return (
                          <div
                            key={message.id}
                            className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'} ${isCommunityChat ? 'items-start gap-2' : ''}`}
                          >
                            {isCommunityChat && !isOwnMessage && (
                              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100">
                                {message.senderImage ? (
                                  <img
                                    src={message.senderImage}
                                    alt={message.senderName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-white font-semibold text-xs">
                                    {getInitials(message.senderName)}
                                  </span>
                                )}
                              </div>
                            )}
                            <div className={`max-w-[70%] ${isOwnMessage ? 'order-2' : 'order-1'}`}>
                              {isCommunityChat && !isOwnMessage && (
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-xs font-semibold text-gray-700">
                                    {message.senderName}
                                  </span>
                                </div>
                              )}
                              {!isCommunityChat && !isOwnMessage && (
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-xs font-semibold text-gray-700">
                                    {message.senderName}
                                  </span>
                                </div>
                              )}
                              <div
                                className={`rounded-lg px-4 py-2 ${
                                  isOwnMessage
                                    ? 'bg-orange-600 text-white'
                                    : 'bg-white text-gray-900 border border-gray-200'
                                }`}
                              >
                                <p className="text-sm whitespace-pre-wrap break-words">
                                  {message.content}
                                </p>
                              </div>
                              <div className={`flex items-center gap-1 mt-1 ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                                <span className="text-xs text-gray-500">
                                  {formatTime(message.createdAt)}
                                </span>
                                {isOwnMessage && !isCommunityChat && (
                                  <span className="text-xs">
                                    {message.read ? (
                                      <CheckCheck className="w-3 h-3 text-orange-600 inline" />
                                    ) : (
                                      <Check className="w-3 h-3 text-gray-400 inline" />
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                            {isCommunityChat && isOwnMessage && (
                              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100">
                                {currentUserData?.profileImage ? (
                                  <img
                                    src={currentUserData.profileImage}
                                    alt={currentUserData.fullName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-white font-semibold text-xs">
                                    {getInitials(currentUserData?.fullName || 'U')}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <div className="text-center">
                          <MessageSquare className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                          <p className="text-sm text-gray-600">No messages yet</p>
                          <p className="text-xs text-gray-500 mt-1">Start the conversation!</p>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Message Input */}
                  <div className="p-4 border-t border-gray-200 bg-white">
                    <div className="flex items-end gap-2">
                      <div className="flex-1 border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-orange-500 focus-within:border-transparent">
                        <textarea
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              sendMessage();
                            }
                          }}
                          placeholder="Type a message..."
                          rows={1}
                          className="w-full px-4 py-2 resize-none focus:outline-none text-sm"
                          style={{ maxHeight: '120px' }}
                        />
                      </div>
                      <button
                        onClick={sendMessage}
                        disabled={!newMessage.trim()}
                        className="p-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                      >
                        <Send className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center bg-gray-50">
            <div className="text-center">
                    <MessageSquare className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Select a conversation</h3>
                    <p className="text-sm text-gray-600">Choose a conversation from the list to start messaging</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
    </RedditLayout>
  );
};

export default MessagingPage;
