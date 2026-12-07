import { useEffect, useRef, useState } from "react";
import { ArrowDownUp, ImagePlus, Layers3, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  brlCatalogo,
  estoqueBaixoCatalogo,
  fotoExterna,
  nomeVariacaoCatalogo,
  slugCatalogo,
  type CategoriaCatalogo,
  type ProdutoCatalogo,
  type VariacaoCatalogo,
} from "@/lib/catalogo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

const entrada = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const TAMANHOS = ["Único", "P", "M", "G", "GG"];

interface DialogoProdutoProps {
  aberto: boolean;
  onOpenChange: (aberto: boolean) => void;
  produto: ProdutoCatalogo | null;
  categorias: CategoriaCatalogo[];
  orgId: string;
  onSaved: () => void;
}

const formProdutoVazio = {
  nome: "",
  descricao: "",
  categoria_id: "",
  preco: "",
  material: "",
  foto_url: "",
  estoque_minimo: "5",
  ativo: true,
};

export function DialogoProduto({ aberto, onOpenChange, produto, categorias, orgId, onSaved }: DialogoProdutoProps) {
  const [form, setForm] = useState(formProdutoVazio);
  const [urlFoto, setUrlFoto] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const arquivoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const foto = produto?.foto_url ?? "";
    setForm(produto ? {
      nome: produto.nome,
      descricao: produto.descricao ?? "",
      categoria_id: produto.categoria_id ?? "",
      preco: String(produto.preco),
      material: produto.material ?? "",
      foto_url: foto,
      estoque_minimo: String(produto.estoque_minimo),
      ativo: produto.ativo,
    } : formProdutoVazio);
    setUrlFoto(fotoExterna(foto) ? foto : "");
    setPreview(produto?.foto_signed_url ?? (fotoExterna(foto) ? foto : null));
  }, [aberto, produto]);

  const enviarFoto = async (arquivo?: File) => {
    if (!arquivo) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(arquivo.type)) {
      toast.error("Use uma imagem JPG, PNG, WebP ou GIF");
      return;
    }
    if (arquivo.size > 5 * 1024 * 1024) {
      toast.error("A foto deve ter no máximo 5 MB");
      return;
    }
    setEnviando(true);
    const nomeSeguro = arquivo.name.normalize("NFD").replace(/[^a-zA-Z0-9._-]/g, "-");
    const caminho = `${orgId}/${crypto.randomUUID()}-${nomeSeguro}`;
    const { error } = await supabase.storage.from("product-photos").upload(caminho, arquivo, { contentType: arquivo.type });
    if (error) {
      setEnviando(false);
      toast.error("Não foi possível enviar a foto: " + error.message);
      return;
    }
    const { data } = await supabase.storage.from("product-photos").createSignedUrl(caminho, 3600);
    setForm((atual) => ({ ...atual, foto_url: caminho }));
    setUrlFoto("");
    setPreview(data?.signedUrl ?? null);
    setEnviando(false);
    toast.success("Foto enviada");
  };

  const salvar = async () => {
    const preco = Number(form.preco);
    const minimo = Number(form.estoque_minimo);
    if (!form.nome.trim() || !form.categoria_id) {
      toast.error("Preencha o nome e a categoria");
      return;
    }
    if (!Number.isFinite(preco) || preco < 0 || !Number.isInteger(minimo) || minimo < 0) {
      toast.error("Confira o preço e o estoque mínimo");
      return;
    }
    if (urlFoto && !fotoExterna(urlFoto)) {
      toast.error("O link da foto deve começar com http:// ou https://");
      return;
    }
    setSalvando(true);
    const dados = {
      nome: form.nome.trim(),
      descricao: form.descricao.trim() || null,
      categoria_id: form.categoria_id,
      preco,
      material: form.material.trim() || null,
      foto_url: form.foto_url || null,
      estoque_minimo: minimo,
      ativo: form.ativo,
    };
    const resposta = produto
      ? await supabase.from("products").update(dados).eq("id", produto.id)
      : await supabase.from("products").insert({ ...dados, org_id: orgId });
    setSalvando(false);
    if (resposta.error) {
      toast.error(resposta.error.code === "23505" ? "Já existe um produto com esse nome" : resposta.error.message);
      return;
    }
    toast.success(produto ? "Produto atualizado" : "Produto cadastrado");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{produto ? "Editar produto" : "Novo produto"}</DialogTitle>
          <DialogDescription>Cadastre as informações comerciais e a foto do item.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="produto-nome">Nome *</Label>
            <Input id="produto-nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="produto-categoria">Categoria *</Label>
            <select id="produto-categoria" className={entrada} value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}>
              <option value="">Selecione</option>
              {categorias.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="produto-preco">Preço (R$) *</Label>
            <Input id="produto-preco" type="number" min="0" step="0.01" value={form.preco} onChange={(e) => setForm({ ...form, preco: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="produto-material">Material</Label>
            <Input id="produto-material" placeholder="Ex.: renda, silicone, aço inoxidável" value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="produto-minimo">Estoque mínimo</Label>
            <Input id="produto-minimo" type="number" min="0" step="1" value={form.estoque_minimo} onChange={(e) => setForm({ ...form, estoque_minimo: e.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="produto-descricao">Descrição</Label>
            <Textarea id="produto-descricao" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
          </div>
          <div className="space-y-3 sm:col-span-2">
            <Label>Foto</Label>
            <div className="flex flex-col gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center">
              <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
                {preview ? <img src={preview} alt="Prévia do produto" className="h-full w-full object-cover" /> : <ImagePlus className="h-8 w-8 text-muted-foreground" />}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input ref={arquivoRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => void enviarFoto(e.target.files?.[0])} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" disabled={enviando} onClick={() => arquivoRef.current?.click()}>
                    <Upload className="mr-2 h-4 w-4" />{enviando ? "Enviando..." : "Enviar foto"}
                  </Button>
                  {form.foto_url && <Button type="button" variant="ghost" onClick={() => { setForm({ ...form, foto_url: "" }); setUrlFoto(""); setPreview(null); }}><Trash2 className="mr-2 h-4 w-4" />Remover foto</Button>}
                </div>
                <Input aria-label="Link da foto" placeholder="Ou cole um link https://..." value={urlFoto} onChange={(e) => { setUrlFoto(e.target.value); setForm({ ...form, foto_url: e.target.value }); setPreview(fotoExterna(e.target.value) ? e.target.value : null); }} />
                <p className="text-xs text-muted-foreground">JPG, PNG, WebP ou GIF de até 5 MB. Arquivos enviados ficam privados.</p>
              </div>
            </div>
          </div>
          <label className="flex items-center gap-3 sm:col-span-2">
            <Switch checked={form.ativo} onCheckedChange={(ativo) => setForm({ ...form, ativo })} />
            <span className="text-sm">Produto ativo para venda</span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => void salvar()} disabled={salvando || enviando}>{salvando ? "Salvando..." : "Salvar produto"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface DialogoCategoriasProps {
  aberto: boolean;
  onOpenChange: (aberto: boolean) => void;
  categorias: CategoriaCatalogo[];
  produtos: ProdutoCatalogo[];
  orgId: string;
  onSaved: () => void;
}

export function DialogoCategorias({ aberto, onOpenChange, categorias, produtos, orgId, onSaved }: DialogoCategoriasProps) {
  const [editando, setEditando] = useState<CategoriaCatalogo | null>(null);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [descricao, setDescricao] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (aberto) {
      setEditando(null);
      setNome(""); setSlug(""); setDescricao("");
    }
  }, [aberto]);

  const editar = (categoria: CategoriaCatalogo) => {
    setEditando(categoria); setNome(categoria.nome); setSlug(categoria.slug); setDescricao(categoria.descricao ?? "");
  };
  const salvar = async () => {
    if (!nome.trim() || !slugCatalogo(slug || nome)) {
      toast.error("Informe o nome da categoria"); return;
    }
    setSalvando(true);
    const dados = { nome: nome.trim(), slug: slugCatalogo(slug || nome), descricao: descricao.trim() || null };
    const resposta = editando
      ? await supabase.from("product_categories").update(dados).eq("id", editando.id)
      : await supabase.from("product_categories").insert({ ...dados, org_id: orgId });
    setSalvando(false);
    if (resposta.error) { toast.error(resposta.error.code === "23505" ? "Essa categoria ou slug já existe" : resposta.error.message); return; }
    toast.success(editando ? "Categoria atualizada" : "Categoria criada");
    setEditando(null); setNome(""); setSlug(""); setDescricao(""); onSaved();
  };

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Categorias</DialogTitle><DialogDescription>Organize o catálogo sem apagar o histórico dos produtos.</DialogDescription></DialogHeader>
        <div className="grid gap-3 rounded-xl bg-muted/50 p-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="categoria-nome">Nome *</Label><Input id="categoria-nome" value={nome} onChange={(e) => { setNome(e.target.value); if (!editando) setSlug(slugCatalogo(e.target.value)); }} /></div>
          <div className="space-y-2"><Label htmlFor="categoria-slug">Slug *</Label><Input id="categoria-slug" value={slug} onChange={(e) => setSlug(e.target.value)} /></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="categoria-descricao">Descrição</Label><Input id="categoria-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <Button onClick={() => void salvar()} disabled={salvando}>{salvando ? "Salvando..." : editando ? "Salvar alterações" : "Adicionar categoria"}</Button>
            {editando && <Button variant="outline" onClick={() => { setEditando(null); setNome(""); setSlug(""); setDescricao(""); }}>Cancelar edição</Button>}
          </div>
        </div>
        <div className="divide-y rounded-xl border">
          {categorias.map((categoria) => (
            <div key={categoria.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1"><p className="font-medium">{categoria.nome}</p><p className="truncate text-xs text-muted-foreground">{categoria.descricao || categoria.slug}</p></div>
              <Badge variant="secondary">{produtos.filter((p) => p.categoria_id === categoria.id).length} produtos</Badge>
              <Button size="icon" variant="ghost" aria-label={`Editar ${categoria.nome}`} onClick={() => editar(categoria)}><Pencil className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface DialogoVariacoesProps {
  produto: ProdutoCatalogo | null;
  onOpenChange: (aberto: boolean) => void;
  orgId: string;
  podeEditar: boolean;
  podeEstoque: boolean;
  onChanged: () => void;
  onAjuste: (produto: ProdutoCatalogo, variacao: VariacaoCatalogo) => void;
}

export function DialogoVariacoes({ produto, onOpenChange, orgId, podeEditar, podeEstoque, onChanged, onAjuste }: DialogoVariacoesProps) {
  const [editando, setEditando] = useState<VariacaoCatalogo | null>(null);
  const [cor, setCor] = useState("Única");
  const [tamanho, setTamanho] = useState("Único");
  const [sku, setSku] = useState("");
  const [preco, setPreco] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!produto) return;
    setEditando(null); setCor("Única"); setTamanho("Único"); setSku(""); setPreco(String(produto.preco));
  }, [produto?.id]);

  if (!produto) return null;
  const editar = (variacao: VariacaoCatalogo) => {
    setEditando(variacao); setCor(variacao.cor); setTamanho(variacao.tamanho); setSku(variacao.sku ?? ""); setPreco(String(variacao.preco));
  };
  const salvar = async () => {
    const valor = Number(preco);
    if (!cor.trim() || !tamanho.trim() || !Number.isFinite(valor) || valor < 0) {
      toast.error("Preencha cor, tamanho e um preço válido"); return;
    }
    setSalvando(true);
    const dados = { cor: cor.trim(), tamanho: tamanho.trim(), sku: sku.trim() || null, preco: valor };
    const resposta = editando
      ? await supabase.from("product_variants").update(dados).eq("id", editando.id)
      : await supabase.from("product_variants").insert({ ...dados, org_id: orgId, produto_id: produto.id, estoque: 0 });
    setSalvando(false);
    if (resposta.error) { toast.error(resposta.error.code === "23505" ? "Essa variação ou SKU já existe" : resposta.error.message); return; }
    toast.success(editando ? "Variação atualizada" : "Variação criada com estoque zero; registre uma entrada");
    setEditando(null); setCor("Única"); setTamanho("Único"); setSku(""); setPreco(String(produto.preco)); onChanged();
  };

  return (
    <Dialog open={!!produto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>Variações de {produto.nome}</DialogTitle><DialogDescription>Gerencie cores, tamanhos, SKU, preço e saldo individual.</DialogDescription></DialogHeader>
        {podeEditar && <div className="space-y-3 rounded-xl bg-muted/50 p-4">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">Tamanhos rápidos:</span>{TAMANHOS.map((item) => <Button key={item} type="button" size="sm" variant={tamanho === item ? "default" : "outline"} onClick={() => setTamanho(item)}>{item}</Button>)}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2"><Label htmlFor="variacao-cor">Cor</Label><Input id="variacao-cor" value={cor} onChange={(e) => setCor(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="variacao-tamanho">Tamanho / medida</Label><Input id="variacao-tamanho" list="tamanhos-catalogo" value={tamanho} onChange={(e) => setTamanho(e.target.value)} /><datalist id="tamanhos-catalogo">{[...TAMANHOS, "15 mL", "25 g", "50 g"].map((item) => <option key={item} value={item} />)}</datalist></div>
            <div className="space-y-2"><Label htmlFor="variacao-sku">SKU</Label><Input id="variacao-sku" value={sku} onChange={(e) => setSku(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="variacao-preco">Preço (R$)</Label><Input id="variacao-preco" type="number" min="0" step="0.01" value={preco} onChange={(e) => setPreco(e.target.value)} /></div>
          </div>
          <div className="flex gap-2"><Button onClick={() => void salvar()} disabled={salvando}><Plus className="mr-2 h-4 w-4" />{salvando ? "Salvando..." : editando ? "Salvar variação" : "Adicionar variação"}</Button>{editando && <Button variant="outline" onClick={() => { setEditando(null); setCor("Única"); setTamanho("Único"); setSku(""); setPreco(String(produto.preco)); }}>Cancelar edição</Button>}</div>
        </div>}
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Cor</th><th className="px-4 py-3">Tamanho</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Preço</th><th className="px-4 py-3">Estoque</th><th /></tr></thead>
            <tbody>{produto.product_variants.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Nenhuma variação cadastrada.</td></tr> : produto.product_variants.map((variacao) => (
              <tr key={variacao.id} className="border-t">
                <td className="px-4 py-3">{variacao.cor}</td><td className="px-4 py-3">{variacao.tamanho}</td><td className="px-4 py-3">{variacao.sku || "—"}</td><td className="px-4 py-3">{brlCatalogo(variacao.preco)}</td>
                <td className="px-4 py-3"><Badge variant={estoqueBaixoCatalogo(variacao.estoque, produto.estoque_minimo) ? "destructive" : "secondary"}>{variacao.estoque} un.</Badge></td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  {podeEstoque && <Button size="sm" variant="outline" onClick={() => onAjuste(produto, variacao)}><ArrowDownUp className="mr-1 h-3 w-3" />Ajustar</Button>}
                  {podeEditar && <Button size="icon" variant="ghost" aria-label="Editar variação" onClick={() => editar(variacao)}><Pencil className="h-4 w-4" /></Button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Layers3 className="h-4 w-4" />Novas variações começam com zero; o saldo muda somente pelo histórico de estoque.</div>
      </DialogContent>
    </Dialog>
  );
}

interface DialogoEstoqueProps {
  produto: ProdutoCatalogo | null;
  variacao: VariacaoCatalogo | null;
  onOpenChange: (aberto: boolean) => void;
  orgId: string;
  onSaved: () => void;
}

export function DialogoEstoque({ produto, variacao, onOpenChange, orgId, onSaved }: DialogoEstoqueProps) {
  const [tipo, setTipo] = useState<"entrada" | "saida" | "ajuste">("entrada");
  const [quantidade, setQuantidade] = useState("1");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (variacao) { setTipo("entrada"); setQuantidade("1"); setMotivo(""); }
  }, [variacao?.id]);
  if (!produto || !variacao) return null;

  const salvar = async () => {
    const valor = Number(quantidade);
    if (!Number.isInteger(valor) || valor === 0 || (tipo !== "ajuste" && valor < 0)) {
      toast.error(tipo === "ajuste" ? "Informe um número inteiro diferente de zero" : "Informe uma quantidade inteira e positiva"); return;
    }
    if (!motivo.trim()) { toast.error("Informe o motivo da movimentação"); return; }
    setSalvando(true);
    const { error } = await supabase.from("stock_movements").insert({
      org_id: orgId, produto_id: produto.id, variante_id: variacao.id, tipo, quantidade: valor, motivo: motivo.trim(),
    });
    setSalvando(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Estoque atualizado e movimentação registrada"); onSaved(); onOpenChange(false);
  };

  return (
    <Dialog open={!!produto && !!variacao} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Ajustar estoque</DialogTitle><DialogDescription>{produto.nome} — {nomeVariacaoCatalogo(variacao)}. Saldo atual: {variacao.estoque} unidades.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label htmlFor="movimento-tipo">Tipo de movimentação</Label><select id="movimento-tipo" className={entrada} value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}><option value="entrada">Entrada</option><option value="saida">Saída</option><option value="ajuste">Ajuste (+ ou −)</option></select></div>
          <div className="space-y-2"><Label htmlFor="movimento-quantidade">Quantidade</Label><Input id="movimento-quantidade" type="number" step="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} /><p className="text-xs text-muted-foreground">{tipo === "ajuste" ? "Use valores negativos para reduzir e positivos para aumentar." : "O sistema não permite que o saldo fique negativo."}</p></div>
          <div className="space-y-2"><Label htmlFor="movimento-motivo">Motivo *</Label><Textarea id="movimento-motivo" placeholder="Ex.: recebimento de fornecedor, inventário ou venda" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button onClick={() => void salvar()} disabled={salvando}>{salvando ? "Registrando..." : "Registrar movimentação"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
