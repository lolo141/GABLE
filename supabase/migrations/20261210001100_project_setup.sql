-- Gable · Alta de obra a partir del contrato firmado.
-- El jefe de obra (o la dirección) hace una entrevista corta: tipo de reforma, qué se va a hacer,
-- precio y forma de pago. Los datos se leen del contrato y se guardan con la obra, y los
-- plazos de pago se crean de una vez con setup_project.

alter table public.projects
  add column scope text check (scope in ('integral', 'parcial')),
  add column payment_method text check (length(payment_method) <= 60),
  add column contract_data jsonb,
  add column contract_signed_at date;

-- Configura la obra recién creada: alcance, IVA, forma de pago, fechas, fase actual y plazos de pago.
-- La puede usar quien edita la obra (dirección o jefe de obra), aunque los pagos
-- después solo los gestione la dirección.
create or replace function public.setup_project(
  p_project uuid,
  p_scope text default null,
  p_payment_method text default null,
  p_vat_pct numeric default null,
  p_contract_signed_at date default null,
  p_contract_data jsonb default null,
  p_payments jsonb default '[]'::jsonb,
  p_start_date date default null,
  p_planned_end_date date default null,
  p_current_phase text default null,
  p_next_milestone text default null,
  p_next_milestone_date date default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_vat numeric;
  v_n integer := 0;
  v_base integer;
  r jsonb;
begin
  if not public.can_edit_project(p_project) then
    raise exception 'Solo la dirección o el jefe de obra pueden configurar la obra' using errcode = '42501';
  end if;
  update public.projects set
    scope = coalesce(p_scope, scope),
    payment_method = coalesce(nullif(trim(p_payment_method), ''), payment_method),
    vat_pct = coalesce(p_vat_pct, vat_pct),
    contract_signed_at = coalesce(p_contract_signed_at, contract_signed_at),
    contract_data = coalesce(p_contract_data, contract_data),
    start_date = coalesce(p_start_date, start_date),
    planned_end_date = coalesce(p_planned_end_date, planned_end_date),
    current_phase = coalesce(p_current_phase, current_phase),
    next_milestone = coalesce(p_next_milestone, next_milestone),
    next_milestone_date = coalesce(p_next_milestone_date, next_milestone_date)
  where id = p_project
  returning vat_pct into v_vat;

  select coalesce(max(sort) + 1, 0) into v_base from public.client_payments where project_id = p_project and deleted_at is null;
  for r in select * from jsonb_array_elements(coalesce(p_payments, '[]'::jsonb)) loop
    if coalesce(trim(r->>'concept'), '') = '' or (r->>'amount')::numeric < 0 then
      raise exception 'Plazo de pago no válido' using errcode = '22023';
    end if;
    insert into public.client_payments (project_id, concept, amount, vat_pct, due_date, sort, client_visible, created_by)
    values (p_project, trim(r->>'concept'), round((r->>'amount')::numeric, 2), v_vat, nullif(r->>'due_date', '')::date, v_base + v_n, true, auth.uid());
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.setup_project(uuid, text, text, numeric, date, jsonb, jsonb, date, date, text, text, date) from anon, public;
grant execute on function public.setup_project(uuid, text, text, numeric, date, jsonb, jsonb, date, date, text, text, date) to authenticated;
