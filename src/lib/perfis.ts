import type { LucideIcon } from "lucide-react";
import { Home, Users, Package, Boxes, Factory, IdCard, ShoppingBag, HeartHandshake, Wallet, BarChart3, Sparkles, Bot } from "lucide-react";

export type Perfil = "administrador" | "gerente" | "vendedor" | "producao" | "estoquista" | "financeiro";

export const PERFIS: { value: Perfil; label: string; descricao: string }[] = [
  { value: "administrador", label: "Administrador", descricao: "Acesso total" },
  { value: "gerente", label: "Gerente", descricao: "Produção, funcionários, vendas, estoque e relatórios" },
  { value: "vendedor", label: "Vendedor", descricao: "Clientes, pedidos e vendas próprias" },
  { value: "producao", label: "Produção", descricao: "Ordens de produção e produtividade" },
  { value: "estoquista", label: "Estoquista", descricao: "Movimentações e inventário" },
  { value: "financeiro", label: "Financeiro", descricao: "Contas e relatórios financeiros" },
];
export const labelPerfil = (p?: string | null) => PERFIS.find((x) => x.value === p)?.label ?? "Sem perfil";

export interface ItemMenu { titulo: string; rota: string; icone: LucideIcon; areas: string[]; fase?: number; externo?: boolean }

/** Itens com "fase" ainda não foram construídos e aparecem desabilitados. */
export const MENU: ItemMenu[] = [
  { titulo: "Dashboard", rota: "/dashboard", icone: Home, areas: [] },
  { titulo: "Produtos", rota: "/products", icone: Package, areas: ["produtos_ler"] },
  { titulo: "Estoque", rota: "/estoque", icone: Boxes, areas: ["estoque"] },
  { titulo: "Produção", rota: "/producao", icone: Factory, areas: ["producao"] },
  { titulo: "Funcionários", rota: "/funcionarios", icone: IdCard, areas: ["funcionarios_ler"] },
  { titulo: "Clientes", rota: "/clientes", icone: HeartHandshake, areas: ["clientes_ler"] },
  { titulo: "Vendas", rota: "/vendas", icone: ShoppingBag, areas: ["vendas", "vendas_todas"] },
  { titulo: "Financeiro", rota: "/financeiro", icone: Wallet, areas: ["financeiro"] },
  { titulo: "Relatórios", rota: "/relatorios", icone: BarChart3, areas: ["relatorios"] },
  { titulo: "Nina IA", rota: "/nina", icone: Sparkles, areas: ["nina"] },
  { titulo: "Maria (IA)", rota: "https://maria-fs-intimos.vercel.app", icone: Bot, areas: [], externo: true },
  { titulo: "Usuários", rota: "/usuarios", icone: Users, areas: ["usuarios"] },
];
