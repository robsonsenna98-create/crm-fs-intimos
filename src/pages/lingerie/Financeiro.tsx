import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Cabecalho, Cadastro, brl, dataBR, rotuloDe, useOpcoes } from "@/components/lingerie/Cadastro";
import { toast } from "sonner";

const CATS = ["materia_prima","folha_pagamento","comissao","aluguel","energia","impostos","marketing","manutencao","producao","outros"].map((v) => ({ value: v, label: v.replace("_", " ").replace(/^./, (c) => c.toUpperCase()) }));
const TIPO = [{ value: "fixa", label: "Fixa" }, { value: "variavel", label: "Variável" }];
const STP = [{ value: "aberta", label: "Em aberto" }, { value: "paga", label: "Paga" }, { value: "cancelada", label: "Cancelada" }];
const STR = [{ value: "aberta", label: "Em aberto" }, { value: "recebida", label: "Recebida" }, { value: "cancelada", label: "Cancelada" }];
const hoje = () => new Date().toISOString().slice(0, 10);

export default function Financeiro() {
  const qc = useQueryClient();
  const clientes = useOpcoes("clientes");
  const baixar = async (tabela: string, id: string, campo: string, status: string) => {
    const { error } = await (supabase.from(tabela as any) as any).update({ status, [campo]: hoje() }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Baixa registrada"); qc.invalidateQueries({ queryKey: ["cad", tabela] }); }
  };
  return (
    <div>
      <Cabecalho titulo="Financeiro" sub="Contas a pagar e a receber" />
      <Tabs defaultValue="pagar">
        <TabsList className="mb-4"><TabsTrigger value="pagar">Contas a pagar</TabsTrigger><TabsTrigger value="receber">Contas a receber</TabsTrigger></TabsList>
        <TabsContent value="pagar">
          <Cadastro semCabecalho tabela="contas_pagar" titulo="" singular="Conta a pagar" ordem="vencimento" busca={(r) => r.descricao}
            campos={[
              { nome: "descricao", rotulo: "Descrição", obrigatorio: true }, { nome: "valor", rotulo: "Valor (R$)", tipo: "number", obrigatorio: true },
              { nome: "vencimento", rotulo: "Vencimento", tipo: "date", obrigatorio: true }, { nome: "categoria", rotulo: "Categoria", tipo: "select", opcoes: CATS, obrigatorio: true },
              { nome: "tipo_despesa", rotulo: "Tipo", tipo: "select", opcoes: TIPO, obrigatorio: true }, { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STP, obrigatorio: true },
              { nome: "pago_em", rotulo: "Pago em", tipo: "date" }, { nome: "observacoes", rotulo: "Observações", tipo: "textarea" },
            ]}
            colunas={[
              { rotulo: "Descrição", valor: (r) => <span className="font-medium">{r.descricao}</span> }, { rotulo: "Categoria", valor: (r) => rotuloDe(CATS, r.categoria) },
              { rotulo: "Vencimento", valor: (r) => <span className={r.status === "aberta" && r.vencimento < hoje() ? "font-semibold text-destructive" : ""}>{dataBR(r.vencimento)}</span> },
              { rotulo: "Valor", valor: (r) => brl(r.valor) }, { rotulo: "Situação", valor: (r) => rotuloDe(STP, r.status) },
            ]}
            extras={(r) => r.status === "aberta" && <Button size="sm" variant="outline" className="mr-1" onClick={() => baixar("contas_pagar", r.id, "pago_em", "paga")}><Check className="mr-1 h-3 w-3" />Pagar</Button>} />
        </TabsContent>
        <TabsContent value="receber">
          <Cadastro semCabecalho tabela="contas_receber" titulo="" singular="Conta a receber" ordem="vencimento" select="*, clientes(nome)" busca={(r) => `${r.descricao} ${r.clientes?.nome ?? ""}`}
            campos={[
              { nome: "descricao", rotulo: "Descrição", obrigatorio: true }, { nome: "cliente_id", rotulo: "Cliente", tipo: "select", opcoes: clientes },
              { nome: "valor", rotulo: "Valor (R$)", tipo: "number", obrigatorio: true }, { nome: "vencimento", rotulo: "Vencimento", tipo: "date", obrigatorio: true },
              { nome: "parcela", rotulo: "Parcela", tipo: "number", padrao: 1 }, { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STR, obrigatorio: true },
              { nome: "recebido_em", rotulo: "Recebido em", tipo: "date" }, { nome: "observacoes", rotulo: "Observações", tipo: "textarea" },
            ]}
            colunas={[
              { rotulo: "Descrição", valor: (r) => <span className="font-medium">{r.descricao}</span> }, { rotulo: "Cliente", valor: (r) => r.clientes?.nome ?? "—" },
              { rotulo: "Vencimento", valor: (r) => dataBR(r.vencimento) }, { rotulo: "Valor", valor: (r) => brl(r.valor) }, { rotulo: "Situação", valor: (r) => rotuloDe(STR, r.status) },
            ]}
            extras={(r) => r.status === "aberta" && <Button size="sm" variant="outline" className="mr-1" onClick={() => baixar("contas_receber", r.id, "recebido_em", "recebida")}><Check className="mr-1 h-3 w-3" />Receber</Button>} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
