-- Etapa 2: frequência com número congelado por reunião.
-- membros_presentes = membros presentes no registro da reunião.
-- membros_ativos_no_registro = membros ativos do grupo no dia do registro.
-- A % da reunião sai daqui, então cadastro, inativação ou exclusão posteriores
-- não mudam o número de uma reunião já salva.

alter table public.reunioes
  add column if not exists membros_presentes integer,
  add column if not exists membros_ativos_no_registro integer;

comment on column public.reunioes.membros_presentes is
  'Membros presentes congelados no salvamento da reunião. Visitas e recitativos ficam fora.';
comment on column public.reunioes.membros_ativos_no_registro is
  'Membros ativos do grupo no dia do salvamento. Denominador da % da reunião.';

-- Backfill das reuniões antigas com os dados de hoje.
update public.reunioes r
set membros_presentes = coalesce((
      select count(distinct p.membro_id)
      from public.presencas p
      join public.membros m on m.id = p.membro_id
      where p.reuniao_id = r.id and m.ativo is true
    ), 0),
    membros_ativos_no_registro = coalesce((
      select count(*)
      from public.membros m2
      where m2.group_id = r.group_id and m2.ativo is true
    ), 0)
where r.membros_presentes is null or r.membros_ativos_no_registro is null;
