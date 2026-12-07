import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Cabecalho, CampoForm, useOpcoes } from "@/components/lingerie/Cadastro";
import { nomeVar, useVariacoes } from "@/components/lingerie/variacoes";
import { toast } from "sonner";

const TIPOS = [{ value: "entrada", label: "Entrada" }, { value: "saida", label: "Saída" }, { value: "devolucao", label: "Devolução" }, { value: "ajuste", label: "Ajuste (+/-)" }];

export default function Estoque() {
  const { orgId, pode } = usePermissoes();
  const ed = pode("estoque");
  const qc = useQueryClient();
  const { data: vars = [], isLoading } = useVariacoes();
  const produtos = useOpcoes("produtos"); const cores = useOpcoes("cores"); const tamanhos = useOpcoes("tamanhos");
  const [nova, setNova] = useState<Record<string, any> | null>(null);
  const [mov, setMov] = useState<Record<string, any> | null>(null);
  const [filtro, setFiltro] = useState("");

  const movs = useQuery({
    queryKey: ["movs", orgId], enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase.from("movimentacoes_estoque").select("id,tipo,quantidade,saldo_apos,motivo,created_at,variacao_id").eq("org_id", orgId!).not("variacao_id", "is", null).order("created_at", { ascending: false }).limit(200);
      if (error) throw error; return data;
    },
  });
  useEffect(() => {
    if (!orgId) return;
    const ch = supabase.channel(`est-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "produto_variacoes", filter: `org_id=eq.${orgId}` }, () => qc.invalidateQueries({ queryKey: ["variacoes"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "movimentacoes_estoque", filter: `org_id=eq.${orgId}` }, () => qc.invalidateQueries({ queryKey: ["movs"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [orgId, qc]);

  const criar = async () => {
    if (!nova?.produto_id || !nova?.cor_id || !nova?.tamanho_id) { toast.error("Escolha produto, cor e tamanho"); return; }
    const { error } = await supabase.from("produto_variacoes").insert({ org_id: orgId!, produto_id: nova.produto_id, cor_id: nova.cor_id, tamanho_id: nova.tamanho_id, estoque_minimo: Number(nova.estoque_minimo) || 0, sku: nova.sku || null });
    if (error) { toast.error(error.code === "23505" ? "Essa combinação já existe" : error.message); return; }
    toast.success("Variação criada"); setNova(null); qc.invalidateQueries({ queryKey: ["variacoes"] });
  };
  const movimentar = async () => {
    const q = Number(mov?.quantidade);
    if (!q) { toast.error("Informe a quantidade"); return; }
    const { error } = await supabase.from("movimentacoes_estoque").insert({ org_id: orgId!, variacao_id: mov!.variacao_id, tipo: mov!.tipo, quantidade: q, motivo: mov!.motivo || null });
    if (error) { toast.error(error.message); return; }
    toast.success("Movimentação registrada"); setMov(null);
    qc.invalidateQueries({ queryKey: ["variacoes"] }); qc.invalidateQueries({ queryKey: ["movs"] });
  };

  const mapa = new Map(vars.map((v) => [v.id, v]));
  const lista = vars.filter((v) => nomeVar(v).toLowerCase().includes(filtro.toLowerCase()));

  return (
    <div>
      <Cabecalho titulo="Estoque" sub="Saldo por produto, cor e tamanho">
        {ed && <Button variant="outline" onClick={() => setNova({})}><Plus className="mr-1 h-4 w-4" />Nova variação</Button>}
      </Cabecalho>
      <Tabs defaultValue="saldo">
        <TabsList className="mb-4"><TabsTrigger value="saldo">Saldos</TabsTrigger><TabsTrigger value="hist">Histórico</TabsTrigger></TabsList>
        <TabsContent value="saldo">
          <Input className="mb-3 max-w-sm" placeholder="Buscar..." value={filtro} onChange={(e) => setFiltro(e.target.value)} />
          <Card className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Produto</th><th className="px-4 py-3">Cor</th><th className="px-4 py-3">Tamanho</th><th className="px-4 py-3">Saldo</th><th className="px-4 py-3">Mínimo</th><th /></tr></thead>
            <tbody>
              {isLoading ? <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Carregando...</td></tr>
                : lista.length === 0 ? <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Nenhuma variação. Cadastre produtos, cores e tamanhos e crie uma variação.</td></tr>
                : lista.map((v) => (
                  <tr key={v.id} className="border-t">
                    <td className="px-4 py-3 font-medium">{v.produtos?.nome}</td><td className="px-4 py-3">{v.cores?.nome}</td><td className="px-4 py-3">{v.tamanhos?.nome}</td>
                    <td className={`px-4 py-3 font-semibold ${v.estoque <= v.estoque_minimo ? "text-destructive" : ""}`}>{v.estoque}</td><td className="px-4 py-3">{v.estoque_minimo}</td>
                    <td className="px-2 text-right">{ed && <Button size="sm" variant="outline" onClick={() => setMov({ variacao_id: v.id, tipo: "entrada" })}><ArrowDownUp className="mr-1 h-3 w-3" />Movimentar</Button>}</td>
                  </tr>))}
            </tbody></table></Card>
        </TabsContent>
        <TabsContent value="hist">
          <Card className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Data</th><th className="px-4 py-3">Item</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Qtd.</th><th className="px-4 py-3">Saldo após</th><th className="px-4 py-3">Motivo</th></tr></thead>
            <tbody>{(movs.data ?? []).length === 0 ? <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Sem movimentações.</td></tr> : movs.data!.map((m) => (
              <tr key={m.id} className="border-t"><td className="px-4 py-3">{new Date(m.created_at).toLocaleString("pt-BR")}</td><td className="px-4 py-3">{nomeVar(mapa.get(m.variacao_id!))}</td>
                <td className="px-4 py-3 capitalize">{m.tipo}</td><td className="px-4 py-3">{m.quantidade}</td><td className="px-4 py-3">{m.saldo_apos}</td><td className="px-4 py-3">{m.motivo ?? "—"}</td></tr>))}</tbody>
          </table></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!nova} onOpenChange={(o) => !o && setNova(null)}>
        <DialogContent><DialogHeader><DialogTitle>Nova variação</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {[{ nome: "produto_id", rotulo: "Produto", opcoes: produtos }, { nome: "cor_id", rotulo: "Cor", opcoes: cores }, { nome: "tamanho_id", rotulo: "Tamanho", opcoes: tamanhos }].map((c) =>
              <CampoForm key={c.nome} c={{ ...c, tipo: "select" }} valor={nova?.[c.nome]} onChange={(v) => setNova((f) => ({ ...f, [c.nome]: v }))} />)}
            <CampoForm c={{ nome: "estoque_minimo", rotulo: "Estoque mínimo", tipo: "number" }} valor={nova?.estoque_minimo} onChange={(v) => setNova((f) => ({ ...f, estoque_minimo: v }))} />
            <CampoForm c={{ nome: "sku", rotulo: "SKU da variação" }} valor={nova?.sku} onChange={(v) => setNova((f) => ({ ...f, sku: v }))} />
          </div>
          <DialogFooter><Button onClick={criar}>Criar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!mov} onOpenChange={(o) => !o && setMov(null)}>
        <DialogContent><DialogHeader><DialogTitle>Movimentar: {nomeVar(mapa.get(mov?.variacao_id))}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoForm c={{ nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: TIPOS, obrigatorio: true }} valor={mov?.tipo} onChange={(v) => setMov((f) => ({ ...f, tipo: v }))} />
            <CampoForm c={{ nome: "quantidade", rotulo: "Quantidade", tipo: "number" }} valor={mov?.quantidade} onChange={(v) => setMov((f) => ({ ...f, quantidade: v }))} />
            <div className="sm:col-span-2"><CampoForm c={{ nome: "motivo", rotulo: "Motivo" }} valor={mov?.motivo} onChange={(v) => setMov((f) => ({ ...f, motivo: v }))} /></div>
          </div>
          <DialogFooter><Button onClick={movimentar}>Registrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
