-- Resumo agregado de frequência por membro.
-- Substitui as ~7 consultas por membro feitas pela listagem de membros por uma única chamada.
CREATE OR REPLACE FUNCTION public.membros_frequencia_resumo(p_group_id uuid)
RETURNS TABLE (
  membro_id uuid,
  presencas bigint,
  presencas_mes bigint,
  presencas_trimestre bigint,
  ausencias_consecutivas integer
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH limites AS (
    SELECT
      (CURRENT_DATE - INTERVAL '30 days')::date AS inicio_mes,
      (CURRENT_DATE - INTERVAL '3 months')::date AS inicio_trimestre
  ),
  ultimas_reunioes AS (
    SELECT r.id, r.data, row_number() OVER (ORDER BY r.data DESC) AS posicao
    FROM public.reunioes r
    WHERE r.group_id = p_group_id
    ORDER BY r.data DESC
    LIMIT 4
  ),
  presencas_grupo AS (
    SELECT p.membro_id, p.reuniao_id, r.data
    FROM public.presencas p
    JOIN public.reunioes r ON r.id = p.reuniao_id
    WHERE p.group_id = p_group_id
  )
  SELECT
    m.id AS membro_id,
    COUNT(pg.membro_id)::bigint AS presencas,
    COUNT(pg.membro_id) FILTER (WHERE pg.data >= (SELECT inicio_mes FROM limites))::bigint AS presencas_mes,
    COUNT(pg.membro_id) FILTER (WHERE pg.data >= (SELECT inicio_trimestre FROM limites))::bigint AS presencas_trimestre,
    COALESCE((
      SELECT MIN(ur.posicao) - 1
      FROM ultimas_reunioes ur
      JOIN public.presencas pc ON pc.reuniao_id = ur.id AND pc.membro_id = m.id
      WHERE pc.group_id = p_group_id
    ), 4)::integer AS ausencias_consecutivas
  FROM public.membros m
  LEFT JOIN presencas_grupo pg ON pg.membro_id = m.id
  WHERE m.group_id = p_group_id
  GROUP BY m.id;
$$;

GRANT EXECUTE ON FUNCTION public.membros_frequencia_resumo(uuid) TO authenticated;
