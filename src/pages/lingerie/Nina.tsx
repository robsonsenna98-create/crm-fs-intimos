import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Cabecalho } from "@/components/lingerie/Cadastro";
import { useVariacoes, nomeVar } from "@/components/lingerie/variacoes";
import { useResumo } from "./Relatorios";

type Msg = { role: "user" | "assistant"; content: string };
const d = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const SUGESTOES = ["Quais peças preciso repor?", "Como está meu lucro nos últimos 30 dias?", "Escreva uma mensagem de WhatsApp para clientes sobre a nova coleção"];

export default function Nina() {
  const { data: r } = useResumo(d(30), d(0));
  const { data: vars = [] } = useVariacoes();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [txt, setTxt] = useState(""); const [carregando, setCarregando] = useState(false);

  const enviar = async (t: string) => {
    if (!t.trim() || carregando) return;
    const novas = [...msgs, { role: "user" as const, content: t }]; setMsgs(novas); setTxt(""); setCarregando(true);
    const contexto = {
      ultimos30dias: r && { faturamento: r.faturamento, vendas: r.nVendas, ticket: r.ticket, lucro: r.lucro, custoPecas: r.custoPecas, despesas: r.despesas, produzidas: r.prod, perdas: r.perdas, maisVendidos: r.top },
      estoqueBaixo: vars.filter((v) => v.estoque <= v.estoque_minimo).slice(0, 40).map((v) => ({ item: nomeVar(v), saldo: v.estoque, minimo: v.estoque_minimo })),
      totalVariacoes: vars.length,
    };
    const { data, error } = await supabase.functions.invoke("nina-lingerie", { body: { mensagens: novas, contexto } });
    setCarregando(false);
    setMsgs([...novas, { role: "assistant", content: error ? "Não consegui responder agora. Tente novamente em instantes." : data?.resposta ?? data?.error ?? "Sem resposta." }]);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Cabecalho titulo="Nina IA" sub="Sua assistente para vendas, estoque e produção" />
      <Card className="flex min-h-[60vh] flex-col p-4">
        <div className="flex-1 space-y-3 overflow-y-auto">
          {msgs.length === 0 && <div className="py-10 text-center"><Sparkles className="mx-auto mb-2 h-8 w-8 text-primary" /><p className="mb-4 text-muted-foreground">Pergunte algo sobre a sua fábrica e loja.</p>
            <div className="flex flex-wrap justify-center gap-2">{SUGESTOES.map((s) => <Button key={s} variant="outline" size="sm" onClick={() => enviar(s)}>{s}</Button>)}</div></div>}
          {msgs.map((m, i) => <div key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}>{m.content}</div>)}
          {carregando && <div className="w-fit rounded-2xl bg-muted px-4 py-2 text-sm text-muted-foreground">Nina está pensando...</div>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); enviar(txt); }}>
          <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Escreva sua pergunta..." className="h-11 flex-1 rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring" />
          <Button type="submit" size="icon" className="h-11 w-11 rounded-full" aria-label="Enviar" disabled={carregando}><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  );
}
