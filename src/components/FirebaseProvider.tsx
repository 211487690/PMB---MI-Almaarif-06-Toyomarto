import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { ensureAdminRecord } from '../lib/firebaseSync';

interface FirebaseContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  isVerifiedAdmin: boolean;
  firebaseError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutFirebase: () => Promise<void>;
  clearFirebaseError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  firebaseUser: null,
  authReady: false,
  isVerifiedAdmin: false,
  firebaseError: null,
  signInWithGoogle: async () => null,
  signOutFirebase: async () => undefined,
  clearFirebaseError: () => undefined,
});

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setFirebaseError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user && cred.user.emailVerified) {
        try {
          await ensureAdminRecord(cred.user);
        } catch (err) {
          setFirebaseError(
            err instanceof Error
              ? err.message
              : 'Akun Google berhasil masuk, tetapi belum terdaftar sebagai admin Firebase.'
          );
        }
      }
      return cred.user;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan akun Google untuk Firebase.';
      setFirebaseError(msg);
      return null;
    }
  }, []);

  const signOutFirebase = useCallback(async () => {
    setFirebaseError(null);
    await signOut(auth);
  }, []);

  const clearFirebaseError = useCallback(() => setFirebaseError(null), []);

  const isVerifiedAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === 'zaeymar@gmail.com'
  );

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        isVerifiedAdmin,
        firebaseError,
        signInWithGoogle,
        signOutFirebase,
        clearFirebaseError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  return useContext(FirebaseContext);
}
