import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Perfil } from "@/lib/perfis";

export function usePermissoes() {
  const { profile, user } = useAuth();
  const orgId = profile?.org_id ?? null;
  const q = useQuery({
    queryKey: ["permissoes", user?.id, orgId],
    enabled: !!orgId,
    staleTime: 60_000,
    queryFn: async () => {
      const [areas, perfil] = await Promise.all([
        supabase.rpc("minhas_areas", { _org: orgId! }),
        supabase.rpc("meu_perfil", { _org: orgId! }),
      ]);
      if (areas.error) throw areas.error;
      if (perfil.error) throw perfil.error;
      return { areas: (areas.data ?? []) as string[], perfil: (perfil.data ?? null) as Perfil | null };
    },
  });
  const areas = q.data?.areas ?? [];
  return {
    orgId,
    perfil: q.data?.perfil ?? null,
    areas,
    pode: (...a: string[]) => a.length === 0 || a.some((x) => areas.includes(x)),
    carregando: q.isLoading || (!orgId && !!user && !profile),
  };
}
