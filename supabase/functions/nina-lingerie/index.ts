const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (!req.headers.get("Authorization")) return json({ error: "Não autorizado" }, 401);
  try {
    const { mensagens = [], contexto = {} } = await req.json();
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "IA não configurada" }, 500);
    const instrucoes = `Você é a Nina, assistente do CRM Lingerie (fábrica de calcinhas e loja). Responda em português do Brasil, de forma curta, prática e simpática. Use somente os dados abaixo; se faltar informação, diga o que precisa ser cadastrado. Nunca invente números.\nDADOS: ${JSON.stringify(contexto).slice(0, 12000)}`;
    const r = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", stream: true, store: false, reasoning: { effort: "low" },
        instructions: instrucoes,
        input: mensagens.slice(-12).map((m: { role: string; content: string }) => ({ role: m.role, content: String(m.content) })),
      }),
    });
    if (r.status === 429) return json({ resposta: "Muitas perguntas seguidas. Aguarde um pouco e tente de novo." });
    if (r.status === 402) return json({ resposta: "Os créditos de IA acabaram. Adicione créditos para continuar usando a Nina." });
    if (!r.ok || !r.body) { console.error("IA", r.status, await r.text()); return json({ error: "Falha na IA" }, 500); }
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "", texto = "";
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const linhas = buf.split("\n"); buf = linhas.pop() ?? "";
      for (const l of linhas) {
        if (!l.startsWith("data:")) continue;
        const d = l.slice(5).trim(); if (!d || d === "[DONE]") continue;
        try { const ev = JSON.parse(d); if (ev.type === "response.output_text.delta") texto += ev.delta ?? ""; } catch { /* ignora */ }
      }
    }
    return json({ resposta: texto || "Sem resposta." });
  } catch (e) { return json({ error: String(e) }, 500); }
});
