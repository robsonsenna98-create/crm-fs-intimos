import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, startOfMonth, endOfMonth, min as minDate, max as maxDate, eachDayOfInterval } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Legend, Line, Pie, PieChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, BarChart3, CalendarDays, CircleDollarSign, ClipboardList, Factory, Package, ReceiptText, ShoppingCart, Star, Trophy, Users, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { useAuth } from "@/contexts/AuthContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import banner from "@/assets/banner-renda.jpg";
import {
  brl, calcularPeriodo, dentro, estoqueBaixo, faturamento, lucroEstimado, maisVendidos, rankingVendedores,
  type ItemResumo, type PeriodoPreset, type VendaResumo,
} from "@/lib/dashboard";

const TONS = {
  rosa: { bola: "bg-primary text-primary-foreground", cor: "hsl(var(--primary))" },
  roxo: { bola: "bg-secondary text-secondary-foreground", cor: "hsl(var(--secondary))" },
  verde: { bola: "bg-success text-success-foreground", cor: "hsl(var(--success))" },
  azul: { bola: "bg-info text-info-foreground", cor: "hsl(var(--info))" },
};

function Painelzinho({ titulo, icone: Icone, children, className, acao }: { titulo: string; icone: LucideIcon; children: React.ReactNode; className?: string; acao?: React.ReactNode }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4 shadow-card sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Icone className="h-5 w-5 text-primary" />{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

function Kpi({ titulo, valor, icone: Icone, tom, serie, detalhe }: { titulo: string; valor: string; icone: LucideIcon; tom: keyof typeof TONS; serie: { v: number }[]; detalhe: string }) {
  const t = TONS[tom];
  const temSerie = serie.some((s) => s.v > 0);
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex items-center gap-3">
        <div className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full sm:h-14 sm:w-14", t.bola)}><Icone className="h-6 w-6" /></div>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground sm:text-sm">{titulo}</p>
          <p className="truncate font-display text-xl font-extrabold tabular-nums sm:text-2xl">{valor}</p>
          <p className="truncate text-[11px] text-muted-foreground">{detalhe}</p>
        </div>
      </div>
      {temSerie && (
        <div className="pointer-events-none absolute bottom-0 right-0 h-12 w-24 opacity-90">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={serie}><Area type="monotone" dataKey="v" stroke={t.cor} strokeWidth={2} fill={t.cor} fillOpacity={0.12} /></AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

const Vazio = ({ texto }: { texto: string }) => <p className="py-8 text-center text-sm text-muted-foreground">{texto}</p>;

const OPCOES: { v: PeriodoPreset; l: string }[] = [
  { v: "dia", l: "Hoje" }, { v: "7d", l: "7 dias" }, { v: "30d", l: "30 dias" }, { v: "mes", l: "Mês" }, { v: "90d", l: "90 dias" },
];

export default function Painel() {
  const { orgId, pode, carregando } = usePermissoes();
  const { profile } = useAuth();
  const qc = useQueryClient();
  const [preset, setPreset] = useState<PeriodoPreset>("mes");
  const [custom, setCustom] = useState<{ from?: Date; to?: Date }>({});
  const periodo = useMemo(() => calcularPeriodo(preset, new Date(), { de: custom.from, ate: custom.to }), [preset, custom]);
  const verVendas = pode("vendas_todas", "vendas");
  const verFin = pode("financeiro");

  const dados = useQuery({
    queryKey: ["painel", orgId, periodo.inicio.toISOString(), periodo.fim.toISOString()],
    enabled: !!orgId,
    queryFn: async () => {
      const ini = minDate([periodo.inicio, startOfMonth(new Date())]).toISOString();
      const fim = maxDate([periodo.fim, endOfMonth(new Date())]).toISOString();
      const pIni = periodo.inicio.toISOString(), pFim = periodo.fim.toISOString();
      const dIni = format(periodo.inicio, "yyyy-MM-dd"), dFim = format(periodo.fim, "yyyy-MM-dd");
      const r = await Promise.all([
        supabase.from("vendas").select("id,total,desconto,status,data_venda,vendedor_id").eq("org_id", orgId!).gte("data_venda", ini).lte("data_venda", fim).limit(5000),
        supabase.from("venda_itens").select("venda_id,quantidade,preco_unitario,custo_unitario,total, produto_variacoes(produtos(nome)), vendas!inner(data_venda)")
          .eq("org_id", orgId!).gte("vendas.data_venda", pIni).lte("vendas.data_venda", pFim).limit(10000),
        supabase.from("ordens_producao").select("status,quantidade_planejada,quantidade_produzida,data_finalizacao").eq("org_id", orgId!).in("status", ["finalizada", "em_producao"]).limit(5000),
        supabase.from("etapas_producao").select("funcionario_id,quantidade").eq("org_id", orgId!).gte("data", dIni).lte("data", dFim),
        supabase.from("produto_variacoes").select("id,estoque,estoque_minimo, produtos(nome), cores(nome), tamanhos(nome)").eq("org_id", orgId!).eq("ativo", true),
        supabase.from("materiais").select("id,nome,estoque,estoque_minimo,unidade").eq("org_id", orgId!),
        supabase.from("clientes").select("id", { count: "exact", head: true }).eq("org_id", orgId!).eq("status", "ativo"),
        supabase.from("contas_receber").select("valor,vencimento").eq("org_id", orgId!).eq("status", "aberta"),
        supabase.from("contas_pagar").select("valor,vencimento,status,pago_em").eq("org_id", orgId!).or(`status.eq.aberta,and(status.eq.paga,pago_em.gte.${dIni},pago_em.lte.${dFim})`),
        supabase.from("funcionarios").select("id,nome,meta_vendas_mensal,meta_producao_mensal").eq("org_id", orgId!),
      ]);
      const erro = r.find((x) => x.error);
      if (erro?.error) throw erro.error;
      const [vendas, itens, ordens, etapas, variacoes, materiais, clientes, receber, pagar, funcionarios] = r as any[];
      const itensR: ItemResumo[] = (itens.data ?? []).map((i: any) => ({
        venda_id: i.venda_id, quantidade: i.quantidade, preco_unitario: Number(i.preco_unitario), custo_unitario: Number(i.custo_unitario),
        total: Number(i.total), produto: i.produto_variacoes?.produtos?.nome ?? "Produto",
      }));
      return {
        vendas: (vendas.data ?? []) as VendaResumo[], itens: itensR, ordens: ordens.data ?? [], etapas: etapas.data ?? [],
        variacoes: variacoes.data ?? [], materiais: materiais.data ?? [], clientesAtivos: clientes.count ?? 0,
        receber: receber.data ?? [], pagar: pagar.data ?? [], funcionarios: funcionarios.data ?? [],
      };
    },
  });

  useEffect(() => {
    if (!orgId) return;
    const ch = supabase.channel(`painel-${Math.random().toString(36).slice(2)}`);
    for (const t of ["vendas", "ordens_producao", "produto_variacoes", "materiais", "contas_pagar", "contas_receber"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table: t, filter: `org_id=eq.${orgId}` }, () => qc.invalidateQueries({ queryKey: ["painel", orgId] }));
    }
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [orgId, qc]);

  const d = dados.data;
  const hojeISO = format(new Date(), "yyyy-MM-dd");
  const ind = useMemo(() => {
    if (!d) return null;
    const nomes: Record<string, string> = Object.fromEntries(d.funcionarios.map((f: any) => [f.id, f.nome]));
    const dias = eachDayOfInterval({ start: periodo.inicio, end: periodo.fim }).slice(-92);
    const chave = (x: string | Date) => format(new Date(x), "yyyy-MM-dd");
    const vPorDia = new Map<string, number>(), pPorDia = new Map<string, number>();
    for (const v of d.vendas) if (v.status === "concluida" && dentro(v.data_venda, periodo)) vPorDia.set(chave(v.data_venda), (vPorDia.get(chave(v.data_venda)) ?? 0) + Number(v.total));
    const finalizadas = d.ordens.filter((o: any) => o.status === "finalizada" && o.data_finalizacao && dentro(o.data_finalizacao, periodo));
    for (const o of finalizadas) pPorDia.set(chave(o.data_finalizacao), (pPorDia.get(chave(o.data_finalizacao)) ?? 0) + o.quantidade_produzida);
    const curto = dias.length <= 7;
    const serie = dias.map((dia) => ({
      dia: format(dia, curto ? "EEE" : "dd/MM", { locale: ptBR }).replace(".", ""),
      vendas: Math.round((vPorDia.get(chave(dia)) ?? 0) * 100) / 100,
      producao: pPorDia.get(chave(dia)) ?? 0,
    }));
    const fat = faturamento(d.vendas, periodo);
    const custoItens = d.itens.filter((i) => d.vendas.some((v) => v.id === i.venda_id && v.status === "concluida" && dentro(v.data_venda, periodo)))
      .reduce((s, i) => s + i.custo_unitario * i.quantidade, 0);
    const despesasPagas = d.pagar.filter((c: any) => c.status === "paga").reduce((s: number, c: any) => s + Number(c.valor), 0);
    const lucroBruto = lucroEstimado(d.vendas, d.itens, periodo);
    const prodRank = new Map<string, number>();
    for (const e of d.etapas) if (e.funcionario_id) prodRank.set(e.funcionario_id, (prodRank.get(e.funcionario_id) ?? 0) + e.quantidade);
    const metas: Record<string, { mv: number; mp: number }> = Object.fromEntries(d.funcionarios.map((f: any) => [f.id, { mv: Number(f.meta_vendas_mensal), mp: f.meta_producao_mensal }]));
    const idPorNome = Object.fromEntries(d.funcionarios.map((f: any) => [f.nome, f.id]));
    const baixos = [
      ...d.variacoes.filter((v: any) => estoqueBaixo(v.estoque, v.estoque_minimo)).map((v: any) => `${v.produtos?.nome ?? "Produto"} ${v.cores?.nome ?? ""} (${v.tamanhos?.nome ?? ""})`),
      ...d.materiais.filter((m: any) => estoqueBaixo(Number(m.estoque), Number(m.estoque_minimo))).map((m: any) => m.nome),
    ];
    const emProducao = d.ordens.filter((o: any) => o.status === "em_producao");
    const alertas: { icone: LucideIcon; tom: string; texto: string }[] = [];
    baixos.slice(0, 3).forEach((b) => alertas.push({ icone: AlertTriangle, tom: "text-warning", texto: `Estoque baixo: ${b}` }));
    if (baixos.length > 3) alertas.push({ icone: AlertTriangle, tom: "text-warning", texto: `+${baixos.length - 3} itens com estoque baixo` });
    if (emProducao.length) alertas.push({ icone: ClipboardList, tom: "text-secondary", texto: `Produção em andamento: ${emProducao.reduce((s: number, o: any) => s + o.quantidade_planejada, 0).toLocaleString("pt-BR")} peças (${emProducao.length} ordens)` });
    const rAtraso = d.receber.filter((c: any) => c.vencimento < hojeISO).length;
    const pAtraso = d.pagar.filter((c: any) => c.status === "aberta" && c.vencimento < hojeISO).length;
    if (verFin && rAtraso) alertas.push({ icone: ReceiptText, tom: "text-info", texto: `${rAtraso} conta(s) a receber em atraso` });
    if (verFin && pAtraso) alertas.push({ icone: Wallet, tom: "text-destructive", texto: `${pAtraso} conta(s) a pagar em atraso` });

    return {
      fat, serie, lucroBruto, custoItens, despesasPagas,
      resultado: Math.round((lucroBruto - despesasPagas) * 100) / 100,
      produzidas: finalizadas.reduce((s: number, o: any) => s + o.quantidade_produzida, 0),
      qtdVendas: d.vendas.filter((v) => v.status === "concluida" && dentro(v.data_venda, periodo)).length,
      estoque: d.variacoes.reduce((s: number, v: any) => s + v.estoque, 0),
      receber: d.receber.reduce((s: number, c: any) => s + Number(c.valor), 0),
      pagar: d.pagar.filter((c: any) => c.status === "aberta").reduce((s: number, c: any) => s + Number(c.valor), 0),
      top: maisVendidos(d.vendas, d.itens, periodo, 5),
      vendedores: rankingVendedores(d.vendas, nomes, periodo, 5).map((v) => ({ ...v, meta: metas[idPorNome[v.nome]]?.mv ?? 0 })),
      producao: [...prodRank.entries()].map(([id, q]) => ({ nome: nomes[id] ?? "—", quantidade: q, meta: metas[id]?.mp ?? 0 })).sort((a, b) => b.quantidade - a.quantidade).slice(0, 5),
      alertas,
    };
  }, [d, periodo, verFin]); // eslint-disable-line react-hooks/exhaustive-deps

  if (carregando) return <Skeleton className="h-40 w-full" />;
  if (!orgId) return <p className="text-muted-foreground">Sua conta ainda não está vinculada a uma empresa.</p>;

  const rotulo = preset === "personalizado"
    ? `${format(periodo.inicio, "dd/MM")} – ${format(periodo.fim, "dd/MM/yyyy")}`
    : preset === "mes" ? format(new Date(), "MMMM/yyyy", { locale: ptBR }) : OPCOES.find((o) => o.v === preset)?.l;
  const serieV = ind?.serie.map((s) => ({ v: s.vendas })) ?? [];
  const serieP = ind?.serie.map((s) => ({ v: s.producao })) ?? [];
  const maxTop = Math.max(1, ...(ind?.top.map((t) => t.quantidade) ?? [1]));
  const margem = ind && ind.fat > 0 ? Math.max(0, Math.min(100, Math.round((ind.resultado / ind.fat) * 100))) : 0;

  return (
    <div className="space-y-5">
      {/* Boas-vindas */}
      <section className="relative overflow-hidden rounded-2xl border bg-primary-soft">
        <img src={banner} alt="" width={1920} height={640} className="absolute inset-0 h-full w-full object-cover object-right" />
        <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-3">
            <span className="text-4xl sm:text-5xl" aria-hidden>👋</span>
            <div>
              <h1 className="text-2xl font-extrabold sm:text-4xl">Olá, {profile?.name?.split(" ")[0] || "bem-vinda"}!</h1>
              <p className="text-sm text-foreground/80 sm:text-lg">Aqui está o resumo da sua empresa.</p>
            </div>
          </div>
          <Popover>
            <PopoverTrigger className="flex w-fit items-center gap-2 rounded-xl border bg-background/95 px-4 py-2.5 text-sm font-medium capitalize shadow-card">
              <CalendarDays className="h-4 w-4" />{rotulo}
            </PopoverTrigger>
            <PopoverContent align="end" className="w-auto p-0">
              <Calendar mode="range" locale={ptBR} selected={{ from: custom.from, to: custom.to }}
                onSelect={(r) => { setCustom({ from: r?.from, to: r?.to }); if (r?.from) setPreset("personalizado"); }} className="pointer-events-auto" />
            </PopoverContent>
          </Popover>
        </div>
      </section>

      {dados.error && <div className="rounded-xl border border-destructive p-4 text-sm text-destructive">Não foi possível carregar os indicadores: {(dados.error as Error).message}</div>}

      {!ind ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {pode("producao") && <Kpi tom="rosa" icone={Factory} titulo="Produção do período" valor={ind.produzidas.toLocaleString("pt-BR")} detalhe="peças de ordens finalizadas" serie={serieP} />}
            {verVendas && <Kpi tom="roxo" icone={ShoppingCart} titulo="Vendas do período" valor={brl(ind.fat)} detalhe={`${ind.qtdVendas} venda(s) concluída(s)`} serie={serieV} />}
            {pode("vendas_todas") && <Kpi tom="verde" icone={CircleDollarSign} titulo="Lucro estimado" valor={brl(ind.lucroBruto)} detalhe="com base nos custos cadastrados" serie={serieV} />}
            {pode("clientes_ler") && <Kpi tom="azul" icone={Users} titulo="Clientes ativos" valor={d!.clientesAtivos.toLocaleString("pt-BR")} detalhe="cadastrados como ativos" serie={[]} />}
            {!pode("producao") && pode("produtos_ler") && <Kpi tom="rosa" icone={Package} titulo="Peças em estoque" valor={ind.estoque.toLocaleString("pt-BR")} detalhe="produtos acabados" serie={[]} />}
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <Painelzinho titulo="Desempenho geral" icone={BarChart3} acao={
              <div className="flex flex-wrap gap-1.5">
                {OPCOES.map((o) => (
                  <button key={o.v} onClick={() => setPreset(o.v)}
                    className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      preset === o.v ? "border-primary bg-primary text-primary-foreground" : "border-secondary/20 bg-secondary-soft text-secondary hover:bg-secondary/15")}>
                    {o.l}
                  </button>
                ))}
              </div>
            }>
              <div className="h-72">
                {ind.fat === 0 && ind.produzidas === 0 ? <Vazio texto="Ainda não há vendas concluídas nem produção finalizada neste período." /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={ind.serie} margin={{ left: -10, right: 4 }}>
                      <defs><linearGradient id="barra" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(var(--primary))" /><stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.65} /></linearGradient></defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="dia" fontSize={12} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                      <YAxis yAxisId="v" fontSize={11} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                      <YAxis yAxisId="p" orientation="right" fontSize={11} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip formatter={(v: number, n) => (n === "Vendas" ? brl(v) : `${v} pç`)} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))" }} />
                      <Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                      <Bar yAxisId="v" dataKey="vendas" name="Vendas" fill="url(#barra)" radius={[6, 6, 0, 0]} maxBarSize={56} />
                      <Line yAxisId="p" dataKey="producao" name="Produção" stroke="hsl(var(--secondary))" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(var(--secondary))" }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Painelzinho>

            <Painelzinho titulo="Produtos mais vendidos" icone={Star}>
              {ind.top.length === 0 ? <Vazio texto="Sem vendas concluídas no período." /> : (
                <ol className="space-y-4">
                  {ind.top.map((t, i) => (
                    <li key={t.nome} className="flex items-center gap-3">
                      <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold", i % 2 ? "bg-secondary text-secondary-foreground" : "bg-primary text-primary-foreground")}>{i + 1}</span>
                      <div className="grid h-11 w-14 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Package className="h-5 w-5" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-sm font-medium">{t.nome}</p>
                          <p className="shrink-0 text-sm font-semibold tabular-nums">{t.quantidade.toLocaleString("pt-BR")} un</p>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-muted"><div className={cn("h-2 rounded-full", i % 2 ? "bg-secondary" : "bg-primary")} style={{ width: `${(t.quantidade / maxTop) * 100}%` }} /></div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Painelzinho>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {verFin ? (
              <Painelzinho titulo="Resumo financeiro" icone={Wallet}>
                <div className="flex items-center gap-4">
                  <div className="relative h-32 w-32 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={[{ v: margem }, { v: 100 - margem }]} dataKey="v" innerRadius={44} outerRadius={60} startAngle={90} endAngle={-270} stroke="none">
                          <Cell fill="hsl(var(--primary))" /><Cell fill="hsl(var(--muted))" />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 grid place-items-center text-center leading-tight">
                      <div><p className="font-display text-2xl font-extrabold">{margem}%</p><p className="text-[11px] text-muted-foreground">margem</p></div>
                    </div>
                  </div>
                  <dl className="min-w-0 flex-1 space-y-2 text-xs sm:text-sm [&_dt]:whitespace-nowrap">
                    <div className="flex justify-between gap-2"><dt className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-success" />Receitas</dt><dd className="tabular-nums">{brl(ind.fat)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-warning" />Custo peças</dt><dd className="tabular-nums">{brl(ind.custoItens)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-primary" />Despesas</dt><dd className="tabular-nums">{brl(ind.despesasPagas)}</dd></div>
                    <div className="flex justify-between gap-2 rounded-lg bg-primary-soft px-2 py-1.5 font-semibold text-primary"><dt>Lucro</dt><dd className="tabular-nums">{brl(ind.resultado)}</dd></div>
                  </dl>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-muted p-2">A receber<p className="text-sm font-semibold">{brl(ind.receber)}</p></div>
                  <div className="rounded-lg bg-muted p-2">A pagar<p className="text-sm font-semibold">{brl(ind.pagar)}</p></div>
                </div>
              </Painelzinho>
            ) : (
              <Painelzinho titulo="Estoque" icone={Package}>
                <p className="font-display text-3xl font-extrabold">{ind.estoque.toLocaleString("pt-BR")}</p>
                <p className="text-sm text-muted-foreground">peças de produtos acabados em estoque</p>
              </Painelzinho>
            )}

            <Painelzinho titulo="Alertas e pendências" icone={AlertTriangle}
              acao={ind.alertas.length > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">{ind.alertas.length}</span>}>
              {ind.alertas.length === 0 ? <Vazio texto="Tudo em ordem por aqui. ✨" /> : (
                <ul className="divide-y">
                  {ind.alertas.map((a, i) => (
                    <li key={i} className="flex items-center gap-3 py-2.5 text-sm font-medium"><a.icone className={cn("h-5 w-5 shrink-0", a.tom)} /><span className="flex-1">{a.texto}</span></li>
                  ))}
                </ul>
              )}
            </Painelzinho>

            <Painelzinho titulo="Ranking da equipe" icone={Trophy}>
              <Tabs defaultValue={pode("vendas_todas") ? "vendas" : "producao"}>
                <TabsList className="mb-2 h-8">
                  {pode("vendas_todas") && <TabsTrigger value="vendas" className="text-xs">Vendas</TabsTrigger>}
                  {pode("producao") && <TabsTrigger value="producao" className="text-xs">Produção</TabsTrigger>}
                </TabsList>
                <TabsContent value="vendas">
                  {ind.vendedores.length === 0 ? <Vazio texto="Sem vendas com vendedor no período." /> : (
                    <Ranking itens={ind.vendedores.map((v) => ({ nome: v.nome, valor: v.total, meta: v.meta, rotulo: brl(v.total) }))} />
                  )}
                </TabsContent>
                <TabsContent value="producao">
                  {ind.producao.length === 0 ? <Vazio texto="Sem registros de produção no período." /> : (
                    <Ranking itens={ind.producao.map((p) => ({ nome: p.nome, valor: p.quantidade, meta: p.meta, rotulo: `${p.quantidade} pç` }))} />
                  )}
                </TabsContent>
              </Tabs>
            </Painelzinho>
          </div>
        </>
      )}
    </div>
  );
}

function Ranking({ itens }: { itens: { nome: string; valor: number; meta: number; rotulo: string }[] }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <ol className="space-y-3">
      {itens.map((it, i) => {
        const pct = it.meta > 0 ? Math.round((it.valor / it.meta) * 100) : null;
        return (
          <li key={it.nome + i} className="flex items-center gap-3 text-sm">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary-soft font-semibold text-secondary">{it.nome.slice(0, 1)}</div>
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2"><span className="truncate font-medium">{it.nome}</span><span className="shrink-0 font-semibold tabular-nums">{pct !== null ? `${pct}% da meta` : it.rotulo}</span></div>
              <div className="mt-1 h-2 rounded-full bg-muted"><div className={cn("h-2 rounded-full", i % 2 ? "bg-secondary" : "bg-primary")} style={{ width: `${Math.min(100, pct ?? (it.valor / max) * 100)}%` }} /></div>
            </div>
            {i === 0 && <Trophy className="h-5 w-5 shrink-0 text-warning" />}
          </li>
        );
      })}
    </ol>
  );
}
