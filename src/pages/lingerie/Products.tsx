import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownUp, Boxes, FolderCog, History, ImageIcon, Layers3, Package, Pencil, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { usePermissoes } from "@/hooks/usePermissoes";
import { brlCatalogo, estoqueBaixoCatalogo, estoqueTotal, fotoExterna, nomeVariacaoCatalogo, type ProdutoCatalogo, type VariacaoCatalogo } from "@/lib/catalogo";
import { Cabecalho } from "@/components/lingerie/Cadastro";
import { DialogoCategorias, DialogoEstoque, DialogoProduto, DialogoVariacoes } from "@/components/lingerie/CatalogoDialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const entrada = "h-10 rounded-md border border-input bg-background px-3 text-sm";
type MovimentoCatalogo = Database["public"]["Tables"]["stock_movements"]["Row"] & {
  products: { nome: string } | null;
  product_variants: Pick<VariacaoCatalogo, "cor" | "tamanho" | "sku"> | null;
};

const tipoMovimento = { entrada: "Entrada", saida: "Saída", ajuste: "Ajuste" } as const;

function FotoProduto({ produto }: { produto: ProdutoCatalogo }) {
  const foto = produto.foto_signed_url ?? (fotoExterna(produto.foto_url) ? produto.foto_url : null);
  return <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted">{foto ? <img src={foto} alt={`Foto de ${produto.nome}`} className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-muted-foreground" />}</div>;
}

export default function Products() {
  const { orgId, pode } = usePermissoes();
  const qc = useQueryClient();
  const podeEditar = pode("produtos");
  const podeEstoque = pode("estoque");
  const [busca, setBusca] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("todas");
  const [somenteAlertas, setSomenteAlertas] = useState(false);
  const [aba, setAba] = useState("produtos");
  const [dialogoProduto, setDialogoProduto] = useState(false);
  const [produtoEditandoId, setProdutoEditandoId] = useState<string | null>(null);
  const [dialogoCategorias, setDialogoCategorias] = useState(false);
  const [variacoesDeId, setVariacoesDeId] = useState<string | null>(null);
  const [ajuste, setAjuste] = useState<{ produtoId: string; varianteId: string } | null>(null);

  const categoriasQuery = useQuery({
    queryKey: ["fs-categorias", orgId], enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase.from("product_categories").select("*").eq("org_id", orgId!).order("nome");
      if (error) throw error;
      return data;
    },
  });

  const produtosQuery = useQuery({
    queryKey: ["fs-produtos", orgId], enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase.from("products")
        .select("*, product_categories(nome,slug), product_variants(*)")
        .eq("org_id", orgId!).order("nome");
      if (error) throw error;
      const produtos = data as unknown as ProdutoCatalogo[];
      return Promise.all(produtos.map(async (produto) => {
        const variacoes = [...produto.product_variants].sort((a, b) => `${a.cor}${a.tamanho}`.localeCompare(`${b.cor}${b.tamanho}`, "pt-BR"));
        if (!produto.foto_url || fotoExterna(produto.foto_url)) return { ...produto, product_variants: variacoes };
        const { data: assinado } = await supabase.storage.from("product-photos").createSignedUrl(produto.foto_url, 3600);
        return { ...produto, product_variants: variacoes, foto_signed_url: assinado?.signedUrl ?? null };
      }));
    },
  });

  const movimentosQuery = useQuery({
    queryKey: ["fs-movimentos", orgId], enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_movements")
        .select("*, products(nome), product_variants(cor,tamanho,sku)")
        .eq("org_id", orgId!).order("created_at", { ascending: false }).limit(150);
      if (error) throw error;
      return data as unknown as MovimentoCatalogo[];
    },
  });

  const atualizarCatalogo = () => {
    void qc.invalidateQueries({ queryKey: ["fs-produtos", orgId] });
    void qc.invalidateQueries({ queryKey: ["fs-categorias", orgId] });
    void qc.invalidateQueries({ queryKey: ["fs-movimentos", orgId] });
  };

  useEffect(() => {
    if (!orgId) return;
    const canal = supabase.channel(`catalogo-fs-${Math.random().toString(36).slice(2)}`);
    for (const tabela of ["products", "product_variants", "product_categories", "stock_movements"]) {
      canal.on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: `org_id=eq.${orgId}` }, atualizarCatalogo);
    }
    canal.subscribe();
    return () => { void supabase.removeChannel(canal); };
  }, [orgId, qc]);

  const categorias = categoriasQuery.data ?? [];
  const produtos = produtosQuery.data ?? [];
  const produtoEditando = produtos.find((p) => p.id === produtoEditandoId) ?? null;
  const produtoVariacoes = produtos.find((p) => p.id === variacoesDeId) ?? null;
  const produtoAjuste = produtos.find((p) => p.id === ajuste?.produtoId) ?? null;
  const variacaoAjuste = produtoAjuste?.product_variants.find((v) => v.id === ajuste?.varianteId) ?? null;

  const temAlerta = (produto: ProdutoCatalogo) =>
    estoqueBaixoCatalogo(estoqueTotal(produto.product_variants), produto.estoque_minimo)
    || produto.product_variants.some((v) => estoqueBaixoCatalogo(v.estoque, produto.estoque_minimo));

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return produtos.filter((produto) => {
      const texto = `${produto.nome} ${produto.material ?? ""} ${produto.product_variants.map((v) => v.sku ?? "").join(" ")}`.toLocaleLowerCase("pt-BR");
      return (!termo || texto.includes(termo))
        && (categoriaFiltro === "todas" || produto.categoria_id === categoriaFiltro)
        && (!somenteAlertas || temAlerta(produto));
    });
  }, [produtos, busca, categoriaFiltro, somenteAlertas]);

  const totalUnidades = produtos.reduce((total, p) => total + estoqueTotal(p.product_variants), 0);
  const totalVariacoes = produtos.reduce((total, p) => total + p.product_variants.length, 0);
  const totalAlertas = produtos.filter(temAlerta).length;

  const abrirNovoProduto = () => { setProdutoEditandoId(null); setDialogoProduto(true); };
  const abrirEdicao = (id: string) => { setProdutoEditandoId(id); setDialogoProduto(true); };
  const abrirAjuste = (produto: ProdutoCatalogo, variacao: VariacaoCatalogo) => {
    setVariacoesDeId(null); setAjuste({ produtoId: produto.id, varianteId: variacao.id });
  };

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Produtos" sub="Catálogo FS Íntimos, variações, fotos e estoque">
        {podeEditar && <Button variant="outline" onClick={() => setDialogoCategorias(true)}><FolderCog className="mr-2 h-4 w-4" />Categorias</Button>}
        {podeEditar && <Button onClick={abrirNovoProduto}><Plus className="mr-2 h-4 w-4" />Novo produto</Button>}
      </Cabecalho>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center gap-4 p-4 shadow-card"><div className="grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary"><Package className="h-5 w-5" /></div><div><p className="text-sm text-muted-foreground">Produtos</p><p className="text-2xl font-bold">{produtos.length}</p></div></Card>
        <Card className="flex items-center gap-4 p-4 shadow-card"><div className="grid h-11 w-11 place-items-center rounded-xl bg-secondary-soft text-secondary"><Layers3 className="h-5 w-5" /></div><div><p className="text-sm text-muted-foreground">Variações</p><p className="text-2xl font-bold">{totalVariacoes}</p></div></Card>
        <Card className="flex items-center gap-4 p-4 shadow-card"><div className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-foreground"><Boxes className="h-5 w-5" /></div><div><p className="text-sm text-muted-foreground">Unidades em estoque</p><p className="text-2xl font-bold">{totalUnidades}</p></div></Card>
        <Card className="flex items-center gap-4 p-4 shadow-card"><div className="grid h-11 w-11 place-items-center rounded-xl bg-warning/10 text-warning"><AlertTriangle className="h-5 w-5" /></div><div><p className="text-sm text-muted-foreground">Alertas de estoque</p><p className="text-2xl font-bold">{totalAlertas}</p></div></Card>
      </div>

      {totalAlertas > 0 && <div className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 sm:flex-row sm:items-center"><AlertTriangle className="h-5 w-5 shrink-0 text-warning" /><p className="flex-1 text-sm"><strong>{totalAlertas} {totalAlertas === 1 ? "produto precisa" : "produtos precisam"} de atenção.</strong> Há saldo total ou alguma variação no limite mínimo.</p><Button variant="outline" size="sm" onClick={() => { setSomenteAlertas(true); setAba("produtos"); }}>Ver alertas</Button></div>}

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList><TabsTrigger value="produtos"><Package className="mr-2 h-4 w-4" />Produtos</TabsTrigger><TabsTrigger value="movimentacoes"><History className="mr-2 h-4 w-4" />Movimentações</TabsTrigger></TabsList>
        <TabsContent value="produtos" className="space-y-4 pt-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Buscar por nome, material ou SKU..." value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
            <select aria-label="Filtrar por categoria" className={entrada} value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value)}><option value="todas">Todas as categorias</option>{categorias.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>)}</select>
            <label className="flex h-10 items-center gap-2 whitespace-nowrap rounded-md border bg-background px-3 text-sm"><input type="checkbox" className="accent-primary" checked={somenteAlertas} onChange={(e) => setSomenteAlertas(e.target.checked)} />Somente alertas</label>
          </div>

          <Card className="overflow-x-auto shadow-card">
            <table className="w-full min-w-[1000px] text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Produto</th><th className="px-4 py-3 font-medium">Categoria</th><th className="px-4 py-3 font-medium">Variações</th><th className="px-4 py-3 font-medium">Preço</th><th className="px-4 py-3 font-medium">Estoque</th><th className="px-4 py-3 font-medium">Situação</th><th className="px-4 py-3 text-right font-medium">Ações</th></tr></thead>
              <tbody>
                {produtosQuery.isLoading ? <tr><td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">Carregando catálogo...</td></tr>
                  : produtosQuery.isError ? <tr><td colSpan={7} className="px-4 py-12 text-center text-destructive">Não foi possível carregar o catálogo.</td></tr>
                  : filtrados.length === 0 ? <tr><td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">Nenhum produto encontrado para os filtros.</td></tr>
                  : filtrados.map((produto) => {
                    const saldo = estoqueTotal(produto.product_variants);
                    const alerta = temAlerta(produto);
                    return <tr key={produto.id} className="border-t align-middle hover:bg-muted/30">
                      <td className="px-4 py-3"><div className="flex items-center gap-3"><FotoProduto produto={produto} /><div className="max-w-md"><p className="font-medium leading-snug">{produto.nome}</p><p className="mt-1 text-xs text-muted-foreground">{produto.material || "Material não informado"}</p></div></div></td>
                      <td className="px-4 py-3"><Badge variant="secondary">{produto.product_categories?.nome ?? "Sem categoria"}</Badge></td>
                      <td className="px-4 py-3"><button className="text-left text-primary underline-offset-4 hover:underline" onClick={() => setVariacoesDeId(produto.id)}>{produto.product_variants.length} {produto.product_variants.length === 1 ? "variação" : "variações"}</button></td>
                      <td className="px-4 py-3 font-semibold">{brlCatalogo(produto.preco)}</td>
                      <td className="px-4 py-3"><p className={alerta ? "font-bold text-destructive" : "font-semibold"}>{saldo} un.</p><p className="text-xs text-muted-foreground">mínimo {produto.estoque_minimo}</p></td>
                      <td className="px-4 py-3"><div className="flex flex-col items-start gap-1"><Badge variant={produto.ativo ? "outline" : "secondary"}>{produto.ativo ? "Ativo" : "Inativo"}</Badge>{alerta && <span className="text-xs font-medium text-destructive">Estoque baixo</span>}</div></td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setVariacoesDeId(produto.id)}><Layers3 className="mr-1 h-3.5 w-3.5" />Variações</Button>
                        {podeEditar && <Button size="icon" variant="ghost" title="Editar produto" aria-label={`Editar ${produto.nome}`} onClick={() => abrirEdicao(produto.id)}><Pencil className="h-4 w-4" /></Button>}
                      </td>
                    </tr>;
                  })}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="movimentacoes" className="pt-4">
          <Card className="overflow-x-auto shadow-card">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Data</th><th className="px-4 py-3">Produto / variação</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Quantidade</th><th className="px-4 py-3">Saldo após</th><th className="px-4 py-3">Motivo</th></tr></thead>
              <tbody>{movimentosQuery.isLoading ? <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">Carregando histórico...</td></tr> : (movimentosQuery.data ?? []).length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">Nenhuma movimentação registrada.</td></tr> : movimentosQuery.data!.map((movimento) => (
                <tr key={movimento.id} className="border-t"><td className="whitespace-nowrap px-4 py-3">{new Date(movimento.created_at).toLocaleString("pt-BR")}</td><td className="px-4 py-3"><p className="font-medium">{movimento.products?.nome ?? "Produto"}</p><p className="text-xs text-muted-foreground">{nomeVariacaoCatalogo(movimento.product_variants)}</p></td><td className="px-4 py-3"><Badge variant={movimento.tipo === "saida" ? "destructive" : movimento.tipo === "entrada" ? "outline" : "secondary"}>{tipoMovimento[movimento.tipo as keyof typeof tipoMovimento] ?? movimento.tipo}</Badge></td><td className="px-4 py-3 font-semibold">{movimento.tipo === "entrada" ? "+" : movimento.tipo === "saida" ? "−" : movimento.quantidade > 0 ? "+" : "−"}{Math.abs(movimento.quantidade)}</td><td className="px-4 py-3">{movimento.saldo_apos ?? "—"}</td><td className="max-w-xs px-4 py-3">{movimento.motivo || "—"}</td></tr>
              ))}</tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>

      {orgId && <>
        <DialogoProduto aberto={dialogoProduto} onOpenChange={setDialogoProduto} produto={produtoEditando} categorias={categorias} orgId={orgId} onSaved={atualizarCatalogo} />
        <DialogoCategorias aberto={dialogoCategorias} onOpenChange={setDialogoCategorias} categorias={categorias} produtos={produtos} orgId={orgId} onSaved={atualizarCatalogo} />
        <DialogoVariacoes produto={produtoVariacoes} onOpenChange={(aberto) => !aberto && setVariacoesDeId(null)} orgId={orgId} podeEditar={podeEditar} podeEstoque={podeEstoque} onChanged={atualizarCatalogo} onAjuste={abrirAjuste} />
        <DialogoEstoque produto={produtoAjuste} variacao={variacaoAjuste} onOpenChange={(aberto) => !aberto && setAjuste(null)} orgId={orgId} onSaved={atualizarCatalogo} />
      </>}
      {!podeEstoque && <p className="flex items-center gap-2 text-xs text-muted-foreground"><ArrowDownUp className="h-3.5 w-3.5" />Seu perfil pode consultar o catálogo; ajustes de estoque exigem permissão de Estoque.</p>}
    </div>
  );
}
