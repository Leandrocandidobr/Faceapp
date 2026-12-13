"use client";

import { useEffect } from "react";
import { BASE } from "@/lib/base";

export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_PREVIEW) return;
    const onLoad = () => {
      try {
        navigator.serviceWorker?.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => {});
      } catch {}
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
  }, []);
  return null;
}

// Guarda o evento de instalação para o botão "Instalar app"
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    listeners.forEach((l) => l());
  });
}
export const installState = {
  canInstall: () => !!deferred,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  async prompt() {
    if (!deferred) return false;
    await deferred.prompt();
    const r = await deferred.userChoice;
    deferred = null;
    return r.outcome === "accepted";
  },
};
