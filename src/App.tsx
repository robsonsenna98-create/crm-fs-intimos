import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OfflineDetector } from "@/components/OfflineDetector";
import { LingerieLayout } from "@/components/lingerie/LingerieLayout";
import Entrar from "./pages/lingerie/Entrar";
import DefinirSenha from "./pages/lingerie/DefinirSenha";
import NotFound from "./pages/NotFound";

const Painel = lazy(() => import("./pages/lingerie/Painel"));
const Usuarios = lazy(() => import("./pages/lingerie/Usuarios"));
const Produtos = lazy(() => import("./pages/lingerie/Produtos"));
const Products = lazy(() => import("./pages/lingerie/Products"));
const Estoque = lazy(() => import("./pages/lingerie/Estoque"));
const Producao = lazy(() => import("./pages/lingerie/Producao"));
const Funcionarios = lazy(() => import("./pages/lingerie/Funcionarios"));
const Clientes = lazy(() => import("./pages/lingerie/Clientes"));
const Vendas = lazy(() => import("./pages/lingerie/Vendas"));
const Financeiro = lazy(() => import("./pages/lingerie/Financeiro"));
const Relatorios = lazy(() => import("./pages/lingerie/Relatorios"));
const Nina = lazy(() => import("./pages/lingerie/Nina"));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false } },
});

function Carregando() {
  return <div className="flex justify-center py-20"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
}
const Rota = ({ children }: { children: React.ReactNode }) => (
  <ErrorBoundary><Suspense fallback={<Carregando />}>{children}</Suspense></ErrorBoundary>
);

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner richColors position="top-right" />
        <OfflineDetector />
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<Entrar />} />
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="/definir-senha" element={<DefinirSenha />} />
              <Route path="/reset-password" element={<DefinirSenha />} />
              <Route element={<LingerieLayout />}>
                <Route path="/dashboard" element={<Rota><Painel /></Rota>} />
                <Route path="/usuarios" element={<Rota><Usuarios /></Rota>} />
                <Route path="/products" element={<Rota><Products /></Rota>} />
                <Route path="/produtos" element={<Rota><Produtos /></Rota>} />
                <Route path="/estoque" element={<Rota><Estoque /></Rota>} />
                <Route path="/producao" element={<Rota><Producao /></Rota>} />
                <Route path="/funcionarios" element={<Rota><Funcionarios /></Rota>} />
                <Route path="/clientes" element={<Rota><Clientes /></Rota>} />
                <Route path="/vendas" element={<Rota><Vendas /></Rota>} />
                <Route path="/financeiro" element={<Rota><Financeiro /></Rota>} />
                <Route path="/relatorios" element={<Rota><Relatorios /></Rota>} />
                <Route path="/nina" element={<Rota><Nina /></Rota>} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
