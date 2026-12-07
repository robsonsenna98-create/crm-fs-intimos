-- Perfis de acesso do CRM Lingerie
CREATE TYPE public.perfil_acesso AS ENUM ('administrador','gerente','vendedor','producao','estoquista','financeiro');

CREATE TABLE public.user_perfis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  perfil public.perfil_acesso NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, org_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_perfis TO authenticated;
GRANT ALL ON public.user_perfis TO service_role;
ALTER TABLE public.user_perfis ENABLE ROW LEVEL SECURITY;

-- Áreas liberadas por perfil (fonte única das permissões)
CREATE OR REPLACE FUNCTION public.areas_do_perfil(_perfil public.perfil_acesso)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _perfil
    WHEN 'administrador' THEN ARRAY['admin','usuarios','produtos_ler','produtos','estoque','producao','funcionarios','funcionarios_ler','clientes','clientes_ler','vendas','vendas_todas','financeiro','relatorios','nina']
    WHEN 'gerente' THEN ARRAY['produtos_ler','produtos','estoque','producao','funcionarios','funcionarios_ler','clientes','clientes_ler','vendas','vendas_todas','relatorios']
    WHEN 'vendedor' THEN ARRAY['produtos_ler','clientes','clientes_ler','vendas']
    WHEN 'producao' THEN ARRAY['produtos_ler','producao','funcionarios_ler']
    WHEN 'estoquista' THEN ARRAY['produtos_ler','estoque']
    WHEN 'financeiro' THEN ARRAY['produtos_ler','financeiro','vendas_todas','clientes_ler','funcionarios_ler','relatorios']
  END
$$;

CREATE OR REPLACE FUNCTION public.meu_perfil(_org uuid)
RETURNS public.perfil_acesso LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND org_id = _org AND role IN ('owner','admin'))
      THEN 'administrador'::public.perfil_acesso
    ELSE (SELECT perfil FROM public.user_perfis WHERE user_id = auth.uid() AND org_id = _org)
  END
$$;

CREATE OR REPLACE FUNCTION public.tem_acesso(_org uuid, _area text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(_area = ANY(public.areas_do_perfil(public.meu_perfil(_org))), false)
$$;

CREATE OR REPLACE FUNCTION public.minhas_areas(_org uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.areas_do_perfil(public.meu_perfil(_org)), ARRAY[]::text[])
$$;

CREATE POLICY "perfis: ver o proprio ou admin" ON public.user_perfis FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.tem_acesso(org_id, 'usuarios'));
CREATE POLICY "perfis: admin cria" ON public.user_perfis FOR INSERT TO authenticated
  WITH CHECK (public.tem_acesso(org_id, 'usuarios'));
CREATE POLICY "perfis: admin altera" ON public.user_perfis FOR UPDATE TO authenticated
  USING (public.tem_acesso(org_id, 'usuarios')) WITH CHECK (public.tem_acesso(org_id, 'usuarios'));
CREATE TRIGGER trg_user_perfis_updated BEFORE UPDATE ON public.user_perfis FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Cadastros
CREATE TABLE public.funcionarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid,
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  telefone text,
  funcao text NOT NULL DEFAULT 'costureira' CHECK (funcao IN ('costureira','cortador','acabamento','qualidade','embalagem','vendedor','gerente','estoquista','financeiro','outro')),
  data_contratacao date,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo','afastado')),
  meta_producao_mensal integer NOT NULL DEFAULT 0 CHECK (meta_producao_mensal >= 0),
  meta_vendas_mensal numeric(12,2) NOT NULL DEFAULT 0 CHECK (meta_vendas_mensal >= 0),
  comissao_percentual numeric(5,2) NOT NULL DEFAULT 0 CHECK (comissao_percentual BETWEEN 0 AND 100),
  salario numeric(12,2) NOT NULL DEFAULT 0 CHECK (salario >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.categorias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, nome)
);

CREATE TABLE public.cores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  hex text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, nome)
);

CREATE TABLE public.tamanhos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, nome)
);

CREATE TABLE public.modelos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  descricao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, nome)
);

CREATE TABLE public.produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  sku text NOT NULL,
  codigo_barras text,
  modelo_id uuid REFERENCES public.modelos(id),
  categoria_id uuid REFERENCES public.categorias(id),
  descricao text,
  composicao text,
  custo_fabricacao numeric(12,2) NOT NULL DEFAULT 0 CHECK (custo_fabricacao >= 0),
  preco_atacado numeric(12,2) NOT NULL DEFAULT 0 CHECK (preco_atacado >= 0),
  preco_varejo numeric(12,2) NOT NULL DEFAULT 0 CHECK (preco_varejo >= 0),
  foto_url text,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, sku)
);
CREATE UNIQUE INDEX produtos_codigo_barras_uk ON public.produtos (org_id, codigo_barras) WHERE codigo_barras IS NOT NULL;

CREATE TABLE public.produto_variacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  produto_id uuid NOT NULL REFERENCES public.produtos(id),
  cor_id uuid NOT NULL REFERENCES public.cores(id),
  tamanho_id uuid NOT NULL REFERENCES public.tamanhos(id),
  sku text,
  codigo_barras text,
  estoque integer NOT NULL DEFAULT 0 CHECK (estoque >= 0),
  estoque_minimo integer NOT NULL DEFAULT 0 CHECK (estoque_minimo >= 0),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (produto_id, cor_id, tamanho_id)
);

CREATE TABLE public.fornecedores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  documento text,
  telefone text,
  email text,
  cidade text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.materiais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  tipo text NOT NULL CHECK (tipo IN ('materia_prima','tecido','elastico','linha','etiqueta','embalagem','outro')),
  unidade text NOT NULL DEFAULT 'un',
  estoque numeric(14,3) NOT NULL DEFAULT 0 CHECK (estoque >= 0),
  estoque_minimo numeric(14,3) NOT NULL DEFAULT 0 CHECK (estoque_minimo >= 0),
  custo_unitario numeric(12,4) NOT NULL DEFAULT 0 CHECK (custo_unitario >= 0),
  fornecedor_id uuid REFERENCES public.fornecedores(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, nome, tipo)
);

CREATE TABLE public.clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  telefone text,
  whatsapp text,
  documento text,
  cidade text,
  endereco text,
  tipo text NOT NULL DEFAULT 'final' CHECK (tipo IN ('final','lojista','revendedor')),
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo')),
  observacoes text,
  vendedor_id uuid REFERENCES public.funcionarios(id),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX clientes_documento_uk ON public.clientes (org_id, documento) WHERE documento IS NOT NULL AND documento <> '';

-- Produção
CREATE TABLE public.ordens_producao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  numero bigint GENERATED BY DEFAULT AS IDENTITY,
  produto_id uuid NOT NULL REFERENCES public.produtos(id),
  variacao_id uuid REFERENCES public.produto_variacoes(id),
  quantidade_planejada integer NOT NULL CHECK (quantidade_planejada > 0),
  quantidade_produzida integer NOT NULL DEFAULT 0 CHECK (quantidade_produzida >= 0),
  perdas integer NOT NULL DEFAULT 0 CHECK (perdas >= 0),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','em_producao','em_revisao','finalizada','cancelada')),
  responsavel_id uuid REFERENCES public.funcionarios(id),
  data_inicio date,
  data_prevista date,
  data_finalizacao timestamptz,
  entrada_estoque_em timestamptz,
  observacoes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.etapas_producao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  ordem_id uuid NOT NULL REFERENCES public.ordens_producao(id),
  etapa text NOT NULL CHECK (etapa IN ('corte','costura','acabamento','qualidade','embalagem')),
  funcionario_id uuid REFERENCES public.funcionarios(id),
  quantidade integer NOT NULL DEFAULT 0 CHECK (quantidade >= 0),
  defeitos integer NOT NULL DEFAULT 0 CHECK (defeitos >= 0),
  data date NOT NULL DEFAULT current_date,
  observacoes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Vendas
CREATE TABLE public.vendas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  numero bigint GENERATED BY DEFAULT AS IDENTITY,
  cliente_id uuid REFERENCES public.clientes(id),
  vendedor_id uuid REFERENCES public.funcionarios(id),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  tipo text NOT NULL DEFAULT 'varejo' CHECK (tipo IN ('varejo','atacado')),
  status text NOT NULL DEFAULT 'pedido' CHECK (status IN ('orcamento','pedido','concluida','cancelada','devolvida')),
  subtotal numeric(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  desconto numeric(12,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
  desconto_autorizado_por uuid,
  total numeric(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  forma_pagamento text,
  parcelas integer NOT NULL DEFAULT 1 CHECK (parcelas >= 1),
  data_venda timestamptz NOT NULL DEFAULT now(),
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.venda_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  venda_id uuid NOT NULL REFERENCES public.vendas(id),
  variacao_id uuid NOT NULL REFERENCES public.produto_variacoes(id),
  quantidade integer NOT NULL CHECK (quantidade > 0),
  preco_unitario numeric(12,2) NOT NULL CHECK (preco_unitario >= 0),
  custo_unitario numeric(12,2) NOT NULL DEFAULT 0 CHECK (custo_unitario >= 0),
  total numeric(12,2) NOT NULL CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  venda_id uuid NOT NULL REFERENCES public.vendas(id),
  forma text NOT NULL CHECK (forma IN ('dinheiro','pix','debito','credito','boleto','transferencia','outro')),
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  parcelas integer NOT NULL DEFAULT 1 CHECK (parcelas >= 1),
  data timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Estoque: histórico de movimentações
CREATE TABLE public.movimentacoes_estoque (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  material_id uuid REFERENCES public.materiais(id),
  variacao_id uuid REFERENCES public.produto_variacoes(id),
  tipo text NOT NULL CHECK (tipo IN ('entrada','saida','transferencia','ajuste','producao','venda','devolucao')),
  quantidade numeric(14,3) NOT NULL CHECK (quantidade <> 0),
  saldo_apos numeric(14,3),
  local_origem text,
  local_destino text,
  motivo text,
  referencia_tipo text,
  referencia_id uuid,
  user_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((material_id IS NOT NULL) <> (variacao_id IS NOT NULL))
);

-- Financeiro
CREATE TABLE public.contas_pagar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  descricao text NOT NULL CHECK (length(trim(descricao)) > 0),
  categoria text NOT NULL DEFAULT 'outros' CHECK (categoria IN ('materia_prima','folha_pagamento','comissao','aluguel','energia','impostos','marketing','manutencao','producao','outros')),
  tipo_despesa text NOT NULL DEFAULT 'variavel' CHECK (tipo_despesa IN ('fixa','variavel')),
  fornecedor_id uuid REFERENCES public.fornecedores(id),
  funcionario_id uuid REFERENCES public.funcionarios(id),
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  vencimento date NOT NULL,
  pago_em date,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','paga','cancelada')),
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.contas_receber (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  descricao text NOT NULL CHECK (length(trim(descricao)) > 0),
  cliente_id uuid REFERENCES public.clientes(id),
  venda_id uuid REFERENCES public.vendas(id),
  parcela integer NOT NULL DEFAULT 1 CHECK (parcela >= 1),
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  vencimento date NOT NULL,
  recebido_em date,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','recebida','cancelada')),
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.comissoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  funcionario_id uuid NOT NULL REFERENCES public.funcionarios(id),
  venda_id uuid REFERENCES public.vendas(id),
  percentual numeric(5,2) NOT NULL DEFAULT 0 CHECK (percentual BETWEEN 0 AND 100),
  valor numeric(12,2) NOT NULL CHECK (valor >= 0),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','paga','cancelada')),
  pago_em date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (funcionario_id, venda_id)
);

-- Índices
CREATE INDEX ON public.produto_variacoes (produto_id);
CREATE INDEX ON public.vendas (org_id, data_venda);
CREATE INDEX ON public.venda_itens (venda_id);
CREATE INDEX ON public.venda_itens (variacao_id);
CREATE INDEX ON public.ordens_producao (org_id, status);
CREATE INDEX ON public.etapas_producao (ordem_id);
CREATE INDEX ON public.movimentacoes_estoque (org_id, created_at);
CREATE INDEX ON public.contas_pagar (org_id, vencimento);
CREATE INDEX ON public.contas_receber (org_id, vencimento);

-- Grants, RLS, políticas padrão e updated_at
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('funcionarios','funcionarios_ler','funcionarios'),
    ('categorias','produtos_ler','produtos'),
    ('cores','produtos_ler','produtos'),
    ('tamanhos','produtos_ler','produtos'),
    ('modelos','produtos_ler','produtos'),
    ('produtos','produtos_ler','produtos'),
    ('produto_variacoes','produtos_ler','produtos'),
    ('fornecedores','estoque','estoque'),
    ('materiais','estoque','estoque'),
    ('clientes','clientes_ler','clientes'),
    ('ordens_producao','producao','producao'),
    ('etapas_producao','producao','producao'),
    ('contas_pagar','financeiro','financeiro'),
    ('contas_receber','financeiro','financeiro'),
    ('comissoes','financeiro','financeiro')
  ) AS t(tbl, ler, escrever) LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', r.tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', r.tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tbl);
    EXECUTE format('CREATE POLICY "ler" ON public.%I FOR SELECT TO authenticated USING (public.tem_acesso(org_id, %L))', r.tbl, r.ler);
    EXECUTE format('CREATE POLICY "criar" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.tem_acesso(org_id, %L))', r.tbl, r.escrever);
    EXECUTE format('CREATE POLICY "alterar" ON public.%I FOR UPDATE TO authenticated USING (public.tem_acesso(org_id, %L)) WITH CHECK (public.tem_acesso(org_id, %L))', r.tbl, r.escrever, r.escrever);
    EXECUTE format('CREATE POLICY "excluir admin" ON public.%I FOR DELETE TO authenticated USING (public.tem_acesso(org_id, %L))', r.tbl, 'admin');
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', r.tbl, r.tbl);
  END LOOP;
END $$;

-- Vendas: vendedor vê só as próprias
CREATE OR REPLACE FUNCTION public.pode_ver_venda(_venda uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.vendas v WHERE v.id = _venda AND
    (public.tem_acesso(v.org_id,'vendas_todas') OR (public.tem_acesso(v.org_id,'vendas') AND v.user_id = auth.uid())))
$$;
CREATE OR REPLACE FUNCTION public.pode_editar_venda(_venda uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.vendas v WHERE v.id = _venda AND public.tem_acesso(v.org_id,'vendas') AND
    (v.user_id = auth.uid() OR public.tem_acesso(v.org_id,'vendas_todas')))
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendas, public.venda_itens, public.pagamentos TO authenticated;
GRANT ALL ON public.vendas, public.venda_itens, public.pagamentos TO service_role;
ALTER TABLE public.vendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venda_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ler" ON public.vendas FOR SELECT TO authenticated
  USING (public.tem_acesso(org_id,'vendas_todas') OR (public.tem_acesso(org_id,'vendas') AND user_id = auth.uid()));
CREATE POLICY "criar" ON public.vendas FOR INSERT TO authenticated
  WITH CHECK (public.tem_acesso(org_id,'vendas') AND user_id = auth.uid());
CREATE POLICY "alterar" ON public.vendas FOR UPDATE TO authenticated
  USING (public.tem_acesso(org_id,'vendas') AND (user_id = auth.uid() OR public.tem_acesso(org_id,'vendas_todas')))
  WITH CHECK (public.tem_acesso(org_id,'vendas'));
CREATE POLICY "excluir admin" ON public.vendas FOR DELETE TO authenticated USING (public.tem_acesso(org_id,'admin'));
CREATE TRIGGER trg_vendas_updated BEFORE UPDATE ON public.vendas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "ler" ON public.venda_itens FOR SELECT TO authenticated USING (public.pode_ver_venda(venda_id));
CREATE POLICY "criar" ON public.venda_itens FOR INSERT TO authenticated WITH CHECK (public.pode_editar_venda(venda_id));
CREATE POLICY "alterar" ON public.venda_itens FOR UPDATE TO authenticated USING (public.pode_editar_venda(venda_id)) WITH CHECK (public.pode_editar_venda(venda_id));
CREATE POLICY "excluir admin" ON public.venda_itens FOR DELETE TO authenticated USING (public.tem_acesso(org_id,'admin'));

CREATE POLICY "ler" ON public.pagamentos FOR SELECT TO authenticated USING (public.pode_ver_venda(venda_id));
CREATE POLICY "criar" ON public.pagamentos FOR INSERT TO authenticated WITH CHECK (public.pode_editar_venda(venda_id));
CREATE POLICY "alterar" ON public.pagamentos FOR UPDATE TO authenticated USING (public.pode_editar_venda(venda_id)) WITH CHECK (public.pode_editar_venda(venda_id));
CREATE POLICY "excluir admin" ON public.pagamentos FOR DELETE TO authenticated USING (public.tem_acesso(org_id,'admin'));

-- Movimentações: somente inserção (histórico imutável)
GRANT SELECT, INSERT ON public.movimentacoes_estoque TO authenticated;
GRANT ALL ON public.movimentacoes_estoque TO service_role;
ALTER TABLE public.movimentacoes_estoque ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ler" ON public.movimentacoes_estoque FOR SELECT TO authenticated USING (public.tem_acesso(org_id,'estoque'));
CREATE POLICY "criar" ON public.movimentacoes_estoque FOR INSERT TO authenticated WITH CHECK (public.tem_acesso(org_id,'estoque'));

CREATE OR REPLACE FUNCTION public.aplicar_movimentacao_estoque()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_delta numeric; v_saldo numeric; v_org uuid;
BEGIN
  IF NEW.tipo <> 'ajuste' AND NEW.quantidade < 0 THEN
    RAISE EXCEPTION 'A quantidade deve ser positiva' USING ERRCODE = '22023';
  END IF;
  v_delta := CASE NEW.tipo
    WHEN 'entrada' THEN NEW.quantidade WHEN 'producao' THEN NEW.quantidade WHEN 'devolucao' THEN NEW.quantidade
    WHEN 'saida' THEN -NEW.quantidade WHEN 'venda' THEN -NEW.quantidade
    WHEN 'ajuste' THEN NEW.quantidade
    ELSE 0 END;
  IF NEW.material_id IS NOT NULL THEN
    SELECT org_id, estoque + v_delta INTO v_org, v_saldo FROM public.materiais WHERE id = NEW.material_id FOR UPDATE;
  ELSE
    SELECT org_id, estoque + v_delta INTO v_org, v_saldo FROM public.produto_variacoes WHERE id = NEW.variacao_id FOR UPDATE;
  END IF;
  IF v_org IS NULL OR v_org <> NEW.org_id THEN
    RAISE EXCEPTION 'Item de estoque não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF v_saldo < 0 THEN
    RAISE EXCEPTION 'Estoque insuficiente: saldo ficaria %', v_saldo USING ERRCODE = '23514';
  END IF;
  IF NEW.material_id IS NOT NULL THEN
    UPDATE public.materiais SET estoque = v_saldo, updated_at = now() WHERE id = NEW.material_id;
  ELSE
    UPDATE public.produto_variacoes SET estoque = v_saldo::integer, updated_at = now() WHERE id = NEW.variacao_id;
  END IF;
  NEW.saldo_apos := v_saldo;
  NEW.user_id := auth.uid();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_movimentacoes_aplicar BEFORE INSERT ON public.movimentacoes_estoque
  FOR EACH ROW EXECUTE FUNCTION public.aplicar_movimentacao_estoque();

-- Cadastro: cria perfil/organização para usuários convidados e bloqueia cadastro público
DROP TRIGGER IF EXISTS on_auth_user_block_public ON auth.users;
CREATE TRIGGER on_auth_user_block_public BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.block_public_signup();
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Tempo real
ALTER PUBLICATION supabase_realtime ADD TABLE public.vendas;
ALTER PUBLICATION supabase_realtime ADD TABLE public.produto_variacoes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.ordens_producao;
ALTER PUBLICATION supabase_realtime ADD TABLE public.materiais;
ALTER PUBLICATION supabase_realtime ADD TABLE public.contas_pagar;
ALTER PUBLICATION supabase_realtime ADD TABLE public.contas_receber;