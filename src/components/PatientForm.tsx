"use client";

import { useState } from "react";
import type { Patient } from "@/lib/db";
import { Button, Field, Input, Textarea } from "./ui";

export type PatientDraft = Pick<Patient, "name" | "phone" | "email" | "birthDate" | "notes">;

export function PatientForm({
  initial,
  onSubmit,
  submitLabel,
  withConsent,
}: {
  initial?: Partial<Patient>;
  onSubmit: (d: PatientDraft, consent: boolean) => void | Promise<void>;
  submitLabel: string;
  withConsent?: boolean;
}) {
  const [d, setD] = useState<PatientDraft>({
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    birthDate: initial?.birthDate ?? "",
    notes: initial?.notes ?? "",
  });
  const [consent, setConsent] = useState(false);
  const [erro, setErro] = useState("");
  const set = (k: keyof PatientDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setD((v) => ({ ...v, [k]: e.target.value }));

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (d.name.trim().length < 3) return setErro("Digite o nome completo do paciente.");
        await onSubmit({ ...d, name: d.name.trim() }, consent);
      }}
    >
      <Field label="Nome completo">
        <Input value={d.name} onChange={set("name")} autoComplete="off" placeholder="Ex.: Mariana Alves" autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="WhatsApp">
          <Input value={d.phone} onChange={set("phone")} inputMode="tel" placeholder="(62) 99999-0000" />
        </Field>
        <Field label="Data de nascimento">
          <Input type="date" value={d.birthDate} onChange={set("birthDate")} />
        </Field>
      </div>
      <Field label="E-mail">
        <Input type="email" value={d.email} onChange={set("email")} placeholder="paciente@email.com" />
      </Field>
      <Field label="Observações" hint="Visível só para a equipe da clínica.">
        <Textarea value={d.notes} onChange={set("notes")} placeholder="Queixas principais, preferências, alergias informadas…" />
      </Field>
      {withConsent && (
        <label className="flex gap-3 rounded-2xl bg-white p-4 ring-1 ring-linha">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#3b2042]"
          />
          <span className="text-sm leading-relaxed text-tinta">
            O paciente autorizou o uso das fotos para análise, simulação ilustrativa e acompanhamento dentro da clínica.
          </span>
        </label>
      )}
      {erro && (
        <p className="text-sm text-[#a2384b]" role="alert">
          {erro}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        {submitLabel}
      </Button>
    </form>
  );
}
