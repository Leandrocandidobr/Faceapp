"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight, Download, HardDrive, LogOut, RotateCcw, Settings2 } from "lucide-react";
import { db, resetDemo } from "@/lib/db";
import { signOut } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { installState } from "@/components/PwaRegister";
import { Avatar, Button, Field, Input, PageHeader, Select, Toast } from "@/components/ui";

export default function Mais() {
  const router = useRouter();
  const s = useLiveQuery(() => db.settings.get("main"), []);
  const [form, setForm] = useState({ title: "Dra.", professional: "", clinic: "" });
  const [toast, setToast] = useState<string | null>(null);
  const canInstall = useSyncExternalStore(installState.subscribe, installState.canInstall, () => false);
  const [standalone, setStandalone] = useState(false);
  const [uso, setUso] = useState<string | null>(null);

  useEffect(() => {
    if (s) setForm({ title: s.title, professional: s.professional, clinic: s.clinic });
  }, [s]);
  useEffect(() => {
    setStandalone(window.matchMedia("(display-mode: standalone)").matches);
    navigator.storage?.estimate?.().then((e) => e.usage && setUso(`${(e.usage / 1024 / 1024).toFixed(1)} MB`));
  }, []);

  return (
    <div className="max-w-2xl">
      <PageHeader title="Ajustes" back="/" />

      <section className="mb-8 flex items-center gap-4">
        <Avatar name={form.professional || "C"} size={60} tone="ameixa" />
        <div>
          <p className="text-lg font-bold text-ameixa">
            {form.title} {form.professional}
          </p>
          <p className="text-sm text-suave">{s?.email}</p>
        </div>
      </section>

      <form
        className="space-y-4 rounded-[24px] bg-white p-5 ring-1 ring-linha"
        onSubmit={async (e) => {
          e.preventDefault();
          await db.settings.update("main", form);
          setToast("Perfil atualizado");
        }}
      >
        <h2 className="font-bold text-ameixa">Perfil e clínica</h2>
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <Field label="Tratamento">
            <Select value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}>
              <option value="Dra.">Dra.</option>
              <option value="Dr.">Dr.</option>
              <option value="">Nenhum</option>
            </Select>
          </Field>
          <Field label="Seu nome">
            <Input value={form.professional} onChange={(e) => setForm({ ...form, professional: e.target.value })} />
          </Field>
        </div>
        <Field label="Nome da clínica" hint="Aparece nas propostas compartilhadas.">
          <Input value={form.clinic} onChange={(e) => setForm({ ...form, clinic: e.target.value })} />
        </Field>
        <Button type="submit">Salvar perfil</Button>
      </form>

      <ul className="mt-6 divide-y divide-linha overflow-hidden rounded-[24px] bg-white ring-1 ring-linha">
        <li>
          <Link href="/planos/" className="flex items-center gap-3 p-4 hover:bg-porcelana">
            <Settings2 size={20} className="text-malva" />
            <span className="flex-1 font-medium">Plano e assinatura</span>
            <ChevronRight size={18} className="text-malva-300" />
          </Link>
        </li>
        <li className="flex items-center gap-3 p-4">
          <Download size={20} className="text-malva" />
          <span className="flex-1">
            <span className="block font-medium">Instalar o app</span>
            <span className="block text-sm text-suave">
              {standalone
                ? "Você já está usando o app instalado."
                : canInstall
                  ? "Abre em tela cheia, com ícone na tela inicial."
                  : "No iPhone: Compartilhar › Adicionar à Tela de Início. No Android: menu › Instalar app."}
            </span>
          </span>
          {canInstall && !standalone && (
            <Button size="sm" onClick={() => installState.prompt()}>
              Instalar
            </Button>
          )}
        </li>
        <li className="flex items-center gap-3 p-4">
          <HardDrive size={20} className="text-malva" />
          <span className="flex-1">
            <span className="block font-medium">Dados neste aparelho</span>
            <span className="block text-sm text-suave">
              Fotos e fichas ficam salvas no navegador deste aparelho{uso ? ` (${uso})` : ""}. Sincronização em nuvem entra na versão comercial.
            </span>
          </span>
        </li>
        <li>
          <button
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-porcelana"
            onClick={async () => {
              if (!confirm("Apagar tudo e recarregar os dados de demonstração?")) return;
              await resetDemo();
              location.reload();
            }}
          >
            <RotateCcw size={20} className="text-malva" />
            <span className="flex-1 font-medium">Restaurar dados de demonstração</span>
          </button>
        </li>
        <li>
          <button
            className="flex w-full items-center gap-3 p-4 text-left text-[#a2384b] hover:bg-porcelana"
            onClick={() => {
              signOut();
              router.replace("/login/");
            }}
          >
            <LogOut size={20} />
            <span className="flex-1 font-medium">Sair</span>
          </button>
        </li>
      </ul>
      <p className="mt-6 text-center text-xs text-suave">{BRAND.name} · versão de demonstração 0.1</p>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
