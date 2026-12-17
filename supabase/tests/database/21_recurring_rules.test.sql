begin;
select plan(5);

insert into auth.users (id, email, instance_id, aud, role)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'yo@test.mx', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
       ('bbbbbbbb-0000-0000-0000-000000000002', 'pareja@test.mx', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');

create or replace function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001');
create temp table ctx as select public.create_household('Casa', 'Yo') as hid;
grant all on ctx to authenticated;

insert into public.recurring_rules (household_id, owner_id, merchant, amount, day_of_month, last_generated_on)
select hid, auth.uid(), 'Renta', 8000, 1, current_date - 40 from ctx;
insert into public.recurring_rules (household_id, owner_id, merchant, amount, day_of_month, last_generated_on)
select hid, auth.uid(), 'Gym', 500, 1, current_date - 40 from ctx;
insert into public.transactions (household_id, owner_id, merchant, amount, occurred_at)
select hid, auth.uid(), ' gym ', 500, date_trunc('month', current_date)::date + 2 from ctx;

-- 1) Crea el gasto pendiente de la renta y omite el que ya estaba registrado
select is(public.materialize_recurring(), 1, 'crea solo el gasto que falta');
select is((select count(*)::int from public.transactions where merchant = 'Renta' and status = 'pending_review'), 1,
  'la renta queda en por revisar');

-- 2) Una segunda llamada no repite nada
select is(public.materialize_recurring(), 0, 'no repite el gasto del mes');

-- 3) Quien no es del hogar no crea gastos ni ve las reglas
select pg_temp.act_as('bbbbbbbb-0000-0000-0000-000000000002');
select is(public.materialize_recurring(), 0, 'sin reglas propias no crea gastos');
select is((select count(*)::int from public.recurring_rules), 0, 'quien no es del hogar no ve las reglas');

select * from finish();
rollback;
