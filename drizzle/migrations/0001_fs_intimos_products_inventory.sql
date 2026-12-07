CREATE TABLE public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL,
  slug text NOT NULL,
  descricao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_categories_org_slug_key UNIQUE (org_id, slug),
  CONSTRAINT product_categories_org_nome_key UNIQUE (org_id, nome)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_categories TO authenticated;
GRANT ALL ON public.product_categories TO service_role;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_isolation_select ON public.product_categories FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())));
CREATE POLICY org_isolation_write ON public.product_categories FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())))
  WITH CHECK (org_id = public.get_user_org_id((select auth.uid())));
CREATE TRIGGER trg_product_categories_updated BEFORE UPDATE ON public.product_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  nome text NOT NULL,
  descricao text,
  categoria_id uuid REFERENCES public.product_categories(id),
  preco numeric(14,2) NOT NULL DEFAULT 0 CHECK (preco >= 0),
  foto_url text,
  material text,
  ativo boolean NOT NULL DEFAULT true,
  estoque_minimo integer NOT NULL DEFAULT 5 CHECK (estoque_minimo >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_org_nome_key UNIQUE (org_id, nome)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_isolation_select ON public.products FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())));
CREATE POLICY org_isolation_write ON public.products FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())))
  WITH CHECK (org_id = public.get_user_org_id((select auth.uid())));
CREATE INDEX products_org_categoria_idx ON public.products (org_id, categoria_id);
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  produto_id uuid NOT NULL REFERENCES public.products(id),
  cor text NOT NULL DEFAULT 'Única',
  tamanho text NOT NULL DEFAULT 'Único',
  sku text,
  preco numeric(14,2) NOT NULL DEFAULT 0 CHECK (preco >= 0),
  estoque integer NOT NULL DEFAULT 0 CHECK (estoque >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_variants_combination_key UNIQUE (org_id, produto_id, cor, tamanho)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_variants TO authenticated;
GRANT ALL ON public.product_variants TO service_role;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_isolation_select ON public.product_variants FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())));
CREATE POLICY org_isolation_write ON public.product_variants FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())))
  WITH CHECK (org_id = public.get_user_org_id((select auth.uid())));
CREATE UNIQUE INDEX product_variants_org_sku_idx ON public.product_variants (org_id, sku) WHERE sku IS NOT NULL;
CREATE INDEX product_variants_produto_idx ON public.product_variants (produto_id);
CREATE INDEX product_variants_org_estoque_idx ON public.product_variants (org_id, estoque);
CREATE TRIGGER trg_product_variants_updated BEFORE UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  produto_id uuid NOT NULL REFERENCES public.products(id),
  variante_id uuid NOT NULL REFERENCES public.product_variants(id),
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida', 'ajuste')),
  quantidade integer NOT NULL CHECK (quantidade <> 0),
  motivo text,
  saldo_apos integer,
  user_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_isolation_select ON public.stock_movements FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())));
CREATE POLICY org_isolation_write ON public.stock_movements FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id((select auth.uid())))
  WITH CHECK (org_id = public.get_user_org_id((select auth.uid())));
CREATE INDEX stock_movements_org_created_idx ON public.stock_movements (org_id, created_at DESC);
CREATE INDEX stock_movements_variante_idx ON public.stock_movements (variante_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delta integer;
  v_saldo integer;
  v_produto_org uuid;
  v_variante_org uuid;
  v_variante_produto uuid;
BEGIN
  IF NEW.tipo IN ('entrada', 'saida') AND NEW.quantidade <= 0 THEN
    RAISE EXCEPTION 'Entradas e saídas devem ter quantidade positiva' USING ERRCODE = '22023';
  END IF;

  SELECT org_id INTO v_produto_org FROM public.products WHERE id = NEW.produto_id;
  SELECT org_id, produto_id INTO v_variante_org, v_variante_produto
    FROM public.product_variants WHERE id = NEW.variante_id FOR UPDATE;

  IF v_produto_org IS NULL OR v_variante_org IS NULL
     OR v_produto_org <> NEW.org_id OR v_variante_org <> NEW.org_id
     OR v_variante_produto <> NEW.produto_id THEN
    RAISE EXCEPTION 'Produto ou variação não encontrado nesta empresa' USING ERRCODE = 'P0002';
  END IF;

  v_delta := CASE NEW.tipo
    WHEN 'entrada' THEN NEW.quantidade
    WHEN 'saida' THEN -NEW.quantidade
    ELSE NEW.quantidade
  END;

  SELECT estoque + v_delta INTO v_saldo FROM public.product_variants WHERE id = NEW.variante_id;
  IF v_saldo < 0 THEN
    RAISE EXCEPTION 'Estoque insuficiente: saldo ficaria %', v_saldo USING ERRCODE = '23514';
  END IF;

  UPDATE public.product_variants SET estoque = v_saldo WHERE id = NEW.variante_id;
  NEW.saldo_apos := v_saldo;
  NEW.user_id := auth.uid();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.block_stock_movement_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Movimentações de estoque não podem ser alteradas ou excluídas; registre um ajuste' USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_stock_movements_apply BEFORE INSERT ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();
CREATE TRIGGER trg_stock_movements_immutable BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.block_stock_movement_change();
CREATE TRIGGER trg_stock_movements_updated BEFORE UPDATE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY product_photos_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = public.get_user_org_id((select auth.uid()))::text);
CREATE POLICY product_photos_write ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = public.get_user_org_id((select auth.uid()))::text)
  WITH CHECK (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = public.get_user_org_id((select auth.uid()))::text);

INSERT INTO public.product_categories (org_id, nome, slug, descricao)
SELECT o.id, c.nome, c.slug, c.descricao
FROM public.organizations o
CROSS JOIN (VALUES
  ('Lingerie', 'lingerie', 'Peças íntimas em renda e tule'),
  ('Kits', 'kits', 'Kits e combinações de produtos'),
  ('Vibradores', 'vibradores', 'Vibradores e estimuladores'),
  ('Lubrificantes', 'lubrificantes', 'Géis e lubrificantes íntimos'),
  ('Acessórios', 'acessorios', 'Acessórios e itens complementares')
) AS c(nome, slug, descricao)
ON CONFLICT (org_id, slug) DO NOTHING;

WITH catalogo(codigo, categoria_slug, nome, preco, material) AS (VALUES
  (1, 'kits', 'Kit Fetiche Vibrador Ponto G + algema + venda', 30.00::numeric, 'silicone e aço inoxidável'),
  (2, 'kits', 'Kit Vibrador Golfinho + Plug Anal rosa', 27.00::numeric, 'silicone'),
  (3, 'kits', 'Kit Variado Vibradores Feminino 10 itens', 99.00::numeric, 'silicone'),
  (4, 'kits', 'Sex Shop Kit 13 Produtos Eróticos Top Gel', 39.90::numeric, 'silicone e gel'),
  (5, 'kits', 'Kit Sex Shop 9 Produtos Eróticos', 28.00::numeric, 'silicone e gel'),
  (6, 'kits', 'Kit Vibrador Casal Controle Celular + Plug Anal Aço P com Joia', 65.00::numeric, 'silicone e aço inoxidável'),
  (7, 'kits', 'Kit BDSM 10 Peças Couro Bondage', 59.90::numeric, 'couro e aço inoxidável'),
  (8, 'acessorios', 'Plug Anal Coração Jóia Aço Inoxidável vermelho', 26.90::numeric, 'aço inoxidável'),
  (9, 'kits', 'KIT Jogos do Prazer Dado+Baralho+Raspadinhas', 25.90::numeric, 'papel'),
  (10, 'acessorios', 'Perfume Feromônio Masculino Desejo Oculto 15mL', 20.90::numeric, 'essência'),
  (11, 'vibradores', 'Vibrador Varinha Silicone Recarregável roxo', 22.90::numeric, 'silicone'),
  (12, 'acessorios', 'Egg Masculino Magical Kiss', 18.00::numeric, 'silicone'),
  (13, 'lingerie', 'Calcinha Tailandesa Renda e Pérolas vermelha tamanho único', 18.90::numeric, 'renda'),
  (14, 'lingerie', 'Camisola Feminina Renda Busto Decote V vermelha', 47.00::numeric, 'renda'),
  (15, 'lingerie', 'Conjunto Calcinha Fio Dental Renda + Sutiã Sem Bojo Com Aro vermelho', 35.00::numeric, 'renda'),
  (16, 'lingerie', 'Conjunto Lingerie Calcinha e Sutiã Sem Bojo Renda Bicolor preto/vermelho', 27.00::numeric, 'renda'),
  (17, 'lingerie', 'Conjunto Lingerie Trio Tule Saia+Tanga+Sutiã preto', 45.00::numeric, 'tule e renda'),
  (18, 'lingerie', 'Calcinha Caleçon Tanga Shortinho Renda 1 unidade', 15.00::numeric, 'renda'),
  (19, 'lingerie', 'Conjunto Top Calcinha Renda', 26.00::numeric, 'renda'),
  (20, 'lingerie', 'Calcinha Tanga Fio Dental Renda Coração Dourado 1 unidade', 17.00::numeric, 'renda'),
  (21, 'vibradores', 'Mini Vibrador Bala silicone rosa 9 modos', 20.00::numeric, 'silicone'),
  (22, 'vibradores', 'Vibrador Feminino Recarregável Estimulação Dupla Aquecimento 42C rosa', 40.00::numeric, 'silicone'),
  (23, 'vibradores', 'Vibrador Realista com Capa Peniana Silicone', 25.00::numeric, 'silicone'),
  (24, 'vibradores', 'Vibrador Ponto G Personal com Capa Peniana', 25.00::numeric, 'silicone'),
  (25, 'vibradores', 'Vibrador Para Lamber Língua 10 modos USB rosa', 24.90::numeric, 'silicone'),
  (26, 'kits', 'KIT Vibrador Ponto G SPOT + Bullet', 25.90::numeric, 'silicone'),
  (27, 'kits', 'Kit Vibrador Bullet Anel Peniano Recarregável USB', 19.00::numeric, 'silicone'),
  (28, 'lubrificantes', 'Fogozinha Gel Hot Lubrificante Íntimo Top Gel 15ml', 21.00::numeric, 'gel'),
  (29, 'kits', 'Kit Erótico Perereca Assanhada + Gel Anal + Pomadinhas', 28.00::numeric, 'gel e silicone'),
  (30, 'lubrificantes', 'Lubrificante Íntimo Gel Massagem K-Med 2 em 1 50g', 23.00::numeric, 'gel'),
  (31, 'lubrificantes', 'Sempre Virgem 25g Hot Flowers Gel Adstringente', 30.00::numeric, 'gel'),
  (32, 'vibradores', 'Vibrador Sugador Clitoriano', 27.00::numeric, 'silicone'),
  (33, 'vibradores', 'Sugador Língua de Clitóris Recarregável Rosa SX-04', 35.90::numeric, 'silicone')
)
INSERT INTO public.products (org_id, nome, categoria_id, preco, material, ativo, estoque_minimo)
SELECT o.id, c.nome, cat.id, c.preco, c.material, true, 5
FROM public.organizations o
CROSS JOIN catalogo c
JOIN public.product_categories cat ON cat.org_id = o.id AND cat.slug = c.categoria_slug
ON CONFLICT (org_id, nome) DO NOTHING;

WITH catalogo(codigo, nome, cores, tamanhos) AS (VALUES
  (1, 'Kit Fetiche Vibrador Ponto G + algema + venda', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (2, 'Kit Vibrador Golfinho + Plug Anal rosa', ARRAY['Rosa']::text[], ARRAY['Único']::text[]),
  (3, 'Kit Variado Vibradores Feminino 10 itens', ARRAY['Variada']::text[], ARRAY['Único']::text[]),
  (4, 'Sex Shop Kit 13 Produtos Eróticos Top Gel', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (5, 'Kit Sex Shop 9 Produtos Eróticos', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (6, 'Kit Vibrador Casal Controle Celular + Plug Anal Aço P com Joia', ARRAY['Única']::text[], ARRAY['P']::text[]),
  (7, 'Kit BDSM 10 Peças Couro Bondage', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (8, 'Plug Anal Coração Jóia Aço Inoxidável vermelho', ARRAY['Vermelho']::text[], ARRAY['P','M','G']::text[]),
  (9, 'KIT Jogos do Prazer Dado+Baralho+Raspadinhas', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (10, 'Perfume Feromônio Masculino Desejo Oculto 15mL', ARRAY['Única']::text[], ARRAY['15 mL']::text[]),
  (11, 'Vibrador Varinha Silicone Recarregável roxo', ARRAY['Roxo']::text[], ARRAY['Único']::text[]),
  (12, 'Egg Masculino Magical Kiss', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (13, 'Calcinha Tailandesa Renda e Pérolas vermelha tamanho único', ARRAY['Vermelho']::text[], ARRAY['Único']::text[]),
  (14, 'Camisola Feminina Renda Busto Decote V vermelha', ARRAY['Vermelho']::text[], ARRAY['P','M','G','GG']::text[]),
  (15, 'Conjunto Calcinha Fio Dental Renda + Sutiã Sem Bojo Com Aro vermelho', ARRAY['Vermelho']::text[], ARRAY['P','M','G','GG']::text[]),
  (16, 'Conjunto Lingerie Calcinha e Sutiã Sem Bojo Renda Bicolor preto/vermelho', ARRAY['Preto','Vermelho']::text[], ARRAY['M','G','GG']::text[]),
  (17, 'Conjunto Lingerie Trio Tule Saia+Tanga+Sutiã preto', ARRAY['Preto']::text[], ARRAY['P','M','G','GG']::text[]),
  (18, 'Calcinha Caleçon Tanga Shortinho Renda 1 unidade', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (19, 'Conjunto Top Calcinha Renda', ARRAY['Preto','Vermelho','Branco']::text[], ARRAY['P','M','G','GG']::text[]),
  (20, 'Calcinha Tanga Fio Dental Renda Coração Dourado 1 unidade', ARRAY['Dourado']::text[], ARRAY['Único']::text[]),
  (21, 'Mini Vibrador Bala silicone rosa 9 modos', ARRAY['Rosa']::text[], ARRAY['Único']::text[]),
  (22, 'Vibrador Feminino Recarregável Estimulação Dupla Aquecimento 42C rosa', ARRAY['Rosa']::text[], ARRAY['Único']::text[]),
  (23, 'Vibrador Realista com Capa Peniana Silicone', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (24, 'Vibrador Ponto G Personal com Capa Peniana', ARRAY['Rosa','Roxa','Vermelha','Azul']::text[], ARRAY['Único']::text[]),
  (25, 'Vibrador Para Lamber Língua 10 modos USB rosa', ARRAY['Rosa']::text[], ARRAY['Único']::text[]),
  (26, 'KIT Vibrador Ponto G SPOT + Bullet', ARRAY['Rosa','Roxa']::text[], ARRAY['Único']::text[]),
  (27, 'Kit Vibrador Bullet Anel Peniano Recarregável USB', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (28, 'Fogozinha Gel Hot Lubrificante Íntimo Top Gel 15ml', ARRAY['Única']::text[], ARRAY['15 mL']::text[]),
  (29, 'Kit Erótico Perereca Assanhada + Gel Anal + Pomadinhas', ARRAY['Única']::text[], ARRAY['Único']::text[]),
  (30, 'Lubrificante Íntimo Gel Massagem K-Med 2 em 1 50g', ARRAY['Única']::text[], ARRAY['50 g']::text[]),
  (31, 'Sempre Virgem 25g Hot Flowers Gel Adstringente', ARRAY['Única']::text[], ARRAY['25 g']::text[]),
  (32, 'Vibrador Sugador Clitoriano', ARRAY['Roxo','Rosa','Pink']::text[], ARRAY['Único']::text[]),
  (33, 'Sugador Língua de Clitóris Recarregável Rosa SX-04', ARRAY['Rosa']::text[], ARRAY['Único']::text[])
)
INSERT INTO public.product_variants (org_id, produto_id, cor, tamanho, sku, preco, estoque)
SELECT o.id, p.id, co.cor, ta.tamanho,
       'FS-' || lpad(c.codigo::text, 3, '0') || '-' || lpad((((co.ordem_cor - 1) * cardinality(c.tamanhos)) + ta.ordem_tamanho)::text, 2, '0'),
       p.preco, 0
FROM public.organizations o
CROSS JOIN catalogo c
JOIN public.products p ON p.org_id = o.id AND p.nome = c.nome
CROSS JOIN LATERAL unnest(c.cores) WITH ORDINALITY AS co(cor, ordem_cor)
CROSS JOIN LATERAL unnest(c.tamanhos) WITH ORDINALITY AS ta(tamanho, ordem_tamanho)
ON CONFLICT (org_id, produto_id, cor, tamanho) DO NOTHING;

INSERT INTO public.stock_movements (org_id, produto_id, variante_id, tipo, quantidade, motivo)
SELECT v.org_id, v.produto_id, v.id, 'entrada', 5, 'Estoque inicial do catálogo FS Íntimos'
FROM public.product_variants v
JOIN public.products p ON p.id = v.produto_id
WHERE v.sku LIKE 'FS-%'
  AND NOT EXISTS (
    SELECT 1 FROM public.stock_movements sm
    WHERE sm.variante_id = v.id AND sm.motivo = 'Estoque inicial do catálogo FS Íntimos'
  );
