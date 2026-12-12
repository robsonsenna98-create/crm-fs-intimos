import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissoes } from "@/hooks/usePermissoes";
import { MENU, labelPerfil } from "@/lib/perfis";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo-lingerie.png";
import renda from "@/assets/renda-sidebar.jpg";

function LogoLateral() {
  return (
    <div className="flex flex-col items-center pt-2 text-center">
      <img src={logo} alt="" width={96} height={96} className="h-28 w-28 object-contain brightness-125 drop-shadow-[0_0_14px_hsl(var(--primary)/0.8)]" />
      <p className="-mt-2 font-display text-2xl font-extrabold leading-none text-sidebar-foreground">CRM</p>
      <p className="font-display text-2xl font-bold italic leading-tight text-sidebar-foreground">Lingerie</p>
      <p className="mt-1 text-[11px] text-sidebar-foreground/70">Fábrica & Loja</p>
    </div>
  );
}

function Navegacao({ onNavigate }: { onNavigate?: () => void }) {
  const { pode } = usePermissoes();
  return (
    <nav className="flex flex-col gap-1">
      {MENU.filter((m) => pode(...m.areas)).map((m) =>
        m.externo ? (
          <a key={m.rota} href={m.rota} target="_blank" rel="noreferrer" onClick={onNavigate}
            className="flex items-center gap-3 rounded-xl px-4 py-2.5 text-[15px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent">
            <m.icone className="h-5 w-5" />{m.titulo}
          </a>
        ) : m.fase ? (
          <div key={m.rota} title="Disponível em breve" className="flex cursor-not-allowed items-center gap-3 rounded-xl px-4 py-2.5 text-[15px] text-sidebar-foreground/45">
            <m.icone className="h-5 w-5" />
            <span className="flex-1">{m.titulo}</span>
            <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-[10px] text-sidebar-foreground/60">Fase {m.fase}</span>
          </div>
        ) : (
          <NavLink key={m.rota} to={m.rota} onClick={onNavigate}
            className={({ isActive }) => cn(
              "flex items-center gap-3 rounded-xl px-4 py-2.5 text-[15px] font-medium transition-colors",
              isActive ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-brand" : "text-sidebar-foreground hover:bg-sidebar-accent",
            )}>
            <m.icone className="h-5 w-5" />{m.titulo}
          </NavLink>
        ),
      )}
    </nav>
  );
}

function Lateral({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="relative flex h-full flex-col gap-6 overflow-hidden bg-sidebar-gradient p-4">
      <LogoLateral />
      <div className="relative z-10 flex-1 overflow-y-auto"><Navegacao onNavigate={onNavigate} /></div>
      <div className="relative z-10 mx-1 mb-24 rounded-2xl border border-sidebar-border p-4 text-center">
        <p className="font-display text-lg italic leading-snug text-sidebar-foreground">Mais vendas,<br />mais conquistas!</p>
        <p className="text-primary">♥</p>
      </div>
      <img src={renda} alt="" loading="lazy" width={816} height={816} className="pointer-events-none absolute inset-x-0 bottom-0 h-40 w-full object-cover opacity-90 [mask-image:linear-gradient(to_top,black_40%,transparent)]" />
    </div>
  );
}

function BarraTopo({ onMenu }: { onMenu: () => void }) {
  const { profile, signOut } = useAuth();
  const { perfil, pode } = usePermissoes();
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const nome = profile?.name || profile?.email || "";

  const buscar = (e: React.FormEvent) => {
    e.preventDefault();
    const t = busca.trim().toLowerCase();
    if (!t) return;
    const alvo = MENU.find((m) => pode(...m.areas) && m.titulo.toLowerCase().includes(t));
    if (!alvo) { toast.error("Nada encontrado para essa busca"); return; }
    if (alvo.fase) { toast.info(`${alvo.titulo} chega na Fase ${alvo.fase}`); return; }
    if (alvo.externo) { window.open(alvo.rota, "_blank", "noreferrer"); setBusca(""); return; }
    navigate(alvo.rota); setBusca("");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur sm:px-6">
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menu" onClick={onMenu}><Menu className="h-5 w-5" /></Button>
      <form onSubmit={buscar} className="relative max-w-xl flex-1">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no sistema..."
          className="h-11 w-full rounded-full border bg-background pl-11 pr-4 text-sm shadow-card outline-none focus:ring-2 focus:ring-ring" />
      </form>
      <DropdownMenu>
        <DropdownMenuTrigger className="ml-auto flex items-center gap-3 rounded-full py-1 pl-1 pr-2 hover:bg-muted">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient font-semibold text-primary-foreground">{nome.slice(0, 1).toUpperCase()}</div>
          <div className="hidden text-left leading-tight sm:block">
            <p className="text-sm font-semibold">{nome}</p>
            <p className="text-xs text-muted-foreground">{labelPerfil(perfil)}</p>
          </div>
          <ChevronDown className="hidden h-4 w-4 text-muted-foreground sm:block" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel className="truncate">{profile?.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={async () => { await signOut(); navigate("/"); }}><LogOut className="mr-2 h-4 w-4" />Sair</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

export function LingerieLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  useEffect(() => { if (!loading && !user) navigate("/"); }, [user, loading, navigate]);

  if (loading || !user) {
    return <div className="grid h-screen place-items-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  }
  return (
    <div className="flex min-h-screen w-full bg-muted/50">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 md:block"><Lateral /></aside>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent side="left" className="w-72 border-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Lateral onNavigate={() => setAberto(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraTopo onMenu={() => setAberto(true)} />
        <main className="flex-1 p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
