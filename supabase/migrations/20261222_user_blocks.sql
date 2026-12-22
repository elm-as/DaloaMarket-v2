-- Bloquer une personne (site et application).
-- Une personne bloquée ne peut plus écrire à celle qui l'a bloquée, et inversement.
-- Les messages de l'équipe DaloaMarket et ceux du serveur passent toujours.

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;

revoke all on public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;

-- Chacun voit et gère seulement ses propres blocages : la personne bloquée
-- n'est jamais informée par la base qu'elle l'est.
drop policy if exists "Read own blocks" on public.user_blocks;
create policy "Read own blocks" on public.user_blocks
  for select to authenticated using ((select auth.uid()) = blocker_id);

drop policy if exists "Create own blocks" on public.user_blocks;
create policy "Create own blocks" on public.user_blocks
  for insert to authenticated with check ((select auth.uid()) = blocker_id);

drop policy if exists "Delete own blocks" on public.user_blocks;
create policy "Delete own blocks" on public.user_blocks
  for delete to authenticated using ((select auth.uid()) = blocker_id);

create or replace function public.refuse_blocked_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Serveur (clé de service) : pas d'utilisateur connecté.
  if auth.uid() is null then
    return new;
  end if;

  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = new.sender_id and b.blocked_id = new.receiver_id)
       or (b.blocker_id = new.receiver_id and b.blocked_id = new.sender_id)
  ) and not exists (
    select 1 from public.users u
    where u.id = new.sender_id and u.role in ('admin', 'superadmin')
  ) then
    raise exception 'conversation_fermee' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.refuse_blocked_message() from public, anon, authenticated;

drop trigger if exists refuse_blocked_message on public.messages;
create trigger refuse_blocked_message
  before insert on public.messages
  for each row execute function public.refuse_blocked_message();
