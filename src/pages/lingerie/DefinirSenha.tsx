import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Marca } from "@/components/lingerie/Marca";

/** Usada tanto no convite (primeiro acesso) quanto na redefinição de senha. */
export default function DefinirSenha() {
  const navigate = useNavigate();
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [carregando, setCarregando] = useState(false);
  const convite = window.location.hash.includes("type=invite");

  useEffect(() => {
    const h = window.location.hash;
    if (!h.includes("type=recovery") && !h.includes("type=invite")) navigate("/");
  }, [navigate]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 8) { toast.error("A senha precisa ter pelo menos 8 caracteres"); return; }
    if (senha !== confirma) { toast.error("As senhas não conferem"); return; }
    setCarregando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setCarregando(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Senha definida com sucesso");
    navigate("/dashboard");
  };

  return (
    <div className="grid min-h-screen place-items-center bg-muted/40 p-4">
      <form onSubmit={salvar} className="w-full max-w-sm space-y-5 rounded-2xl border bg-card p-6 shadow-card">
        <Marca />
        <div>
          <h1 className="text-xl font-bold">{convite ? "Bem-vinda! Crie sua senha" : "Nova senha"}</h1>
          <p className="text-sm text-muted-foreground">Mínimo de 8 caracteres.</p>
        </div>
        <div className="space-y-2"><Label htmlFor="s1">Senha</Label><Input id="s1" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="s2">Confirmar senha</Label><Input id="s2" type="password" autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} required /></div>
        <Button className="w-full" disabled={carregando}>{carregando ? "Salvando..." : "Salvar senha"}</Button>
      </form>
    </div>
  );
}
