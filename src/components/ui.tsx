"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ComponentProps, type ReactNode } from "react";
import { ChevronLeft, X } from "lucide-react";
import { iniciais } from "@/lib/format";

type Variant = "primario" | "secundario" | "fantasma" | "perigo" | "rose";

const variants: Record<Variant, string> = {
  primario: "bg-ameixa text-white hover:bg-ameixa-700 active:bg-ameixa-900 disabled:bg-malva-300",
  secundario: "bg-white text-ameixa ring-1 ring-linha hover:ring-malva-300 active:bg-nevoa",
  fantasma: "text-ameixa hover:bg-nevoa active:bg-linha",
  perigo: "bg-white text-[#a2384b] ring-1 ring-[#efc9cf] hover:bg-[#fbeff1]",
  rose: "bg-rose text-ameixa hover:bg-[#e3b6bf] active:bg-[#dba9b3]",
};

export function Button({
  variant = "primario",
  size = "md",
  className = "",
  ...p
}: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  const sz = size === "sm" ? "h-9 px-3.5 text-sm" : size === "lg" ? "h-14 px-6 text-base" : "h-11 px-5 text-[15px]";
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed ${sz} ${variants[variant]} ${className}`}
    />
  );
}

export function LinkButton({
  variant = "primario",
  size = "md",
  className = "",
  ...p
}: ComponentProps<typeof Link> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  const sz = size === "sm" ? "h-9 px-3.5 text-sm" : size === "lg" ? "h-14 px-6 text-base" : "h-11 px-5 text-[15px]";
  return (
    <Link
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors ${sz} ${variants[variant]} ${className}`}
    />
  );
}

export function PageHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: string | true;
  action?: ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="flex items-start gap-3 pb-5 pt-2">
      {back && (
        <button
          onClick={() => (back === true ? router.back() : router.push(back))}
          className="-ml-2 mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-ameixa hover:bg-nevoa"
          aria-label="Voltar"
        >
          <ChevronLeft size={24} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-ameixa lg:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-suave">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export function Avatar({ name, size = 44, tone = "rose" }: { name: string; size?: number; tone?: "rose" | "ameixa" }) {
  const cls = tone === "rose" ? "bg-rose-100 text-ameixa" : "bg-ameixa text-rose";
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${cls}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {iniciais(name)}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-tinta">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-suave">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "h-12 w-full rounded-2xl bg-white px-4 text-[15px] text-tinta ring-1 ring-linha placeholder:text-malva-300 focus:outline-none focus:ring-2 focus:ring-malva";

export function Input(p: ComponentProps<"input">) {
  return <input {...p} className={`${inputCls} ${p.className ?? ""}`} />;
}

export function Select(p: ComponentProps<"select">) {
  return <select {...p} className={`${inputCls} appearance-none bg-[length:16px] ${p.className ?? ""}`} />;
}

export function Textarea(p: ComponentProps<"textarea">) {
  return (
    <textarea
      {...p}
      className={`min-h-24 w-full rounded-2xl bg-white px-4 py-3 text-[15px] ring-1 ring-linha placeholder:text-malva-300 focus:outline-none focus:ring-2 focus:ring-malva ${p.className ?? ""}`}
    />
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  dark,
  compact,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  dark?: boolean;
  compact?: boolean;
  label?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex rounded-full p-1 ${dark ? "bg-black/25 backdrop-blur" : "bg-nevoa"}`}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`h-9 whitespace-nowrap rounded-full text-sm font-semibold transition-colors ${compact ? "px-3 sm:px-4" : "px-4"} ${
              on
                ? dark
                  ? "bg-rose text-ameixa"
                  : "bg-white text-ameixa shadow-macia"
                : dark
                  ? "text-white/75 hover:text-white"
                  : "text-suave hover:text-ameixa"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label={title}>
      <button className="absolute inset-0 bg-ameixa-900/45 backdrop-blur-[2px]" onClick={onClose} aria-label="Fechar" />
      <div
        className={`entra relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-porcelana px-5 pb-safe pt-3 sm:rounded-[28px] sm:pb-6 ${
          wide ? "sm:max-w-2xl" : "sm:max-w-md"
        }`}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-linha sm:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ameixa">{title}</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-nevoa" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[24px] border border-dashed border-linha px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-nevoa text-malva">{icon}</div>
      <p className="font-semibold text-ameixa">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-suave">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const statusTone: Record<string, string> = {
  agendado: "bg-nevoa text-suave",
  confirmado: "bg-salvia-100 text-salvia",
  concluido: "bg-rose-100 text-ameixa",
  faltou: "bg-[#fbeff1] text-[#a2384b]",
  rascunho: "bg-nevoa text-suave",
  enviada: "bg-ambar-100 text-ambar",
  aceita: "bg-salvia-100 text-salvia",
  paga: "bg-ameixa text-rose",
  recusada: "bg-[#fbeff1] text-[#a2384b]",
};
const statusLabel: Record<string, string> = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  concluido: "Concluído",
  faltou: "Faltou",
  rascunho: "Rascunho",
  enviada: "Enviada",
  aceita: "Aceita",
  paga: "Paga",
  recusada: "Recusada",
};
export function Status({ s }: { s: string }) {
  return (
    <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${statusTone[s] ?? "bg-nevoa"}`}>
      {statusLabel[s] ?? s}
    </span>
  );
}

export function Toast({ text, onDone }: { text: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [text, onDone]);
  if (!text) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex justify-center px-4 lg:bottom-8" role="status">
      <div className="entra rounded-full bg-ameixa px-5 py-3 text-sm font-medium text-white shadow-palco">{text}</div>
    </div>
  );
}
