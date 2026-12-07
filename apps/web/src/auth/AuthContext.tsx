import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { firebaseAuth } from "../firebase";

type AuthStatus = "checking" | "signed-in" | "signed-out" | "unconfigured" | "unavailable";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const defaultContext: AuthContextValue = {
  status: "unconfigured",
  user: null,
  signIn: async () => { throw new Error("Firebase não configurado."); },
  signOut: async () => undefined,
  resetPassword: async () => { throw new Error("Firebase não configurado."); },
};

const AuthContext = createContext<AuthContextValue>(defaultContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(firebaseAuth ? "checking" : "unconfigured");
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!firebaseAuth) return;

    return onAuthStateChanged(
      firebaseAuth,
      (activeUser) => {
        setUser(activeUser);
        setStatus(activeUser ? "signed-in" : "signed-out");
      },
      () => setStatus("unavailable"),
    );
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    status,
    user,
    signIn: async (email, password) => {
      if (!firebaseAuth) throw new Error("Firebase não configurado.");
      await signInWithEmailAndPassword(firebaseAuth, email, password);
    },
    signOut: async () => {
      if (firebaseAuth) await firebaseSignOut(firebaseAuth);
    },
    resetPassword: async (email) => {
      if (!firebaseAuth) throw new Error("Firebase não configurado.");
      await sendPasswordResetEmail(firebaseAuth, email);
    },
  }), [status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
