import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Cabecalho, brl } from "@/components/lingerie/Cadastro";

const d = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

export function useResumo(ini: string, fim: string) {
  const { orgId } = usePermissoes();
  return useQuery({
    queryKey: ["resumo", orgId, ini, fim], enabled: !!orgId,
    queryFn: async () => {
      const [v, it, cp, op] = await Promise.all([
        supabase.from("vendas").select("total,desconto").eq("org_id", orgId!).eq("status", "concluida").gte("data_venda", ini).lte("data_venda", fim + "T23:59:59"),
        supabase.from("venda_itens").select("quantidade,total,custo_unitario, produto_variacoes(produtos(nome)), vendas!inner(status,data_venda)").eq("org_id", orgId!).eq("vendas.status", "concluida").gte("vendas.data_venda", ini).lte("vendas.data_venda", fim + "T23:59:59"),
        supabase.from("contas_pagar").select("valor,categoria").eq("org_id", orgId!).eq("status", "paga").gte("pago_em", ini).lte("pago_em", fim),
        supabase.from("ordens_producao").select("quantidade_produzida,perdas").eq("org_id", orgId!).eq("status", "finalizada").gte("data_finalizacao", ini).lte("data_finalizacao", fim + "T23:59:59"),
      ]);
      const faturamento = (v.data ?? []).reduce((s, x) => s + Number(x.total), 0);
      const nVendas = v.data?.length ?? 0;
      const custoPecas = (it.data ?? []).reduce((s, x: any) => s + Number(x.custo_unitario) * x.quantidade, 0);
      const despesas = (cp.data ?? []).reduce((s, x) => s + Number(x.valor), 0);
      const prod = (op.data ?? []).reduce((s, x) => s + (x.quantidade_produzida ?? 0), 0);
      const perdas = (op.data ?? []).reduce((s, x) => s + (x.perdas ?? 0), 0);
      const top = new Map<string, { q: number; t: number }>();
      (it.data ?? []).forEach((x: any) => { const n = x.produto_variacoes?.produtos?.nome ?? "?"; const a = top.get(n) ?? { q: 0, t: 0 }; a.q += x.quantidade; a.t += Number(x.total); top.set(n, a); });
      const desp = new Map<string, number>(); (cp.data ?? []).forEach((x) => desp.set(x.categoria ?? "outros", (desp.get(x.categoria ?? "outros") ?? 0) + Number(x.valor)));
      return { faturamento, nVendas, ticket: nVendas ? faturamento / nVendas : 0, custoPecas, despesas, lucro: faturamento - custoPecas - despesas, prod, perdas,
        top: [...top].sort((a, b) => b[1].q - a[1].q).slice(0, 10), desp: [...desp].sort((a, b) => b[1] - a[1]) };
    },
  });
}

export default function Relatorios() {
  const [ini, setIni] = useState(d(30)); const [fim, setFim] = useState(d(0));
  const { data: r, isLoading } = useResumo(ini, fim);
  const kpi = (t: string, v: string, destaque = false) => <Card className="p-4"><p className="text-xs text-muted-foreground">{t}</p><p className={`text-xl font-bold ${destaque ? "text-primary" : ""}`}>{v}</p></Card>;
  return (
    <div>
      <Cabecalho titulo="Relatórios" sub="Lucro real calculado com custos cadastrados">
        <div className="flex items-end gap-2"><div><Label className="text-xs">De</Label><Input type="date" value={ini} onChange={(e) => setIni(e.target.value)} /></div><div><Label className="text-xs">Até</Label><Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></div></div>
      </Cabecalho>
      {isLoading || !r ? <p className="text-muted-foreground">Carregando...</p> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpi("Faturamento", brl(r.faturamento))}{kpi("Vendas concluídas", String(r.nVendas))}{kpi("Ticket médio", brl(r.ticket))}{kpi("Lucro real", brl(r.lucro), true)}
          {kpi("Custo das peças vendidas", brl(r.custoPecas))}{kpi("Despesas pagas", brl(r.despesas))}{kpi("Peças produzidas", String(r.prod))}{kpi("Perdas na produção", String(r.perdas))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="p-4"><h2 className="mb-3 font-semibold">Produtos mais vendidos</h2>
            {r.top.length === 0 ? <p className="text-sm text-muted-foreground">Sem vendas no período.</p> : r.top.map(([n, x]) => <div key={n} className="flex justify-between border-t py-2 text-sm"><span>{n}</span><span>{x.q} pç · {brl(x.t)}</span></div>)}</Card>
          <Card className="p-4"><h2 className="mb-3 font-semibold">Despesas por categoria</h2>
            {r.desp.length === 0 ? <p className="text-sm text-muted-foreground">Sem despesas pagas no período.</p> : r.desp.map(([n, v]) => <div key={n} className="flex justify-between border-t py-2 text-sm"><span className="capitalize">{n.replace("_", " ")}</span><span>{brl(v)}</span></div>)}</Card>
        </div>
      </>}
    </div>
  );
}
