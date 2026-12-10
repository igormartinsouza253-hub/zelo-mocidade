-- Fecha a leitura anônima das fotos de membros.
-- O bucket era público, então a policy de SELECT não protegia nada.
-- O app passa a pedir URL assinada (createSignedUrl) para usuários logados.

update storage.buckets
set public = false
where id = 'member-photos';

drop policy if exists "Member photos are publicly viewable" on storage.objects;

drop policy if exists "Authenticated users can read member photos" on storage.objects;

create policy "Authenticated users can read member photos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'member-photos'
);
