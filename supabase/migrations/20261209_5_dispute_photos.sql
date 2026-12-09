-- Photos jointes à un signalement de commande : privées, un dossier par utilisateur.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dispute-photos', 'dispute-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "dispute photos upload own folder" on storage.objects;
create policy "dispute photos upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'dispute-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "dispute photos read own or admin" on storage.objects;
create policy "dispute photos read own or admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'dispute-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.users u where u.id = (select auth.uid()) and u.role in ('admin', 'superadmin'))
    )
  );
