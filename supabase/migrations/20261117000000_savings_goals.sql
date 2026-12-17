-- Metas de ahorro ("Vacaciones $15,000 para junio"): cuánto falta y cuánto apartar por quincena.
-- Solo agrega una tabla: nada de lo que usa la app Android cambia.
-- Mismo modelo de privacidad que el resto: el hogar lee todo y solo quien la creó escribe.

create table public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  owner_id      uuid not null references auth.users(id),
  name          text not null check (length(trim(name)) between 1 and 60),
  target_amount numeric(12,2) not null check (target_amount > 0),
  saved_amount  numeric(12,2) not null default 0 check (saved_amount >= 0),
  due_on        date not null,
  created_at    timestamptz not null default now()
);

create index savings_goals_owner_idx on public.savings_goals (owner_id);

alter table public.savings_goals enable row level security;

create policy sg_read on public.savings_goals for select to authenticated
  using (public.is_household_member(household_id));
create policy sg_insert on public.savings_goals for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
create policy sg_update on public.savings_goals for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
create policy sg_delete on public.savings_goals for delete to authenticated
  using (owner_id = (select auth.uid()));
