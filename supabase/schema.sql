-- =============================================================
-- FutsalFixture · Esquema de base de datos para Supabase
-- Pégalo completo en: Supabase → SQL Editor → New query → Run
-- Es idempotente: puedes ejecutarlo varias veces sin romper nada.
-- =============================================================

create table if not exists public.torneos (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  comparte_hash   text not null unique,
  nombre          text not null,
  data            jsonb not null,           -- el objeto Torneo completo (equipos, partidos, etc.)
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index if not exists torneos_owner_idx on public.torneos (owner_id);

-- Mantener actualizado_en al día
create or replace function public.tocar_actualizado_en()
returns trigger language plpgsql as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists torneos_actualizado_en on public.torneos;
create trigger torneos_actualizado_en
  before update on public.torneos
  for each row execute function public.tocar_actualizado_en();

-- ---------- Seguridad (Row Level Security) ----------
-- Cada organizador solo puede ver y modificar SUS torneos.
alter table public.torneos enable row level security;

drop policy if exists "torneos_select_propios" on public.torneos;
create policy "torneos_select_propios" on public.torneos
  for select to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "torneos_insert_propios" on public.torneos;
create policy "torneos_insert_propios" on public.torneos
  for insert to authenticated with check (owner_id = (select auth.uid()));

drop policy if exists "torneos_update_propios" on public.torneos;
create policy "torneos_update_propios" on public.torneos
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "torneos_delete_propios" on public.torneos;
create policy "torneos_delete_propios" on public.torneos
  for delete to authenticated using (owner_id = (select auth.uid()));

-- ---------- Vista pública por link ----------
-- El público NO puede listar la tabla. Solo puede pedir un torneo
-- concreto si conoce su hash (el link compartido).
create or replace function public.obtener_torneo_publico(p_hash text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select data from public.torneos where comparte_hash = p_hash limit 1;
$$;

revoke all on function public.obtener_torneo_publico(text) from public;
grant execute on function public.obtener_torneo_publico(text) to anon, authenticated;
