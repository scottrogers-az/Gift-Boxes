import {
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { getFirebaseAuth } from "./client";

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(getFirebaseAuth(), email, password);
}

/** Exchanges the Firebase ID token for the httpOnly session cookie the server reads. */
export async function startSession(user: User): Promise<string> {
  const idToken = await user.getIdToken();
  await fetch("/api/login", {
    method: "GET",
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return idToken;
}

export async function signOutUser() {
  await fetch("/api/logout", { method: "GET" }).catch(() => {});
  return signOut(getFirebaseAuth());
}
