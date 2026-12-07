import { describe, it, expect } from "vitest";
import { calcularPeriodo, faturamento, lucroEstimado, estoqueBaixo, type VendaResumo, type ItemResumo } from "@/lib/dashboard";

const p = calcularPeriodo("mes", new Date("2026-11-15T12:00:00"));
const vendas: VendaResumo[] = [
  { id: "a", total: 100, desconto: 10, status: "concluida", data_venda: "2026-11-10T12:00:00", vendedor_id: null },
  { id: "b", total: 500, desconto: 0, status: "orcamento", data_venda: "2026-11-10T12:00:00", vendedor_id: null },
  { id: "c", total: 80, desconto: 0, status: "cancelada", data_venda: "2026-11-11T12:00:00", vendedor_id: null },
];
const itens: ItemResumo[] = [
  { venda_id: "a", quantidade: 2, preco_unitario: 55, custo_unitario: 20, total: 110, produto: "X" },
  { venda_id: "b", quantidade: 10, preco_unitario: 50, custo_unitario: 20, total: 500, produto: "X" },
];

describe("indicadores", () => {
  it("faturamento só conta vendas concluídas", () => {
    expect(faturamento(vendas, p)).toBe(100);
  });
  it("lucro = itens − custos cadastrados − descontos", () => {
    expect(lucroEstimado(vendas, itens, p)).toBe(110 - 40 - 10);
  });
  it("estoque baixo exige mínimo definido", () => {
    expect(estoqueBaixo(3, 5)).toBe(true);
    expect(estoqueBaixo(0, 0)).toBe(false);
    expect(estoqueBaixo(6, 5)).toBe(false);
  });
});
