-- Busca textual das telas /busca e das sugestões do topbar usa ILIKE '%termo%',
-- que não aproveita índices btree. Índices trigram tornam essas consultas indexáveis.
create extension if not exists pg_trgm;

-- Alguns ambientes instalam pg_trgm no schema extensions; cobre os dois casos.
set search_path = public, extensions;

create index if not exists idx_membros_nome_trgm
  on public.membros using gin (nome gin_trgm_ops);

create index if not exists idx_membros_telefone_trgm
  on public.membros using gin (telefone gin_trgm_ops);

create index if not exists idx_membros_faixa_etaria_trgm
  on public.membros using gin (faixa_etaria gin_trgm_ops);

create index if not exists idx_reunioes_tema_trgm
  on public.reunioes using gin (tema gin_trgm_ops);

create index if not exists idx_notas_titulo_trgm
  on public.notas using gin (titulo gin_trgm_ops);

create index if not exists idx_notas_conteudo_trgm
  on public.notas using gin (conteudo gin_trgm_ops);
