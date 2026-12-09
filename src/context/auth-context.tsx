"use client";

import { createContext, useEffect, useState, type ReactNode } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import { readStaffClaims } from "@/lib/auth/staff-claims";
import type { PermissionGrant, StaffRole } from "@/features/staff/types";

/** `role` and `permissions` come from custom claims and drive UI visibility only. */
export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  role: StaffRole | null;
  permissions: PermissionGrant[];
  isStaff: boolean;
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

interface AuthState {
  user: User | null;
  role: StaffRole | null;
  permissions: PermissionGrant[];
}

const SIGNED_OUT: AuthState = { user: null, role: null, permissions: [] };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(SIGNED_OUT);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setLoading(false);
      return;
    }

    return onIdTokenChanged(getFirebaseAuth(), async (firebaseUser) => {
      if (!firebaseUser) {
        setState(SIGNED_OUT);
        setLoading(false);
        return;
      }
      const claims = await readStaffClaims(firebaseUser);
      setState({ user: firebaseUser, ...claims });
      setLoading(false);
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{ ...state, loading, isStaff: state.role !== null }}
    >
      {children}
    </AuthContext.Provider>
  );
}
