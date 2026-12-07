import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { UserPlus, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissoes } from "@/hooks/usePermissoes";
import { useAuth } from "@/contexts/AuthContext";
import { PERFIS, labelPerfil, type Perfil } from "@/lib/perfis";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export default function Usuarios() {
  const { orgId, pode, carregando: carregandoPerm } = usePermissoes();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("vendedor");
  const [enviando, setEnviando] = useState(false);

  const usuarios = useQuery({
    queryKey: ["usuarios", orgId],
    enabled: !!orgId && pode("usuarios"),
    queryFn: async () => {
      const [p, r, up] = await Promise.all([
        supabase.from("profiles").select("id, name, email, created_at").eq("org_id", orgId!).order("created_at"),
        supabase.from("user_roles").select("user_id, role").eq("org_id", orgId!),
        supabase.from("user_perfis").select("user_id, perfil").eq("org_id", orgId!),
      ]);
      if (p.error) throw p.error;
      const donos = new Set((r.data ?? []).filter((x) => x.role === "owner" || x.role === "admin").map((x) => x.user_id));
      const perfis = new Map((up.data ?? []).map((x) => [x.user_id, x.perfil as Perfil]));
      return (p.data ?? []).map((u) => ({ ...u, dono: donos.has(u.id), perfil: donos.has(u.id) ? "administrador" : perfis.get(u.id) ?? null }));
    },
  });

  if (carregandoPerm) return null;
  if (!pode("usuarios")) {
    return <p className="text-muted-foreground">Você não tem permissão para gerenciar usuários.</p>;
  }

  const convidar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    const { data, error } = await supabase.functions.invoke("convidar-usuario", {
      body: { email, perfil, org_id: orgId, redirect_to: `${window.location.origin}/definir-senha` },
    });
    setEnviando(false);
    if (error) {
      let msg = error.message;
      if (error instanceof FunctionsHttpError) { try { msg = (await error.context.json()).error ?? msg; } catch { /* mantém */ } }
      toast.error(msg);
      return;
    }
    toast.success(data?.ja_existia ? "Perfil do usuário atualizado" : `Convite enviado para ${email}`);
    setEmail("");
    qc.invalidateQueries({ queryKey: ["usuarios", orgId] });
  };

  const alterarPerfil = async (userId: string, novo: Perfil) => {
    const { error } = await supabase.from("user_perfis").upsert({ user_id: userId, org_id: orgId!, perfil: novo }, { onConflict: "user_id,org_id" });
    if (error) { toast.error(error.message); return; }
    toast.success(`Perfil alterado para ${labelPerfil(novo)}`);
    qc.invalidateQueries({ queryKey: ["usuarios", orgId] });
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold">Usuários e permissões</h1>
        <p className="text-sm text-muted-foreground">Convide sua equipe e defina o que cada pessoa pode acessar.</p>
      </div>

      <Card className="shadow-card">
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><UserPlus className="h-4 w-4 text-primary" />Convidar usuário</CardTitle>
          <CardDescription>A pessoa recebe um e-mail para criar a própria senha.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={convidar} className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <div className="space-y-1.5"><Label htmlFor="conv-email">E-mail</Label><Input id="conv-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Perfil</Label>
              <Select value={perfil} onValueChange={(v) => setPerfil(v as Perfil)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PERFIS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button disabled={enviando}>{enviando ? "Enviando..." : "Enviar convite"}</Button>
          </form>
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader><CardTitle className="text-base">Equipe</CardTitle></CardHeader>
        <CardContent className="divide-y">
          {usuarios.isLoading && <p className="py-4 text-sm text-muted-foreground">Carregando...</p>}
          {usuarios.error && <p className="py-4 text-sm text-destructive">Erro ao carregar usuários.</p>}
          {usuarios.data?.map((u) => (
            <div key={u.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium truncate">{u.name || u.email}{u.id === user?.id && <span className="text-muted-foreground font-normal"> (você)</span>}</p>
                <p className="text-xs text-muted-foreground truncate">{u.email}</p>
              </div>
              {u.dono ? (
                <Badge className="w-fit gap-1 bg-secondary-soft text-secondary hover:bg-secondary-soft"><ShieldCheck className="h-3 w-3" />Administrador (dono)</Badge>
              ) : (
                <Select value={u.perfil ?? undefined} onValueChange={(v) => alterarPerfil(u.id, v as Perfil)}>
                  <SelectTrigger className="sm:w-52"><SelectValue placeholder="Sem perfil — sem acesso" /></SelectTrigger>
                  <SelectContent>{PERFIS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader><CardTitle className="text-base">O que cada perfil acessa</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {PERFIS.map((p) => (
            <div key={p.value} className="rounded-lg border p-3"><p className="font-medium">{p.label}</p><p className="text-sm text-muted-foreground">{p.descricao}</p></div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
