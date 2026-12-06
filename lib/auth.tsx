"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword, EmailAuthProvider, GoogleAuthProvider, linkWithCredential, onIdTokenChanged,
  reauthenticateWithCredential, reauthenticateWithPopup,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword, verifyBeforeUpdateEmail, type User as FirebaseUser,
} from "firebase/auth";
import { api, type User } from "./api";
import { clientAuth } from "./firebase";

type Profile = Pick<User, "username" | "first_name" | "last_name">;
type Session =
  | { state: "loading" | "signedOut" }
  | { state: "unverified"; identity: FirebaseUser }
  | { state: "error"; message: string }
  | { state: "ready"; identity: FirebaseUser; profile: User };

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

function useSession() {
  const [session, setSession] = useState<Session>({ state: "loading" });
  const [delivery, setDelivery] = useState({ uid: "", message: "", nextSend: 0 });
  const generation = useRef(0);

  const load = useCallback(async (identity: FirebaseUser | null) => {
    const request = ++generation.current;
    if (!identity) return setSession({ state: "signedOut" });
    if (!identity.emailVerified) return setSession({ state: "unverified", identity });
    setSession({ state: "loading" });
    try {
      const profile = await api<User>("/me", { uid: identity.uid });
      if (generation.current === request && clientAuth().currentUser === identity)
        setSession({ state: "ready", identity, profile });
    } catch (error) {
      if (generation.current === request && clientAuth().currentUser === identity)
        setSession({ state: "error", message: (error as Error).message });
    }
  }, []);

  useEffect(() => {
    localStorage.removeItem("account-site:token");
    let observed: { identity: FirebaseUser | null; email: string | null; verified: boolean } | undefined;
    const unsubscribe = onIdTokenChanged(clientAuth(), (identity) => {
      const email = identity?.email ?? null;
      const verified = identity?.emailVerified ?? false;
      // A routine token rotation must preserve the mounted ledger and its draft.
      if (observed?.identity === identity && observed.email === email && observed.verified === verified) return;
      observed = { identity, email, verified };
      void load(identity);
    });
    return () => { generation.current++; unsubscribe(); };
  }, [load]);

  async function sendVerification(identity: FirebaseUser) {
    setDelivery({ uid: identity.uid, message: "Sending verification email…", nextSend: Date.now() + 60000 });
    try {
      await sendEmailVerification(identity);
      setDelivery({ uid: identity.uid, message: "Verification email sent.", nextSend: Date.now() + 60000 });
    } catch (error) {
      setDelivery({ uid: identity.uid, message: (error as Error).message, nextSend: Date.now() + 60000 });
    }
  }

  function account() {
    if (session.state !== "ready" || clientAuth().currentUser !== session.identity)
      throw new Error("Sign in again.");
    return session.identity;
  }

  async function reauthenticate(password?: string) {
    const identity = account();
    if (password !== undefined) {
      await reauthenticateWithCredential(identity, EmailAuthProvider.credential(identity.email!, password));
    } else {
      await reauthenticateWithPopup(identity, googleProvider());
    }
    return identity;
  }

  const checkUsername = useCallback((username: string) => {
    const uid = clientAuth().currentUser?.uid;
    if (!uid) throw new Error("Sign in again.");
    return api<{ available: boolean }>(`/auth/check-username?username=${encodeURIComponent(username)}`, { uid });
  }, []);

  return {
    session, delivery, user: session.state === "ready" ? session.profile : null,
    hasPassword: session.state === "ready" &&
      session.identity.providerData.some(({ providerId }) => providerId === "password"),
    signInWithGoogle: () => signInWithPopup(clientAuth(), googleProvider()),
    signIn: (email: string, password: string) => signInWithEmailAndPassword(clientAuth(), email, password),
    signUp: async (email: string, password: string) => {
      const { user } = await createUserWithEmailAndPassword(clientAuth(), email, password);
      await sendVerification(user);
    },
    resetPassword: (email: string) => sendPasswordResetEmail(clientAuth(), email),
    signOut: () => firebaseSignOut(clientAuth()),
    retry: () => load(clientAuth().currentUser),
    resend: sendVerification,
    checkVerification: async (identity: FirebaseUser) => {
      await identity.reload();
      await identity.getIdToken(true);
      if (clientAuth().currentUser !== identity) return;
      if (!identity.emailVerified) throw new Error("Your email is still awaiting verification.");
      await load(identity);
    },
    checkUsername,
    updateProfile: async (profile: Profile) => {
      const identity = account();
      const updated = await api<User>("/me", { method: "PATCH", body: profile, uid: identity.uid });
      if (clientAuth().currentUser === identity) setSession({ state: "ready", identity, profile: updated });
    },
    completeProfileSetup: async (profile: Profile) => {
      const identity = account();
      const updated = await api<User>("/me/profile-setup", { method: "PUT", body: profile, uid: identity.uid });
      if (clientAuth().currentUser === identity) setSession({ state: "ready", identity, profile: updated });
    },
    changeEmail: async (email: string, password?: string) => {
      await verifyBeforeUpdateEmail(await reauthenticate(password), email);
    },
    changePassword: async (password: string, next: string) => {
      await updatePassword(await reauthenticate(password), next);
    },
    setPassword: async (password: string) => {
      const identity = await reauthenticate();
      if (identity !== account() || !identity.emailVerified || !identity.email) {
        throw new Error("Sign in again with your verified Google account.");
      }
      await linkWithCredential(identity, EmailAuthProvider.credential(identity.email, password));
      // Provider data changes on the same Firebase user object.
      setSession((current) => current.state === "ready" && current.identity === identity ? { ...current } : current);
    },
    deleteAccount: async (password?: string) => {
      const identity = await reauthenticate(password);
      await identity.getIdToken(true);
      await api("/me", { method: "DELETE", uid: identity.uid });
      if (clientAuth().currentUser === identity) await firebaseSignOut(clientAuth());
    },
  };
}

const AuthContext = createContext<ReturnType<typeof useSession> | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useSession();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth outside provider");
  return context;
}
