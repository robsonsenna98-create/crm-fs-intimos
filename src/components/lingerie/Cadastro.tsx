import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export type Opcao = { value: string; label: string };
export interface Campo {
  nome: string; rotulo: string; tipo?: "text" | "number" | "date" | "select" | "textarea";
  opcoes?: Opcao[]; obrigatorio?: boolean; padrao?: string | number;
}
export interface Coluna { rotulo: string; valor: (r: any) => React.ReactNode }

export const brl = (v: number | null | undefined) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBR = (d?: string | null) => (d ? new Date(d.length === 10 ? d + "T12:00" : d).toLocaleDateString("pt-BR") : "—");
export const rotuloDe = (ops: Opcao[], v: string) => ops.find((o) => o.value === v)?.label ?? v ?? "—";

export function CampoForm({ c, valor, onChange }: { c: Campo; valor: any; onChange: (v: any) => void }) {
  const cls = "h-10 w-full rounded-md border bg-background px-3 text-sm";
  return (
    <div className="space-y-1.5">
      <Label>{c.rotulo}{c.obrigatorio && " *"}</Label>
      {c.tipo === "select" ? (
        <select className={cls} value={valor ?? ""} onChange={(e) => onChange(e.target.value)}>
          {!c.obrigatorio && <option value="">—</option>}
          {c.opcoes?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : c.tipo === "textarea" ? (
        <textarea className="min-h-20 w-full rounded-md border bg-background p-3 text-sm" value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input type={c.tipo ?? "text"} step="any" value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

export function Cabecalho({ titulo, sub, children }: { titulo: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-2xl font-bold">{titulo}</h1>{sub && <p className="text-sm text-muted-foreground">{sub}</p>}</div>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

interface Props {
  tabela: string; titulo: string; singular: string; sub?: string;
  select?: string; ordem?: string; campos: Campo[]; colunas: Coluna[];
  podeEditar?: boolean; busca?: (r: any) => string; extras?: (r: any) => React.ReactNode;
  semCabecalho?: boolean;
}

export function Cadastro({ tabela, titulo, singular, sub, select = "*", ordem = "created_at", campos, colunas, podeEditar = true, busca, extras, semCabecalho }: Props) {
  const { orgId } = usePermissoes();
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [filtro, setFiltro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const chave = ["cad", tabela, orgId];

  const { data = [], isLoading } = useQuery({
    queryKey: chave, enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await (supabase.from(tabela as any) as any).select(select).eq("org_id", orgId).order(ordem, { ascending: false }).limit(1000);
      if (error) throw error; return data as any[];
    },
  });

  useEffect(() => {
    if (!orgId) return;
    const ch = supabase.channel(`cad-${tabela}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: `org_id=eq.${orgId}` }, () => qc.invalidateQueries({ queryKey: chave }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, tabela]);

  const abrir = (r?: any) => {
    setEdit(r ?? null);
    const f: Record<string, any> = {};
    campos.forEach((c) => { f[c.nome] = r ? r[c.nome] ?? "" : c.padrao ?? (c.tipo === "select" && c.obrigatorio ? c.opcoes?.[0]?.value : ""); });
    setForm(f); setAberto(true);
  };

  const salvar = async () => {
    for (const c of campos) if (c.obrigatorio && (form[c.nome] === "" || form[c.nome] == null)) { toast.error(`Preencha ${c.rotulo}`); return; }
    const p: Record<string, any> = {};
    campos.forEach((c) => {
      const v = form[c.nome];
      p[c.nome] = v === "" || v == null ? null : c.tipo === "number" ? Number(v) : v;
    });
    setSalvando(true);
    const q = supabase.from(tabela as any) as any;
    const { error } = edit ? await q.update(p).eq("id", edit.id) : await q.insert({ ...p, org_id: orgId });
    setSalvando(false);
    if (error) { toast.error("Não foi possível salvar: " + error.message); return; }
    toast.success(edit ? "Alterações salvas" : `${singular} cadastrado(a)`);
    setAberto(false); qc.invalidateQueries({ queryKey: chave });
  };

  const lista = busca && filtro ? data.filter((r) => busca(r).toLowerCase().includes(filtro.toLowerCase())) : data;

  return (
    <div>
      {!semCabecalho && <Cabecalho titulo={titulo} sub={sub}>{podeEditar && <Button onClick={() => abrir()}><Plus className="mr-1 h-4 w-4" />Novo(a) {singular.toLowerCase()}</Button>}</Cabecalho>}
      {semCabecalho && podeEditar && <div className="mb-3 flex justify-end"><Button onClick={() => abrir()}><Plus className="mr-1 h-4 w-4" />Novo(a) {singular.toLowerCase()}</Button></div>}
      {busca && <Input className="mb-3 max-w-sm" placeholder="Buscar..." value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground">
            <tr>{colunas.map((c) => <th key={c.rotulo} className="px-4 py-3 font-medium">{c.rotulo}</th>)}<th /></tr>
          </thead>
          <tbody>
            {isLoading ? <tr><td className="px-4 py-8 text-center text-muted-foreground" colSpan={99}>Carregando...</td></tr>
              : lista.length === 0 ? <tr><td className="px-4 py-8 text-center text-muted-foreground" colSpan={99}>Nenhum registro ainda.</td></tr>
              : lista.map((r) => (
                <tr key={r.id} className="border-t hover:bg-muted/30">
                  {colunas.map((c) => <td key={c.rotulo} className="px-4 py-3">{c.valor(r)}</td>)}
                  <td className="whitespace-nowrap px-2 py-2 text-right">
                    {extras?.(r)}
                    {podeEditar && <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => abrir(r)}><Pencil className="h-4 w-4" /></Button>}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Card>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{edit ? `Editar ${singular.toLowerCase()}` : `Novo(a) ${singular.toLowerCase()}`}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {campos.map((c) => <div key={c.nome} className={c.tipo === "textarea" ? "sm:col-span-2" : ""}><CampoForm c={c} valor={form[c.nome]} onChange={(v) => setForm((f) => ({ ...f, [c.nome]: v }))} /></div>)}
          </div>
          <DialogFooter><Button onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Lista simples de opções vindas de uma tabela da empresa. */
export function useOpcoes(tabela: string, rotulo = "nome", extra?: (q: any) => any) {
  const { orgId } = usePermissoes();
  return useQuery({
    queryKey: ["opcoes", tabela, orgId], enabled: !!orgId,
    queryFn: async () => {
      let q = (supabase.from(tabela as any) as any).select(`id,${rotulo}`).eq("org_id", orgId).order(rotulo);
      if (extra) q = extra(q);
      const { data, error } = await q; if (error) throw error;
      return (data as any[]).map((r) => ({ value: r.id, label: r[rotulo] })) as Opcao[];
    },
  }).data ?? [];
}
