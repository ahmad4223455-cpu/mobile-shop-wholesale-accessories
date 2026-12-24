import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { APP_BRAND } from '../lib/constants';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import { isSubscriptionExpired } from '../lib/format';
import { Shop, Subscription, UserProfile } from '../lib/types';

export type AccessState =
  | 'loading'
  | 'signed_out'
  | 'unverified_email'
  | 'no_shop_assigned'
  | 'shop_inactive'
  | 'shop_blocked'
  | 'subscription_expired'
  | 'super_admin'
  | 'shop_owner';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  shop: Shop | null;
  subscription: Subscription | null;
  accessState: AccessState;
  authError: string | null;
  connectionOk: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshShopData: () => Promise<void>;
  resendVerification: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (APP_BRAND.SUPER_ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [accessState, setAccessState] = useState<AccessState>('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionOk, setConnectionOk] = useState(true);

  const loadShopAndSub = useCallback(async (shopId: string) => {
    const shopRef = doc(db, 'shops', shopId);
    const subRef = doc(db, 'subscriptions', shopId);

    let shopSnap;
    try {
      shopSnap = await getDoc(shopRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `shops/${shopId}`);
    }

    if (!shopSnap.exists()) {
      setShop(null);
      setSubscription(null);
      setAccessState('no_shop_assigned');
      return;
    }

    const shopData = shopSnap.data() as Shop;
    setShop(shopData);

    let subData: Subscription | null = null;
    try {
      const subSnap = await getDoc(subRef);
      if (subSnap.exists()) {
        subData = subSnap.data() as Subscription;
      }
    } catch {
      // Subscription read error treated as unavailable
    }
    setSubscription(subData);

    if (shopData.status === 'blocked') {
      setAccessState('shop_blocked');
      return;
    }
    if (shopData.status === 'inactive') {
      setAccessState('shop_inactive');
      return;
    }
    if (isSubscriptionExpired(subData)) {
      setAccessState('subscription_expired');
      return;
    }
    setAccessState('shop_owner');
  }, []);

  const resolveUserSession = useCallback(
    async (user: User | null) => {
      if (!user) {
        setProfile(null);
        setShop(null);
        setSubscription(null);
        setAccessState('signed_out');
        return;
      }

      if (!user.emailVerified) {
        setAccessState('unverified_email');
        return;
      }

      const email = (user.email || '').toLowerCase();
      const userRef = doc(db, 'users', user.uid);

      try {
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const existingProfile = userSnap.data() as UserProfile;
          setProfile(existingProfile);
          if (existingProfile.role === 'super_admin' && isSuperAdminEmail(email)) {
            setShop(null);
            setSubscription(null);
            setAccessState('super_admin');
            return;
          }
          if (existingProfile.role === 'shop_owner') {
            if (existingProfile.shopId) {
              await loadShopAndSub(existingProfile.shopId);
            } else {
              setShop(null);
              setSubscription(null);
              setAccessState('no_shop_assigned');
            }
            return;
          }
        }

        // First-time bootstrap: Super Admin
        if (isSuperAdminEmail(email)) {
          const adminProfile: UserProfile = {
            uid: user.uid,
            email,
            displayName: (user.displayName || 'Shahzad Web Developer').slice(0, 120),
            role: 'super_admin',
            shopId: '',
          };
          await setDoc(userRef, {
            ...adminProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(adminProfile);
          setShop(null);
          setSubscription(null);
          setAccessState('super_admin');
          return;
        }

        // First-time bootstrap: Find shop registered to this verified email
        const q = query(
          collection(db, 'shops'),
          where('loginEmail', '==', email),
          limit(1),
        );
        const matchSnap = await getDocs(q);

        if (matchSnap.empty) {
          setProfile(null);
          setShop(null);
          setSubscription(null);
          setAccessState('no_shop_assigned');
          return;
        }

        const matchedShop = matchSnap.docs[0].data() as Shop;
        const ownerProfile: UserProfile = {
          uid: user.uid,
          email,
          displayName: (user.displayName || matchedShop.ownerName || 'Shop Owner').slice(0, 120),
          role: 'shop_owner',
          shopId: matchedShop.shopId,
        };
        await setDoc(userRef, {
          ...ownerProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile(ownerProfile);
        await loadShopAndSub(matchedShop.shopId);
      } catch (error) {
        console.error('Session resolution error:', error);
        const msg = error instanceof Error ? error.message : String(error);
        setAuthError(msg);
        setAccessState('signed_out');
      }
    },
    [loadShopAndSub],
  );

  useEffect(() => {
    let active = true;
    testConnection().then((ok) => {
      if (active) setConnectionOk(ok);
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setAccessState('loading');
      await resolveUserSession(user);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [resolveUserSession]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const refreshShopData = async () => {
    if (profile?.role === 'shop_owner' && profile.shopId) {
      await loadShopAndSub(profile.shopId);
    } else if (firebaseUser) {
      await resolveUserSession(firebaseUser);
    }
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const changePassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updatePassword(auth.currentUser, newPassword);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        shop,
        subscription,
        accessState,
        authError,
        connectionOk,
        signInWithGoogle,
        signInWithEmail,
        logout,
        refreshShopData,
        resendVerification,
        changePassword,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
