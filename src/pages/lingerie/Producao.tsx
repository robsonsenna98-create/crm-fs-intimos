import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { Button } from "@/components/ui/button";
import { Cadastro, dataBR, rotuloDe, useOpcoes } from "@/components/lingerie/Cadastro";
import { nomeVar, useVariacoes } from "@/components/lingerie/variacoes";
import { toast } from "sonner";

const ST = [{ value: "pendente", label: "Pendente" }, { value: "em_producao", label: "Em produção" }, { value: "em_revisao", label: "Em revisão" }, { value: "finalizada", label: "Finalizada" }, { value: "cancelada", label: "Cancelada" }];

export default function Producao() {
  const { orgId } = usePermissoes();
  const qc = useQueryClient();
  const produtos = useOpcoes("produtos");
  const funcs = useOpcoes("funcionarios");
  const { data: vars = [] } = useVariacoes();
  const optVars = vars.map((v) => ({ value: v.id, label: nomeVar(v) }));
  const recarregar = () => qc.invalidateQueries({ queryKey: ["cad", "ordens_producao"] });

  const iniciar = async (r: any) => {
    const { error } = await supabase.from("ordens_producao").update({ status: "em_producao", data_inicio: r.data_inicio ?? new Date().toISOString().slice(0, 10) }).eq("id", r.id);
    if (error) toast.error(error.message); else recarregar();
  };
  const finalizar = async (r: any) => {
    const txt = prompt(`Quantas peças boas foram produzidas na OP #${r.numero}?`, String(r.quantidade_planejada));
    if (txt == null) return;
    const qtd = parseInt(txt); if (!(qtd >= 0)) { toast.error("Quantidade inválida"); return; }
    const perdas = Math.max(0, r.quantidade_planejada - qtd);
    if (r.variacao_id && qtd > 0 && !r.entrada_estoque_em) {
      const { error } = await supabase.from("movimentacoes_estoque").insert({ org_id: orgId!, variacao_id: r.variacao_id, tipo: "producao", quantidade: qtd, motivo: `OP #${r.numero}`, referencia_tipo: "ordem_producao", referencia_id: r.id });
      if (error) { toast.error(error.message); return; }
    }
    const agora = new Date().toISOString();
    const { error } = await supabase.from("ordens_producao").update({ status: "finalizada", quantidade_produzida: qtd, perdas, data_finalizacao: agora, entrada_estoque_em: r.variacao_id && qtd > 0 ? agora : null }).eq("id", r.id);
    if (error) toast.error(error.message); else { toast.success(r.variacao_id ? "OP finalizada e peças lançadas no estoque" : "OP finalizada (sem variação, estoque não alterado)"); recarregar(); qc.invalidateQueries({ queryKey: ["variacoes"] }); }
  };

  return <Cadastro tabela="ordens_producao" titulo="Produção" sub="Ordens de produção da fábrica" singular="Ordem de produção"
    select="*, produtos(nome), funcionarios(nome)"
    campos={[
      { nome: "produto_id", rotulo: "Produto", tipo: "select", opcoes: produtos, obrigatorio: true },
      { nome: "variacao_id", rotulo: "Cor/tamanho (entra no estoque)", tipo: "select", opcoes: optVars },
      { nome: "quantidade_planejada", rotulo: "Quantidade planejada", tipo: "number", obrigatorio: true },
      { nome: "responsavel_id", rotulo: "Responsável", tipo: "select", opcoes: funcs },
      { nome: "data_inicio", rotulo: "Início", tipo: "date" }, { nome: "data_prevista", rotulo: "Previsão", tipo: "date" },
      { nome: "status", rotulo: "Situação", tipo: "select", opcoes: ST.filter((s) => s.value !== "finalizada"), obrigatorio: true },
      { nome: "observacoes", rotulo: "Observações", tipo: "textarea" },
    ]}
    colunas={[
      { rotulo: "OP", valor: (r) => `#${r.numero}` }, { rotulo: "Produto", valor: (r) => <span className="font-medium">{r.produtos?.nome}</span> },
      { rotulo: "Planejado", valor: (r) => r.quantidade_planejada }, { rotulo: "Produzido", valor: (r) => r.quantidade_produzida ?? 0 },
      { rotulo: "Responsável", valor: (r) => r.funcionarios?.nome ?? "—" }, { rotulo: "Previsão", valor: (r) => dataBR(r.data_prevista) },
      { rotulo: "Situação", valor: (r) => rotuloDe(ST, r.status) },
    ]}
    extras={(r) => <>
      {r.status === "pendente" && <Button size="sm" variant="outline" className="mr-1" onClick={() => iniciar(r)}><Play className="mr-1 h-3 w-3" />Iniciar</Button>}
      {["em_producao", "em_revisao"].includes(r.status) && <Button size="sm" className="mr-1" onClick={() => finalizar(r)}><CheckCircle2 className="mr-1 h-3 w-3" />Finalizar</Button>}
    </>} />;
}
