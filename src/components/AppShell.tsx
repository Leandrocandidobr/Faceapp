"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, FileText, Home, Plus, Settings2, Sparkles, Users } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { getSession } from "@/lib/auth";
import { db, seedIfEmpty } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { Avatar } from "./ui";

const NAV = [
  { href: "/", label: "Início", icon: Home },
  { href: "/pacientes/", label: "Pacientes", icon: Users },
  { href: "/agenda/", label: "Agenda", icon: CalendarDays },
  { href: "/propostas/", label: "Propostas", icon: FileText },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href.replace(/\/$/, "")));

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname() || "/";
  const [ok, setOk] = useState(false);
  const settings = useLiveQuery(() => db.settings.get("main"), []);

  useEffect(() => {
    const s = getSession();
    if (!s) {
      router.replace("/login/");
      return;
    }
    seedIfEmpty({ name: s.name, email: s.email }).finally(() => setOk(true));
  }, [router]);

  if (!ok) {
    return <div className="grid min-h-dvh place-items-center text-sm text-suave">Abrindo sua clínica…</div>;
  }

  const name = settings ? `${settings.title} ${settings.professional}`.trim() : "";
  const fullscreen = path.startsWith("/analise");

  return (
    <div className="min-h-dvh lg:flex">
      {/* Barra lateral (tablet/computador) */}
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-linha bg-white/60 px-4 py-6 backdrop-blur lg:flex">
        <Link href="/" className="mb-8 flex items-center gap-3 px-2">
          <Logo />
          <span className="text-[17px] font-bold tracking-[-0.01em] text-ameixa">{BRAND.name}</span>
        </Link>
        <Link
          href="/analise/"
          className="mb-6 flex h-12 items-center justify-center gap-2 rounded-full bg-ameixa font-semibold text-white hover:bg-ameixa-700"
        >
          <Sparkles size={18} /> Nova análise
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Principal">
          {[...NAV, { href: "/planos/", label: "Plano e assinatura", icon: Settings2 }].map((n) => {
            const on = isActive(path, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium transition-colors ${
                  on ? "bg-nevoa text-ameixa" : "text-suave hover:bg-nevoa/60 hover:text-ameixa"
                }`}
              >
                <n.icon size={19} strokeWidth={on ? 2.3 : 1.8} />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/mais/" className="mt-auto flex items-center gap-3 rounded-2xl p-2 hover:bg-nevoa">
          <Avatar name={settings?.professional ?? "C"} size={40} tone="ameixa" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ameixa">{name}</span>
            <span className="block truncate text-xs text-suave">{settings?.clinic}</span>
          </span>
        </Link>
      </aside>

      <main className={`mx-auto w-full min-w-0 ${fullscreen ? "" : "max-w-5xl px-5 pb-32 pt-safe lg:px-10 lg:pb-12 lg:pt-6"}`}>
        {children}
      </main>

      {/* Barra inferior (celular) */}
      {!fullscreen && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-white/90 pb-safe pt-2 backdrop-blur-lg lg:hidden"
          aria-label="Principal"
        >
          <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2">
            {NAV.slice(0, 2).map((n) => (
              <TabLink key={n.href} {...n} on={isActive(path, n.href)} />
            ))}
            <Link
              href="/analise/"
              className="-mt-6 flex flex-col items-center gap-1 text-[11px] font-semibold text-ameixa"
              aria-label="Nova análise"
            >
              <span className="grid h-14 w-14 place-items-center rounded-full bg-ameixa text-white shadow-palco ring-4 ring-porcelana">
                <Plus size={26} />
              </span>
              Analisar
            </Link>
            {NAV.slice(2).map((n) => (
              <TabLink key={n.href} {...n} on={isActive(path, n.href)} />
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

function TabLink({ href, label, icon: Icon, on }: { href: string; label: string; icon: typeof Home; on: boolean }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex flex-col items-center gap-1 py-1 text-[11px] font-medium ${on ? "text-ameixa" : "text-suave"}`}
    >
      <span className={`grid h-8 w-12 place-items-center rounded-full ${on ? "bg-nevoa" : ""}`}>
        <Icon size={21} strokeWidth={on ? 2.3 : 1.8} />
      </span>
      {label}
    </Link>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="18" fill="#3b2042" />
      <g fill="none" stroke="#ebc7ce" strokeWidth="2.2" strokeLinecap="round">
        <ellipse cx="32" cy="33" rx="15" ry="19" />
        <path d="M32 14v38" opacity=".55" />
        <path d="M17.5 27c9 3.5 20 3.5 29 0M18 40c8.5 3 19.5 3 28 0" opacity=".55" />
        <path d="M24 33c0-11 3.5-19 8-19M40 33c0-11-3.5-19-8-19M24 33c0 11 3.5 19 8 19M40 33c0 11-3.5 19-8 19" opacity=".35" />
      </g>
      <circle cx="47" cy="17" r="3.2" fill="#ebc7ce" />
    </svg>
  );
}
