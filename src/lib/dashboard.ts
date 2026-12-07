import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, format, eachDayOfInterval, subDays } from "date-fns";

export type PeriodoPreset = "dia" | "semana" | "mes" | "7d" | "30d" | "90d" | "personalizado";
export interface Periodo { inicio: Date; fim: Date }

export function calcularPeriodo(preset: PeriodoPreset, ref: Date = new Date(), custom?: { de?: Date; ate?: Date }): Periodo {
  switch (preset) {
    case "dia": return { inicio: startOfDay(ref), fim: endOfDay(ref) };
    case "semana": return { inicio: startOfWeek(ref, { weekStartsOn: 1 }), fim: endOfWeek(ref, { weekStartsOn: 1 }) };
    case "mes": return { inicio: startOfMonth(ref), fim: endOfMonth(ref) };
    case "7d": return { inicio: startOfDay(subDays(ref, 6)), fim: endOfDay(ref) };
    case "30d": return { inicio: startOfDay(subDays(ref, 29)), fim: endOfDay(ref) };
    case "90d": return { inicio: startOfDay(subDays(ref, 89)), fim: endOfDay(ref) };
    case "personalizado": {
      const de = custom?.de ?? ref;
      const ate = custom?.ate ?? de;
      return { inicio: startOfDay(de), fim: endOfDay(ate) };
    }
  }
}

export interface VendaResumo { id: string; total: number; desconto: number; status: string; data_venda: string; vendedor_id: string | null }
export interface ItemResumo { venda_id: string; quantidade: number; preco_unitario: number; custo_unitario: number; total: number; produto: string }

/** Só vendas concluídas contam como faturamento. */
export const vendaConta = (v: VendaResumo) => v.status === "concluida";

export function faturamento(vendas: VendaResumo[], p: Periodo): number {
  return vendas
    .filter((v) => vendaConta(v) && dentro(v.data_venda, p))
    .reduce((s, v) => s + Number(v.total), 0);
}

/**
 * Lucro estimado (bruto) = receita dos itens − custo cadastrado dos itens − descontos.
 * Considera apenas custos efetivamente cadastrados (custo 0 não é inventado).
 */
export function lucroEstimado(vendas: VendaResumo[], itens: ItemResumo[], p: Periodo): number {
  const validas = new Map(vendas.filter((v) => vendaConta(v) && dentro(v.data_venda, p)).map((v) => [v.id, v]));
  let lucro = 0;
  for (const it of itens) {
    if (!validas.has(it.venda_id)) continue;
    lucro += Number(it.total) - Number(it.custo_unitario) * it.quantidade;
  }
  for (const v of validas.values()) lucro -= Number(v.desconto);
  return round2(lucro);
}

export function maisVendidos(vendas: VendaResumo[], itens: ItemResumo[], p: Periodo, limite = 5) {
  const validas = new Set(vendas.filter((v) => vendaConta(v) && dentro(v.data_venda, p)).map((v) => v.id));
  const m = new Map<string, { nome: string; quantidade: number; receita: number }>();
  for (const it of itens) {
    if (!validas.has(it.venda_id)) continue;
    const cur = m.get(it.produto) ?? { nome: it.produto, quantidade: 0, receita: 0 };
    cur.quantidade += it.quantidade; cur.receita += Number(it.total);
    m.set(it.produto, cur);
  }
  return [...m.values()].sort((a, b) => b.quantidade - a.quantidade).slice(0, limite);
}

export function rankingVendedores(vendas: VendaResumo[], nomes: Record<string, string>, p: Periodo, limite = 5) {
  const m = new Map<string, { nome: string; total: number; vendas: number }>();
  for (const v of vendas) {
    if (!vendaConta(v) || !dentro(v.data_venda, p) || !v.vendedor_id) continue;
    const cur = m.get(v.vendedor_id) ?? { nome: nomes[v.vendedor_id] ?? "—", total: 0, vendas: 0 };
    cur.total += Number(v.total); cur.vendas += 1;
    m.set(v.vendedor_id, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, limite);
}

export function serieDiaria(vendas: VendaResumo[], p: Periodo) {
  const dias = eachDayOfInterval({ start: p.inicio, end: p.fim }).slice(0, 92);
  const mapa = new Map(dias.map((d) => [format(d, "yyyy-MM-dd"), 0]));
  for (const v of vendas) {
    if (!vendaConta(v) || !dentro(v.data_venda, p)) continue;
    const k = format(new Date(v.data_venda), "yyyy-MM-dd");
    if (mapa.has(k)) mapa.set(k, (mapa.get(k) ?? 0) + Number(v.total));
  }
  return [...mapa.entries()].map(([dia, valor]) => ({ dia: format(new Date(dia + "T12:00:00"), "dd/MM"), valor: round2(valor) }));
}

/** Estoque baixo: só itens com mínimo definido (> 0) e saldo menor ou igual ao mínimo. */
export const estoqueBaixo = (estoque: number, minimo: number) => minimo > 0 && estoque <= minimo;

export const dentro = (iso: string, p: Periodo) => { const d = new Date(iso); return d >= p.inicio && d <= p.fim; };
const round2 = (n: number) => Math.round(n * 100) / 100;

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
