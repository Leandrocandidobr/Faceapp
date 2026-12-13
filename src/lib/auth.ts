"use client";

// Login de demonstração: qualquer e-mail/senha entra. Nada sai do aparelho.
// Para produção, troque por um provedor real (Auth.js, Clerk, Supabase Auth...).
const KEY = "faceplan.session";

export interface Session {
  email: string;
  name: string;
  at: string;
}

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function signIn(email: string, name: string) {
  const s: Session = { email, name, at: new Date().toISOString() };
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
  return s;
}

export function signOut() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
