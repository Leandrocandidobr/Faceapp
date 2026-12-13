"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { db } from "@/lib/db";
import { uid } from "@/lib/format";
import { PatientForm } from "@/components/PatientForm";
import { PageHeader } from "@/components/ui";

export default function NovoPaciente() {
  const router = useRouter();
  const voltarPara = useSearchParams().get("voltar");
  return (
    <div className="max-w-xl">
      <PageHeader title="Novo paciente" subtitle="Os dados ficam na ficha da clínica." back={true} />
      <PatientForm
        withConsent
        submitLabel="Salvar paciente"
        onSubmit={async (d, consent) => {
          const id = uid();
          const now = new Date().toISOString();
          await db.patients.add({ id, ...d, createdAt: now, consentAt: consent ? now : undefined });
          router.replace(voltarPara === "analise" ? `/analise/?paciente=${id}` : `/pacientes/ficha/?id=${id}`);
        }}
      />
    </div>
  );
}
