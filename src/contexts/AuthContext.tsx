import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { UserProfile } from '../types/dns';

const BOOTSTRAP_ADMIN_EMAIL = 'slawrance78@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminGrant, setIsAdminGrant] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserProfile = useCallback(async (user: User) => {
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else if (user.email && user.emailVerified) {
        const displayName = (user.displayName || user.email.split('@')[0] || 'Member')
          .trim()
          .slice(0, VALIDATION_LIMITS.displayNameMax);
        const photoURL = (user.photoURL || '').slice(0, VALIDATION_LIMITS.photoUrlMax);
        const newProfile = {
          uid: user.uid,
          email: user.email.slice(0, VALIDATION_LIMITS.emailMax),
          displayName,
          photoURL,
          role: 'member' as const,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        setProfile({
          ...newProfile,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }

    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      setIsAdminGrant(adminSnap.exists());
    } catch {
      setIsAdminGrant(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (user) {
        try {
          await syncUserProfile(user);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to sync account profile.');
        }
      } else {
        setProfile(null);
        setIsAdminGrant(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!firebaseUser) return;
      const clean = displayName.trim().slice(0, VALIDATION_LIMITS.displayNameMax);
      if (!clean) throw new Error('Display name cannot be empty.');
      const userPath = `users/${firebaseUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          displayName: clean,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, displayName: clean } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    },
    [firebaseUser],
  );

  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL || isAdminGrant || profile?.role === 'admin'),
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      authReady,
      isAdmin,
      authError,
      signInWithGoogle,
      logout,
      updateDisplayName,
    }),
    [firebaseUser, profile, authReady, isAdmin, authError, signInWithGoogle, logout, updateDisplayName],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
