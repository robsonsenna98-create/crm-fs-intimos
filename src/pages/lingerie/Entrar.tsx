import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Marca } from "@/components/lingerie/Marca";

export default function Entrar() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);

  useEffect(() => { if (user) navigate("/dashboard"); }, [user, navigate]);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setCarregando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
    setCarregando(false);
    if (error) {
      toast.error(error.message.includes("Invalid") ? "E-mail ou senha incorretos" : error.message);
      return;
    }
    navigate("/dashboard");
  };

  const esqueci = async () => {
    if (!email.trim()) { toast.error("Digite seu e-mail para redefinir a senha"); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    if (error) toast.error(error.message); else toast.success("Enviamos um link de redefinição para seu e-mail");
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-brand-gradient p-12 text-primary-foreground">
        <p className="font-display text-xl font-bold">CRM Lingerie</p>
        <div className="space-y-4 max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight">Da costura ao caixa, tudo em um só lugar.</h1>
          <p className="text-primary-foreground/85">Produção, estoque, vendas e financeiro da sua fábrica e loja, com o lucro real sempre à vista.</p>
        </div>
        <p className="text-sm text-primary-foreground/70">Acesso somente por convite do administrador.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={entrar} className="w-full max-w-sm space-y-6">
          <Marca />
          <div>
            <h2 className="text-2xl font-bold">Entrar</h2>
            <p className="text-sm text-muted-foreground">Use o e-mail e a senha da sua conta.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="email" type="email" required autoComplete="email" className="pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="senha">Senha</Label>
              <button type="button" onClick={esqueci} className="text-xs text-secondary hover:underline">Esqueceu a senha?</button>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="senha" type="password" required autoComplete="current-password" className="pl-9" value={senha} onChange={(e) => setSenha(e.target.value)} />
            </div>
          </div>
          <Button type="submit" className="w-full shadow-brand" disabled={carregando}>{carregando ? "Entrando..." : "Entrar"}</Button>
          <p className="text-center text-xs text-muted-foreground lg:hidden">Acesso somente por convite do administrador.</p>
        </form>
      </div>
    </div>
  );
}
