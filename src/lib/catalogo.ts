import type { Database } from "@/integrations/supabase/types";

export type CategoriaCatalogo = Database["public"]["Tables"]["product_categories"]["Row"];
export type VariacaoCatalogo = Database["public"]["Tables"]["product_variants"]["Row"];
export type ProdutoBase = Database["public"]["Tables"]["products"]["Row"];

export interface ProdutoCatalogo extends ProdutoBase {
  product_categories: Pick<CategoriaCatalogo, "nome" | "slug"> | null;
  product_variants: VariacaoCatalogo[];
  foto_signed_url?: string | null;
}

export const brlCatalogo = (valor: number | null | undefined) =>
  (Number(valor) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const estoqueTotal = (variacoes: Pick<VariacaoCatalogo, "estoque">[]) =>
  variacoes.reduce((total, variacao) => total + variacao.estoque, 0);

/** Regra da FS Íntimos: o limite também dispara o alerta. */
export const estoqueBaixoCatalogo = (estoque: number, estoqueMinimo: number) =>
  estoque <= estoqueMinimo;

export const nomeVariacaoCatalogo = (
  variacao?: Pick<VariacaoCatalogo, "cor" | "tamanho"> | null,
) => variacao ? `${variacao.cor} · ${variacao.tamanho}` : "Variação não encontrada";

export const fotoExterna = (foto?: string | null) => /^https?:\/\//i.test(foto ?? "");

export function slugCatalogo(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
