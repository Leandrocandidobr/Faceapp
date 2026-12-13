// Tabela HIPOTÉTICA de validação comercial (documento conceitual de 01/11/2026).
// Ajuste valores e limites depois de medir o custo real por análise.
export type PlanId = "essencial" | "profissional" | "clinica";

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  analyses: number;
  professionals: number;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "essencial",
    name: "Essencial",
    price: 149,
    analyses: 20,
    professionals: 1,
    features: [
      "20 análises por mês",
      "1 profissional",
      "Pacientes e histórico",
      "Simulação ilustrativa",
      "Agenda e propostas básicas",
    ],
  },
  {
    id: "profissional",
    name: "Profissional",
    price: 279,
    analyses: 80,
    professionals: 3,
    highlight: true,
    features: [
      "80 análises por mês",
      "Até 3 profissionais",
      "Agenda e propostas completas",
      "Evolução com antes e depois",
      "Relatórios básicos",
      "Suporte prioritário",
    ],
  },
  {
    id: "clinica",
    name: "Clínica",
    price: 499,
    analyses: 200,
    professionals: 8,
    features: [
      "200 análises por mês",
      "Até 8 profissionais",
      "Relatórios avançados e equipe",
      "Integração com scanner 3D (futuro)",
      "Suporte prioritário",
    ],
  },
];

export const planById = (id: PlanId) => PLANS.find((p) => p.id === id) ?? PLANS[1];
