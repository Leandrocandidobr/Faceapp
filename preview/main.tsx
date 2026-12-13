import "@fontsource-variable/figtree";
import { Suspense, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { useLoc } from "./shims/router";
import { AppShell } from "@/components/AppShell";
import Login from "@/app/login/page";
import Inicio from "@/app/(app)/page";
import Pacientes from "@/app/(app)/pacientes/page";
import NovoPaciente from "@/app/(app)/pacientes/novo/page";
import Ficha from "@/app/(app)/pacientes/ficha/page";
import Analise from "@/app/(app)/analise/page";
import Agenda from "@/app/(app)/agenda/page";
import Propostas from "@/app/(app)/propostas/page";
import EditarProposta from "@/app/(app)/propostas/editar/page";
import Planos from "@/app/(app)/planos/page";
import Mais from "@/app/(app)/mais/page";

const ROUTES: Record<string, ComponentType> = {
  "/": Inicio,
  "/pacientes/": Pacientes,
  "/pacientes/novo/": NovoPaciente,
  "/pacientes/ficha/": Ficha,
  "/analise/": Analise,
  "/agenda/": Agenda,
  "/propostas/": Propostas,
  "/propostas/editar/": EditarProposta,
  "/planos/": Planos,
  "/mais/": Mais,
};

function App() {
  const { path, search } = useLoc();
  if (path === "/login/") return <Login />;
  const Page = ROUTES[path] ?? Inicio;
  return (
    <AppShell>
      <Suspense fallback={null}>
        <Page key={path + "?" + search} />
      </Suspense>
    </AppShell>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
