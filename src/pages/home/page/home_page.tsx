import { auth, db } from "@/config/firebase";
import { Timestamp, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";

import MessageNotification from "@/components/MessageNotification";
import OnlineAlumniNotifications from "@/components/OnlineAlumniNotifications";
import RedditLayout from "@/components/RedditLayout";
import { onAuthStateChanged } from "firebase/auth";
import FeedSection from "../components/FeedSection";

interface Conversation {
  id: string;
  participant1Id: string;
  participant2Id: string;
}

interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderImage?: string;
  content: string;
  createdAt: Timestamp | Date;
}

const HomePage = () => {
  const [userRole, setUserRole] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<{ uid: string } | null>(null);
  const [messageNotification, setMessageNotification] = useState<{
    senderName: string;
    senderImage?: string;
    message: string;
    conversationId: string;
  } | null>(null);
  const allMessagesUnsubscribeRefs = useRef<Map<string, () => void>>(new Map());
  const conversationsUnsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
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
          console.error('Error fetching user role:', error);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Listen for new messages in all conversations
  useEffect(() => {
    if (!currentUser) return;

    const fetchAndListenToConversations = async () => {
      try {
        const conversationsRef = collection(db, 'conversations');
        
        // Get all conversations where user is a participant
        const conversations1Query = query(
          conversationsRef,
          where('participant1Id', '==', currentUser.uid)
        );
        const conversations2Query = query(
          conversationsRef,
          where('participant2Id', '==', currentUser.uid)
        );

        const [snapshot1, snapshot2] = await Promise.all([
          getDocs(conversations1Query),
          getDocs(conversations2Query),
        ]);

        const allConversations: Conversation[] = [];
        snapshot1.forEach((doc) => {
          const data = doc.data();
          allConversations.push({
            id: doc.id,
            participant1Id: data.participant1Id,
            participant2Id: data.participant2Id,
          });
        });
        snapshot2.forEach((doc) => {
          const data = doc.data();
          // Avoid duplicates
          if (!allConversations.find(c => c.id === doc.id)) {
            allConversations.push({
              id: doc.id,
              participant1Id: data.participant1Id,
              participant2Id: data.participant2Id,
            });
          }
        });

        // Set up listeners for each conversation
        allConversations.forEach((conversation) => {
          // Skip if already listening
          if (allMessagesUnsubscribeRefs.current.has(conversation.id)) return;
          // Skip community chat
          if (conversation.id === 'COMMUNITY_CHAT') return;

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
                    senderName: messageData.senderName || '',
                    senderImage: messageData.senderImage || undefined,
                    content: messageData.content || '',
                    createdAt: messageData.createdAt || Timestamp.now(),
                  };

                  // Only show notification if:
                  // 1. Message is from someone else
                  // 2. Message is recent (within last 10 seconds to avoid old messages triggering notifications)
                  const isFromOtherUser = message.senderId !== currentUser.uid;
                  const messageTime = message.createdAt instanceof Date 
                    ? message.createdAt.getTime() 
                    : (message.createdAt as Timestamp)?.toMillis() || 0;
                  const isRecent = Date.now() - messageTime < 10000; // 10 seconds

                  if (isFromOtherUser && isRecent) {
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

        // Set up real-time listener for new conversations
        const conversations1QueryRealtime = query(
          conversationsRef,
          where('participant1Id', '==', currentUser.uid)
        );
        const conversations2QueryRealtime = query(
          conversationsRef,
          where('participant2Id', '==', currentUser.uid)
        );

        const unsubscribe1 = onSnapshot(conversations1QueryRealtime, (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const conversation = {
                id: change.doc.id,
                participant1Id: change.doc.data().participant1Id,
                participant2Id: change.doc.data().participant2Id,
              };
              
              // Set up listener for new conversation
              if (!allMessagesUnsubscribeRefs.current.has(conversation.id) && conversation.id !== 'COMMUNITY_CHAT') {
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
                      if (change.type === 'added') {
                        const messageData = change.doc.data();
                        const message: Message = {
                          id: change.doc.id,
                          conversationId: conversation.id,
                          senderId: messageData.senderId || '',
                          senderName: messageData.senderName || '',
                          senderImage: messageData.senderImage || undefined,
                          content: messageData.content || '',
                          createdAt: messageData.createdAt || Timestamp.now(),
                        };

                        const isFromOtherUser = message.senderId !== currentUser.uid;
                        const messageTime = message.createdAt instanceof Date 
                          ? message.createdAt.getTime() 
                          : (message.createdAt as Timestamp)?.toMillis() || 0;
                        const isRecent = Date.now() - messageTime < 10000;

                        if (isFromOtherUser && isRecent) {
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
              }
            }
          });
        });

        const unsubscribe2 = onSnapshot(conversations2QueryRealtime, (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const conversation = {
                id: change.doc.id,
                participant1Id: change.doc.data().participant1Id,
                participant2Id: change.doc.data().participant2Id,
              };
              
              // Set up listener for new conversation
              if (!allMessagesUnsubscribeRefs.current.has(conversation.id) && conversation.id !== 'COMMUNITY_CHAT') {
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
                      if (change.type === 'added') {
                        const messageData = change.doc.data();
                        const message: Message = {
                          id: change.doc.id,
                          conversationId: conversation.id,
                          senderId: messageData.senderId || '',
                          senderName: messageData.senderName || '',
                          senderImage: messageData.senderImage || undefined,
                          content: messageData.content || '',
                          createdAt: messageData.createdAt || Timestamp.now(),
                        };

                        const isFromOtherUser = message.senderId !== currentUser.uid;
                        const messageTime = message.createdAt instanceof Date 
                          ? message.createdAt.getTime() 
                          : (message.createdAt as Timestamp)?.toMillis() || 0;
                        const isRecent = Date.now() - messageTime < 10000;

                        if (isFromOtherUser && isRecent) {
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
              }
            }
          });
        });

        conversationsUnsubscribeRef.current = () => {
          unsubscribe1();
          unsubscribe2();
        };
      } catch (error) {
        console.error('Error setting up message notifications:', error);
      }
    };

    fetchAndListenToConversations();

    // Cleanup
    return () => {
      if (conversationsUnsubscribeRef.current) {
        conversationsUnsubscribeRef.current();
        conversationsUnsubscribeRef.current = null;
      }
      allMessagesUnsubscribeRefs.current.forEach((unsubscribe) => {
        unsubscribe();
      });
      allMessagesUnsubscribeRefs.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  return (
    <RedditLayout showRightSidebar={true}>
      {messageNotification && (
        <MessageNotification
          senderName={messageNotification.senderName}
          senderImage={messageNotification.senderImage}
          message={messageNotification.message}
          conversationId={messageNotification.conversationId}
          onClose={() => setMessageNotification(null)}
        />
      )}
      <FeedSection />
      <OnlineAlumniNotifications userRole={userRole as 'student' | 'alumni' | 'staff' | 'admin' | 'recruiter' | 'employer' | undefined} />
    </RedditLayout>
  );
};

export default HomePage;
