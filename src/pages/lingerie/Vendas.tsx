import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Cabecalho, Cadastro, CampoForm, brl, dataBR, rotuloDe, useOpcoes } from "@/components/lingerie/Cadastro";
import { nomeVar, useVariacoes } from "@/components/lingerie/variacoes";
import { toast } from "sonner";

const ST = [{ value: "concluida", label: "Concluída" }, { value: "pedido", label: "Pedido" }, { value: "orcamento", label: "Orçamento" }, { value: "cancelada", label: "Cancelada" }, { value: "devolvida", label: "Devolvida" }];
const TIPOS = [{ value: "varejo", label: "Varejo" }, { value: "atacado", label: "Atacado" }];
const PAG = ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto"].map((v) => ({ value: v, label: v }));
type Item = { variacao_id: string; quantidade: number; preco: number };

export default function Vendas() {
  const { orgId } = usePermissoes();
  const { user } = useAuth();
  const qc = useQueryClient();
  const clientes = useOpcoes("clientes");
  const vendedores = useOpcoes("funcionarios");
  const { data: vars = [] } = useVariacoes();
  const [aberto, setAberto] = useState(false);
  const [cab, setCab] = useState<Record<string, any>>({});
  const [itens, setItens] = useState<Item[]>([]);
  const [salvando, setSalvando] = useState(false);
  const mapa = new Map(vars.map((v) => [v.id, v]));

  const precoDe = (id: string, tipo = cab.tipo) => { const p = mapa.get(id)?.produtos; return Number(tipo === "atacado" ? p?.preco_atacado : p?.preco_varejo) || 0; };
  const subtotal = itens.reduce((s, i) => s + i.quantidade * i.preco, 0);
  const desconto = Number(cab.desconto) || 0;
  const total = Math.max(0, subtotal - desconto);

  const abrir = () => { setCab({ tipo: "varejo", status: "concluida", forma_pagamento: "Pix", parcelas: 1 }); setItens([]); setAberto(true); };

  const salvar = async () => {
    if (itens.length === 0 || itens.some((i) => !i.variacao_id || i.quantidade <= 0)) { toast.error("Adicione itens com quantidade"); return; }
    const baixa = cab.status === "concluida" || cab.status === "pedido";
    if (baixa) for (const i of itens) { const v = mapa.get(i.variacao_id); if (v && i.quantidade > v.estoque) { toast.error(`Estoque insuficiente: ${nomeVar(v)} (saldo ${v.estoque})`); return; } }
    setSalvando(true);
    const { data: venda, error } = await supabase.from("vendas").insert({
      org_id: orgId!, user_id: user?.id, cliente_id: cab.cliente_id || null, vendedor_id: cab.vendedor_id || null, tipo: cab.tipo, status: cab.status,
      subtotal, desconto, total, forma_pagamento: cab.forma_pagamento, parcelas: Number(cab.parcelas) || 1, observacoes: cab.observacoes || null,
    }).select("id,numero").single();
    if (error || !venda) { setSalvando(false); toast.error(error?.message ?? "Erro"); return; }
    const { error: e2 } = await supabase.from("venda_itens").insert(itens.map((i) => ({
      org_id: orgId!, venda_id: venda.id, variacao_id: i.variacao_id, quantidade: i.quantidade, preco_unitario: i.preco,
      custo_unitario: Number(mapa.get(i.variacao_id)?.produtos?.custo_fabricacao) || 0, total: i.quantidade * i.preco,
    })));
    if (!e2 && baixa) {
      for (const i of itens) {
        const { error: e3 } = await supabase.from("movimentacoes_estoque").insert({ org_id: orgId!, variacao_id: i.variacao_id, tipo: "venda", quantidade: i.quantidade, motivo: `Venda #${venda.numero}`, referencia_tipo: "venda", referencia_id: venda.id });
        if (e3) toast.error("Baixa de estoque: " + e3.message);
      }
    }
    setSalvando(false);
    if (e2) { toast.error(e2.message); return; }
    toast.success(`Venda #${venda.numero} registrada`); setAberto(false);
    qc.invalidateQueries({ queryKey: ["cad", "vendas"] }); qc.invalidateQueries({ queryKey: ["variacoes"] });
  };

  return (
    <div>
      <Cabecalho titulo="Vendas" sub="Pedidos e vendas da loja"><Button onClick={abrir}><Plus className="mr-1 h-4 w-4" />Nova venda</Button></Cabecalho>
      <Cadastro semCabecalho podeEditar={false} tabela="vendas" titulo="" singular="Venda" ordem="data_venda" select="*, clientes(nome), funcionarios(nome)"
        busca={(r) => `${r.numero} ${r.clientes?.nome ?? ""}`} campos={[]}
        colunas={[
          { rotulo: "Nº", valor: (r) => `#${r.numero}` }, { rotulo: "Data", valor: (r) => dataBR(r.data_venda) },
          { rotulo: "Cliente", valor: (r) => r.clientes?.nome ?? "Balcão" }, { rotulo: "Vendedor", valor: (r) => r.funcionarios?.nome ?? "—" },
          { rotulo: "Tipo", valor: (r) => rotuloDe(TIPOS, r.tipo) }, { rotulo: "Pagamento", valor: (r) => r.forma_pagamento ?? "—" },
          { rotulo: "Total", valor: (r) => <span className="font-semibold">{brl(r.total)}</span> }, { rotulo: "Situação", valor: (r) => rotuloDe(ST, r.status) },
        ]} />
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Nova venda</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            <CampoForm c={{ nome: "cliente_id", rotulo: "Cliente", tipo: "select", opcoes: clientes }} valor={cab.cliente_id} onChange={(v) => setCab((c) => ({ ...c, cliente_id: v }))} />
            <CampoForm c={{ nome: "vendedor_id", rotulo: "Vendedor", tipo: "select", opcoes: vendedores }} valor={cab.vendedor_id} onChange={(v) => setCab((c) => ({ ...c, vendedor_id: v }))} />
            <CampoForm c={{ nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: TIPOS, obrigatorio: true }} valor={cab.tipo} onChange={(v) => { setCab((c) => ({ ...c, tipo: v })); setItens((it) => it.map((i) => ({ ...i, preco: precoDe(i.variacao_id, v) }))); }} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Itens</p>
            {itens.map((i, k) => (
              <div key={k} className="flex flex-wrap items-end gap-2">
                <select className="h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" value={i.variacao_id} onChange={(e) => setItens((it) => it.map((x, j) => j === k ? { ...x, variacao_id: e.target.value, preco: precoDe(e.target.value) } : x))}>
                  <option value="">Escolha a peça</option>
                  {vars.filter((v) => v.ativo).map((v) => <option key={v.id} value={v.id}>{nomeVar(v)} (saldo {v.estoque})</option>)}
                </select>
                <input type="number" min={1} className="h-10 w-20 rounded-md border bg-background px-2 text-sm" value={i.quantidade} onChange={(e) => setItens((it) => it.map((x, j) => j === k ? { ...x, quantidade: Number(e.target.value) } : x))} aria-label="Quantidade" />
                <input type="number" step="any" className="h-10 w-28 rounded-md border bg-background px-2 text-sm" value={i.preco} onChange={(e) => setItens((it) => it.map((x, j) => j === k ? { ...x, preco: Number(e.target.value) } : x))} aria-label="Preço" />
                <Button size="icon" variant="ghost" aria-label="Remover" onClick={() => setItens((it) => it.filter((_, j) => j !== k))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => setItens((it) => [...it, { variacao_id: "", quantidade: 1, preco: 0 }])}><Plus className="mr-1 h-3 w-3" />Adicionar peça</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <CampoForm c={{ nome: "desconto", rotulo: "Desconto (R$)", tipo: "number" }} valor={cab.desconto} onChange={(v) => setCab((c) => ({ ...c, desconto: v }))} />
            <CampoForm c={{ nome: "forma_pagamento", rotulo: "Pagamento", tipo: "select", opcoes: PAG, obrigatorio: true }} valor={cab.forma_pagamento} onChange={(v) => setCab((c) => ({ ...c, forma_pagamento: v }))} />
            <CampoForm c={{ nome: "parcelas", rotulo: "Parcelas", tipo: "number" }} valor={cab.parcelas} onChange={(v) => setCab((c) => ({ ...c, parcelas: v }))} />
            <CampoForm c={{ nome: "status", rotulo: "Situação", tipo: "select", opcoes: ST.slice(0, 3), obrigatorio: true }} valor={cab.status} onChange={(v) => setCab((c) => ({ ...c, status: v }))} />
          </div>
          <div className="rounded-lg bg-muted/60 p-3 text-right text-sm">Subtotal {brl(subtotal)} · Desconto {brl(desconto)} · <span className="text-lg font-bold text-primary">Total {brl(total)}</span></div>
          <DialogFooter><Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Registrar venda"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
