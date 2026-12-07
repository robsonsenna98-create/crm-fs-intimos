import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const PERFIS = ["administrador", "gerente", "vendedor", "producao", "estoquista", "financeiro"];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Não autenticado" }, 401);

    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) return json({ error: "Não autenticado" }, 401);

    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    const perfil = String(body.perfil ?? "");
    const org_id = String(body.org_id ?? "");
    const redirect_to = typeof body.redirect_to === "string" ? body.redirect_to : undefined;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "E-mail inválido" }, 400);
    if (!PERFIS.includes(perfil)) return json({ error: "Perfil inválido" }, 400);
    if (!org_id) return json({ error: "Organização obrigatória" }, 400);

    // Somente administradores podem convidar (checado no banco com a sessão do usuário)
    const { data: pode, error: podeErr } = await userClient.rpc("tem_acesso", { _org: org_id, _area: "usuarios" });
    if (podeErr) return json({ error: podeErr.message }, 400);
    if (!pode) return json({ error: "Apenas administradores podem convidar usuários" }, 403);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: existente } = await admin.from("profiles").select("id, org_id").eq("email", email).maybeSingle();
    let userId = existente?.id as string | undefined;
    if (existente && existente.org_id && existente.org_id !== org_id) {
      return json({ error: "Este e-mail já pertence a outra empresa" }, 409);
    }

    if (!userId) {
      const { data: inv, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { perfil },
        redirectTo: redirect_to,
      });
      if (invErr) return json({ error: invErr.message }, 400);
      userId = inv.user?.id;
      await admin.from("invitations").insert({ org_id, email, role: "member", invited_by: user.id });
    }
    if (!userId) return json({ error: "Não foi possível criar o convite" }, 500);

    const { error: perfilErr } = await admin
      .from("user_perfis")
      .upsert({ user_id: userId, org_id, perfil }, { onConflict: "user_id,org_id" });
    if (perfilErr) return json({ error: perfilErr.message }, 400);

    return json({ success: true, ja_existia: !!existente });
  } catch (err) {
    console.error("convidar-usuario", err);
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
