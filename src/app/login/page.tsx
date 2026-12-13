"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { getSession, signIn } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { MeshEmblem } from "@/components/MeshEmblem";
import { Logo } from "@/components/AppShell";
import { Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState("");
  const [entrando, setEntrando] = useState(false);

  useEffect(() => {
    if (getSession()) router.replace("/");
  }, [router]);

  const entrar = (e?: React.FormEvent, demo = false) => {
    e?.preventDefault();
    const mail = demo ? "clara@essenza.com.br" : email.trim();
    if (!demo && (!/^\S+@\S+\.\S+$/.test(mail) || senha.length < 4)) {
      setErro("Digite um e-mail válido e uma senha com pelo menos 4 caracteres.");
      return;
    }
    setEntrando(true);
    const base = mail.split("@")[0]!.replace(/[._-]+/g, " ");
    const nome = demo ? "Clara Mendes" : base.replace(/\b\w/g, (l) => l.toUpperCase());
    signIn(mail, nome);
    router.replace("/");
  };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Palco com a malha */}
      <section className="palco relative flex min-h-[38dvh] flex-col justify-between overflow-hidden px-6 pb-8 pt-safe text-white lg:min-h-dvh lg:px-14 lg:py-12">
        <div className="flex items-center gap-3 pt-5 lg:pt-0">
          <Logo size={36} />
          <span className="text-lg font-bold tracking-[-0.01em]">{BRAND.name}</span>
        </div>
        <MeshEmblem className="pointer-events-none absolute right-[-18%] top-[2%] h-[78%] w-[62%] opacity-70 lg:right-[-4%] lg:top-[10%] lg:h-[80%] lg:w-[80%] lg:opacity-90" />
        <div className="relative max-w-md">
          <p className="text-[28px] font-bold leading-[1.1] tracking-[-0.025em] lg:text-[44px]">
            Do planejamento ao acompanhamento, num só lugar.
          </p>
          <p className="mt-3 hidden max-w-sm text-[15px] leading-relaxed text-white/70 lg:block">
            Fotografe, veja o rosto em 3D, simule possibilidades com seu paciente e organize a rotina da clínica.
          </p>
        </div>
      </section>

      {/* Formulário */}
      <section className="flex items-start justify-center px-6 py-8 lg:items-center lg:py-12">
        <form onSubmit={entrar} className="w-full max-w-sm" noValidate>
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-ameixa">Entrar</h1>
          <p className="mt-1 text-[15px] text-suave">Acesse a agenda e os pacientes da sua clínica.</p>

          <div className="mt-7 space-y-4">
            <Field label="E-mail">
              <Input
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="voce@clinica.com.br"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErro("");
                }}
              />
            </Field>
            <Field label="Senha">
              <div className="relative">
                <Input
                  type={ver ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  value={senha}
                  onChange={(e) => {
                    setSenha(e.target.value);
                    setErro("");
                  }}
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setVer((v) => !v)}
                  className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-suave hover:bg-nevoa"
                  aria-label={ver ? "Ocultar senha" : "Mostrar senha"}
                >
                  {ver ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </Field>
          </div>

          {erro && (
            <p className="mt-3 text-sm text-[#a2384b]" role="alert">
              {erro}
            </p>
          )}

          <Button type="submit" size="lg" className="mt-6 w-full" disabled={entrando}>
            {entrando ? "Entrando…" : "Entrar"}
          </Button>
          <Button type="button" variant="secundario" size="lg" className="mt-3 w-full" onClick={() => entrar(undefined, true)}>
            Entrar com a clínica de demonstração
          </Button>

          <div className="mt-8 flex gap-3 rounded-2xl bg-nevoa p-4 text-[13px] leading-relaxed text-suave">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-malva" />
            <p>
              Versão de demonstração: qualquer e-mail e senha funcionam. Fotos e fichas ficam salvas só neste aparelho.
            </p>
          </div>
        </form>
      </section>
    </div>
  );
}
