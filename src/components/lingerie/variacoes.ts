import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";

export interface Variacao { id: string; estoque: number; estoque_minimo: number; sku: string | null; ativo: boolean; produto_id: string;
  produtos: { nome: string; sku: string; preco_varejo: number; preco_atacado: number; custo_fabricacao: number } | null; cores: { nome: string } | null; tamanhos: { nome: string } | null }
export const nomeVar = (v?: Variacao | null) => v ? `${v.produtos?.nome ?? ""} · ${v.cores?.nome ?? ""} · ${v.tamanhos?.nome ?? ""}` : "—";

export function useVariacoes() {
  const { orgId } = usePermissoes();
  return useQuery({
    queryKey: ["variacoes", orgId], enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase.from("produto_variacoes")
        .select("id,estoque,estoque_minimo,sku,ativo,produto_id, produtos(nome,sku,preco_varejo,preco_atacado,custo_fabricacao), cores(nome), tamanhos(nome)")
        .eq("org_id", orgId!).order("created_at");
      if (error) throw error; return data as unknown as Variacao[];
    },
  });
}
