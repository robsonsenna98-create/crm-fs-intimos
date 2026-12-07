import { describe, expect, it } from "vitest";
import { estoqueBaixoCatalogo, estoqueTotal, slugCatalogo } from "@/lib/catalogo";

describe("catálogo FS Íntimos", () => {
  it("alerta quando o estoque é igual ao mínimo", () => {
    expect(estoqueBaixoCatalogo(5, 5)).toBe(true);
  });

  it("não alerta quando o estoque supera o mínimo", () => {
    expect(estoqueBaixoCatalogo(6, 5)).toBe(false);
  });

  it("soma o estoque de todas as variações", () => {
    expect(estoqueTotal([{ estoque: 5 }, { estoque: 5 }, { estoque: 5 }])).toBe(15);
  });

  it("gera slugs de categorias sem acentos", () => {
    expect(slugCatalogo("Acessórios Íntimos")).toBe("acessorios-intimos");
  });
});
