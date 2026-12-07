import { Cadastro, brl, rotuloDe } from "@/components/lingerie/Cadastro";
import { usePermissoes } from "@/hooks/usePermissoes";

export const FUNCOES = ["costureira","cortador","acabamento","qualidade","embalagem","vendedor","gerente","estoquista","financeiro","outro"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
const ST = [{ value: "ativo", label: "Ativo" }, { value: "inativo", label: "Inativo" }, { value: "afastado", label: "Afastado" }];

export default function Funcionarios() {
  const { pode } = usePermissoes();
  return <Cadastro tabela="funcionarios" titulo="Funcionários" sub="Equipe da fábrica e da loja" singular="Funcionário" podeEditar={pode("funcionarios")} busca={(r) => r.nome}
    campos={[
      { nome: "nome", rotulo: "Nome", obrigatorio: true }, { nome: "funcao", rotulo: "Função", tipo: "select", opcoes: FUNCOES, obrigatorio: true },
      { nome: "telefone", rotulo: "Telefone" }, { nome: "data_contratacao", rotulo: "Contratação", tipo: "date" },
      { nome: "status", rotulo: "Situação", tipo: "select", opcoes: ST, obrigatorio: true },
      { nome: "salario", rotulo: "Salário (R$)", tipo: "number", padrao: 0 },
      { nome: "meta_producao_mensal", rotulo: "Meta de produção/mês (peças)", tipo: "number", padrao: 0 },
      { nome: "meta_vendas_mensal", rotulo: "Meta de vendas/mês (R$)", tipo: "number", padrao: 0 },
      { nome: "comissao_percentual", rotulo: "Comissão (%)", tipo: "number", padrao: 0 },
    ]}
    colunas={[
      { rotulo: "Nome", valor: (r) => <span className="font-medium">{r.nome}</span> }, { rotulo: "Função", valor: (r) => rotuloDe(FUNCOES, r.funcao) },
      { rotulo: "Telefone", valor: (r) => r.telefone ?? "—" }, { rotulo: "Meta produção", valor: (r) => r.meta_producao_mensal ?? 0 },
      { rotulo: "Meta vendas", valor: (r) => brl(r.meta_vendas_mensal) }, { rotulo: "Comissão", valor: (r) => `${r.comissao_percentual ?? 0}%` },
      { rotulo: "Situação", valor: (r) => rotuloDe(ST, r.status) },
    ]} />;
}
