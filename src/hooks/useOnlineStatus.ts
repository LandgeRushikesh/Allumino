import { auth, db } from '@/config/firebase';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useRef } from 'react';

import { onAuthStateChanged } from 'firebase/auth';

/**
 * Hook to track and update user's online status
 */
export const useOnlineStatus = () => {
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        // Cleanup when user logs out
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        if (cleanupRef.current) {
          cleanupRef.current();
          cleanupRef.current = null;
        }
        return;
      }

      try {
        // Set user as online
        const userStatusRef = doc(db, 'userStatus', user.uid);
        await setDoc(userStatusRef, {
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });

        // Update online status every 30 seconds
        intervalRef.current = setInterval(async () => {
          try {
            await setDoc(userStatusRef, {
              online: true,
              lastSeen: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }, { merge: true });
          } catch (error) {
            console.error('Error updating online status:', error);
          }
        }, 30000); // Update every 30 seconds

        // Set user as offline when they disconnect
        const handleBeforeUnload = () => {
          setDoc(userStatusRef, {
            online: false,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(console.error);
        };

        window.addEventListener('beforeunload', handleBeforeUnload);

        cleanupRef.current = () => {
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          window.removeEventListener('beforeunload', handleBeforeUnload);
          // Set offline on cleanup
          setDoc(userStatusRef, {
            online: false,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(console.error);
        };
      } catch (error) {
        console.error('Error setting up online status:', error);
      }
    });

    return () => {
      unsubscribe();
      if (cleanupRef.current) {
        cleanupRef.current();
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);
};

