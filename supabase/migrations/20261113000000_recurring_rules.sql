-- Cargos que se repiten cada mes (renta, suscripciones) confirmados por la persona. Al llegar el día
-- de cada mes, materialize_recurring() crea el gasto en «por revisar» para que lo apruebe con un toque.
-- Solo agrega una tabla y una función: nada de lo que usa la app Android cambia.
-- Mismo modelo de privacidad que el resto: el hogar lee todo y solo quien lo creó escribe.

create table public.recurring_rules (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households(id) on delete cascade,
  owner_id          uuid not null references auth.users(id),
  merchant          text not null check (length(trim(merchant)) > 0),
  amount            numeric(12,2) not null check (amount > 0),
  card_id           uuid,
  category_id       uuid,
  day_of_month      int not null check (day_of_month between 1 and 31),
  -- Último día para el que ya se creó (o ya existía) el gasto; evita repetirlo.
  last_generated_on date not null,
  created_at        timestamptz not null default now(),
  foreign key (card_id, household_id)     references public.cards (id, household_id),
  foreign key (category_id, household_id) references public.categories (id, household_id)
);

create index recurring_rules_owner_idx on public.recurring_rules (owner_id);

alter table public.recurring_rules enable row level security;

create policy rr_read on public.recurring_rules for select to authenticated
  using (public.is_household_member(household_id));
create policy rr_insert on public.recurring_rules for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
create policy rr_update on public.recurring_rules for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
create policy rr_delete on public.recurring_rules for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Crea los gastos pendientes de este mes de las reglas de quien llama; devuelve cuántos creó.
-- shortcut: solo el mes en curso (si no se abre la app en meses, no se rellenan los anteriores);
-- si ya hay un gasto del mismo comercio a ±10 días, no se duplica y la regla avanza.
create function public.materialize_recurring()
returns int
language plpgsql security invoker
set search_path = public
as $$
declare
  r record;
  v_month_start date := date_trunc('month', current_date)::date;
  v_last_day    int  := extract(day from (v_month_start + interval '1 month - 1 day'))::int;
  v_due         date;
  v_made        int  := 0;
begin
  for r in select * from public.recurring_rules where owner_id = auth.uid() for update loop
    v_due := v_month_start + (least(r.day_of_month, v_last_day) - 1);
    if v_due <= current_date and r.last_generated_on < v_due then
      if not exists (
        select 1 from public.transactions t
        where t.owner_id = r.owner_id
          and lower(trim(t.merchant)) = lower(trim(r.merchant))
          and t.occurred_at between v_due - 10 and v_due + 10
      ) then
        insert into public.transactions
          (household_id, owner_id, card_id, category_id, merchant, amount, occurred_at, source, status)
        values
          (r.household_id, r.owner_id, r.card_id, r.category_id, trim(r.merchant), r.amount, v_due, 'manual', 'pending_review');
        v_made := v_made + 1;
      end if;
      update public.recurring_rules set last_generated_on = v_due where id = r.id;
    end if;
  end loop;
  return v_made;
end
$$;

revoke all on function public.materialize_recurring() from public, anon;
grant execute on function public.materialize_recurring() to authenticated;
