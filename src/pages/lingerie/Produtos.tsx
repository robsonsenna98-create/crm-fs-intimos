import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cabecalho, Cadastro, brl, useOpcoes } from "@/components/lingerie/Cadastro";
import { usePermissoes } from "@/hooks/usePermissoes";

const STATUS = [{ value: "ativo", label: "Ativo" }, { value: "inativo", label: "Inativo" }];

export default function Produtos() {
  const { pode } = usePermissoes();
  const ed = pode("produtos");
  const cats = useOpcoes("categorias");
  return (
    <div>
      <Cabecalho titulo="Produtos" sub="Peças, categorias, cores e tamanhos" />
      <Tabs defaultValue="produtos">
        <TabsList className="mb-4 flex-wrap"><TabsTrigger value="produtos">Produtos</TabsTrigger><TabsTrigger value="categorias">Categorias</TabsTrigger><TabsTrigger value="cores">Cores</TabsTrigger><TabsTrigger value="tamanhos">Tamanhos</TabsTrigger></TabsList>
        <TabsContent value="produtos">
          <Cadastro semCabecalho tabela="produtos" titulo="Produtos" singular="Produto" podeEditar={ed}
            select="*, categorias(nome)" busca={(r) => `${r.nome} ${r.sku}`}
            campos={[
              { nome: "nome", rotulo: "Nome", obrigatorio: true }, { nome: "sku", rotulo: "Referência (SKU)", obrigatorio: true },
              { nome: "categoria_id", rotulo: "Categoria", tipo: "select", opcoes: cats },
              { nome: "status", rotulo: "Situação", tipo: "select", opcoes: STATUS, obrigatorio: true },
              { nome: "custo_fabricacao", rotulo: "Custo de fabricação (R$)", tipo: "number", padrao: 0 },
              { nome: "preco_atacado", rotulo: "Preço atacado (R$)", tipo: "number", padrao: 0 },
              { nome: "preco_varejo", rotulo: "Preço varejo (R$)", tipo: "number", padrao: 0 },
              { nome: "codigo_barras", rotulo: "Código de barras" }, { nome: "composicao", rotulo: "Composição" },
              { nome: "foto_url", rotulo: "Link da foto" }, { nome: "descricao", rotulo: "Descrição", tipo: "textarea" },
            ]}
            colunas={[
              { rotulo: "Foto", valor: (r) => r.foto_url ? <img src={r.foto_url} alt="" className="h-10 w-10 rounded object-cover" /> : <div className="h-10 w-10 rounded bg-muted" /> },
              { rotulo: "Produto", valor: (r) => <><p className="font-medium">{r.nome}</p><p className="text-xs text-muted-foreground">{r.sku}</p></> },
              { rotulo: "Categoria", valor: (r) => r.categorias?.nome ?? "—" },
              { rotulo: "Custo", valor: (r) => brl(r.custo_fabricacao) },
              { rotulo: "Varejo", valor: (r) => brl(r.preco_varejo) },
              { rotulo: "Margem", valor: (r) => r.preco_varejo > 0 ? `${Math.round(((r.preco_varejo - r.custo_fabricacao) / r.preco_varejo) * 100)}%` : "—" },
              { rotulo: "Situação", valor: (r) => r.status === "ativo" ? "Ativo" : "Inativo" },
            ]} />
        </TabsContent>
        <TabsContent value="categorias"><Cadastro semCabecalho tabela="categorias" titulo="" singular="Categoria" podeEditar={ed} ordem="nome" campos={[{ nome: "nome", rotulo: "Nome", obrigatorio: true }]} colunas={[{ rotulo: "Nome", valor: (r) => r.nome }]} /></TabsContent>
        <TabsContent value="cores"><Cadastro semCabecalho tabela="cores" titulo="" singular="Cor" podeEditar={ed} ordem="nome" campos={[{ nome: "nome", rotulo: "Nome", obrigatorio: true }, { nome: "hex", rotulo: "Cor (ex.: #E91E63)" }]} colunas={[{ rotulo: "Cor", valor: (r) => <span className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border" style={{ background: r.hex || "transparent" }} />{r.nome}</span> }]} /></TabsContent>
        <TabsContent value="tamanhos"><Cadastro semCabecalho tabela="tamanhos" titulo="" singular="Tamanho" podeEditar={ed} ordem="ordem" campos={[{ nome: "nome", rotulo: "Nome", obrigatorio: true }, { nome: "ordem", rotulo: "Ordem de exibição", tipo: "number", padrao: 0 }]} colunas={[{ rotulo: "Tamanho", valor: (r) => r.nome }, { rotulo: "Ordem", valor: (r) => r.ordem }]} /></TabsContent>
      </Tabs>
    </div>
  );
}
