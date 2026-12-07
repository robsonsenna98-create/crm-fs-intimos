import { Cadastro, rotuloDe } from "@/components/lingerie/Cadastro";
import { usePermissoes } from "@/hooks/usePermissoes";

const TIPOS = [{ value: "final", label: "Cliente final" }, { value: "lojista", label: "Lojista" }, { value: "revendedor", label: "Revendedora" }];
const ST = [{ value: "ativo", label: "Ativo" }, { value: "inativo", label: "Inativo" }];

export default function Clientes() {
  const { pode } = usePermissoes();
  return <Cadastro tabela="clientes" titulo="Clientes" sub="Clientes finais, lojistas e revendedoras" singular="Cliente" podeEditar={pode("clientes")} busca={(r) => `${r.nome} ${r.telefone ?? ""} ${r.cidade ?? ""}`}
    campos={[
      { nome: "nome", rotulo: "Nome", obrigatorio: true }, { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: TIPOS, obrigatorio: true },
      { nome: "telefone", rotulo: "Telefone" }, { nome: "whatsapp", rotulo: "WhatsApp" }, { nome: "documento", rotulo: "CPF/CNPJ" },
      { nome: "cidade", rotulo: "Cidade" }, { nome: "endereco", rotulo: "Endereço" },
      { nome: "status", rotulo: "Situação", tipo: "select", opcoes: ST, obrigatorio: true },
      { nome: "observacoes", rotulo: "Observações", tipo: "textarea" },
    ]}
    colunas={[
      { rotulo: "Nome", valor: (r) => <span className="font-medium">{r.nome}</span> }, { rotulo: "Tipo", valor: (r) => rotuloDe(TIPOS, r.tipo) },
      { rotulo: "WhatsApp", valor: (r) => r.whatsapp || r.telefone || "—" }, { rotulo: "Cidade", valor: (r) => r.cidade ?? "—" },
      { rotulo: "Situação", valor: (r) => rotuloDe(ST, r.status) },
    ]} />;
}
