
- Access control: permissions live in `public.areas_do_perfil` (profile → areas) and are checked via `tem_acesso(org, area)` in RLS; frontend menu mirrors it via `minhas_areas` RPC. Why: one source of truth enforced by the database.
- Stock changes only through movement inserts: legacy catalog uses `movimentacoes_estoque`; FS Íntimos catalog uses `stock_movements` (triggers update balances, reject negative stock, and keep history immutable). Why: every movement keeps history.
- Lingerie app lives in `src/pages/lingerie` + `src/components/lingerie`; legacy automotive pages stay unrouted. Why: no destructive removal.
