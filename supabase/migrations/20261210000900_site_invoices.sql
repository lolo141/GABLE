-- Gable · Facturas de obra que paga el propietario (Obramat, fontanero, carpintero…).
-- Cualquiera del equipo sube la factura (foto o PDF) y queda «pendiente de abonar».
-- El propietario avisa de que la ha pagado («avisado») y el equipo lo confirma («pagada»).
-- Se guardan en client_payments con kind = 'factura' para tener un único sitio de pagos.

alter table public.client_payments
  add column kind text not null default 'plazo' check (kind in ('plazo', 'factura')),
  add column supplier text,
  add column paid_reported_at timestamptz,
  add column paid_reported_by uuid references public.profiles (id),
  add column paid_reported_note text,
  add column paid_proof_path text;

create index on public.client_payments (project_id, kind) where deleted_at is null;

-- Los plazos los sigue gestionando la dirección; las facturas las sube cualquiera del equipo
-- y las editan (confirmar pago, corregir) la dirección y el jefe de obra.
drop policy client_payments_write on public.client_payments;
create policy client_payments_director on public.client_payments for all to authenticated
  using (public.is_project_director(project_id)) with check (public.is_project_director(project_id));
create policy client_payments_invoice_insert on public.client_payments for insert to authenticated
  with check (kind = 'factura' and public.is_project_staff(project_id) and created_by = auth.uid() and paid_at is null
              and paid_reported_at is null
              and (invoice_path is null or invoice_path like project_id::text || '/invoices/' || id::text || '/%'));
create policy client_payments_invoice_update on public.client_payments for update to authenticated
  using (kind = 'factura' and public.can_edit_project(project_id))
  with check (kind = 'factura' and public.can_edit_project(project_id));

-- El resumen del contrato solo cuenta los plazos; las facturas van aparte.
create or replace function public.payment_summary(p_project uuid)
returns table (contract_total numeric, paid numeric, pending numeric, overdue numeric, next_due_date date, next_due_total numeric)
language sql stable security definer set search_path = '' as $$
  with v as (
    select c.* from public.client_payments c
    where c.project_id = p_project and c.deleted_at is null and c.kind = 'plazo'
      and (public.is_project_staff(p_project) or (c.client_visible and public.is_project_client(p_project)))
  ), nxt as (
    select due_date, total from v where paid_at is null and due_date is not null order by due_date limit 1
  )
  select
    (select round(p.contract_amount * (1 + p.vat_pct / 100), 2) from public.projects p where p.id = p_project),
    coalesce((select sum(total) from v where paid_at is not null), 0),
    coalesce((select sum(total) from v where paid_at is null), 0),
    coalesce((select sum(total) from v where paid_at is null and due_date < current_date), 0),
    (select due_date from nxt),
    (select total from nxt)
  where public.is_project_member(p_project) or public.is_project_staff(p_project)
$$;

create or replace function public.invoice_summary(p_project uuid)
returns table (pending_count integer, pending_total numeric, reported_count integer, reported_total numeric, paid_count integer, paid_total numeric)
language sql stable security definer set search_path = '' as $$
  with v as (
    select c.* from public.client_payments c
    where c.project_id = p_project and c.deleted_at is null and c.kind = 'factura'
      and (public.is_project_staff(p_project) or (c.client_visible and public.is_project_client(p_project)))
  )
  select
    (count(*) filter (where paid_at is null and paid_reported_at is null))::int,
    coalesce(sum(total) filter (where paid_at is null and paid_reported_at is null), 0),
    (count(*) filter (where paid_at is null and paid_reported_at is not null))::int,
    coalesce(sum(total) filter (where paid_at is null and paid_reported_at is not null), 0),
    (count(*) filter (where paid_at is not null))::int,
    coalesce(sum(total) filter (where paid_at is not null), 0)
  from v
  where public.is_project_member(p_project) or public.is_project_staff(p_project)
$$;

-- El propietario avisa de que ha pagado una factura (con nota opcional: «transferencia del día 12»).
create or replace function public.report_invoice_paid(p_payment uuid, p_note text default null, p_proof_path text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.client_payments;
begin
  select * into c from public.client_payments where id = p_payment and deleted_at is null and kind = 'factura';
  if c.id is null or not (c.client_visible and public.is_project_client(c.project_id)) then
    raise exception 'No puedes marcar esta factura.' using errcode = '42501';
  end if;
  if c.paid_at is not null then return; end if;
  if p_proof_path is not null and p_proof_path not like c.project_id::text || '/invoices/' || c.id::text || '/%' then
    raise exception 'Justificante no válido.';
  end if;
  update public.client_payments
    set paid_reported_at = now(), paid_reported_by = auth.uid(), paid_reported_note = nullif(trim(p_note), ''),
        paid_proof_path = coalesce(p_proof_path, paid_proof_path)
    where id = p_payment;
end $$;

-- Avisos en el chat de la obra: factura nueva, pago avisado y pago confirmado.
create or replace function public.invoice_chat_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_who text;
  v_what text;
  v_amount text;
  v_body text;
begin
  if new.kind <> 'factura' or not new.client_visible or new.deleted_at is not null then return null; end if;
  v_what := coalesce(nullif(new.supplier, ''), new.concept);
  v_amount := replace(replace(replace(to_char(new.total, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.') || ' €';
  if tg_op = 'INSERT' then
    select split_part(full_name, ' ', 1) into v_who from public.profiles where id = new.created_by;
    v_body := format('%s ha subido una factura de %s · %s · pendiente de abonar', coalesce(nullif(v_who, ''), 'El equipo'), v_what, v_amount);
  elsif new.paid_at is not null and old.paid_at is null then
    v_body := format('Pago confirmado: factura de %s · %s ✓', v_what, v_amount);
  elsif new.paid_reported_at is not null and old.paid_reported_at is null then
    select split_part(full_name, ' ', 1) into v_who from public.profiles where id = new.paid_reported_by;
    v_body := format('%s ha pagado la factura de %s · %s · falta confirmarlo', coalesce(nullif(v_who, ''), 'El propietario'), v_what, v_amount);
  else
    return null;
  end if;
  insert into public.chat_messages (project_id, author_id, kind, body) values (new.project_id, null, 'sistema', v_body);
  return null;
end $$;
create trigger trg_client_payments_invoice_notice after insert or update of paid_at, paid_reported_at on public.client_payments
  for each row execute function public.invoice_chat_notice();
revoke execute on function public.invoice_chat_notice() from authenticated, anon, public;

grant execute on function public.invoice_summary(uuid), public.report_invoice_paid(uuid, text, text) to authenticated;
revoke execute on function public.invoice_summary(uuid), public.report_invoice_paid(uuid, text, text) from anon, public;

-- Ficheros: el equipo sube la factura; el propietario puede subir el justificante de pago.
-- Ruta: {project_id}/invoices/{payment_id}/...
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists project_invoices_upload on storage.objects';
    execute $p$
      create policy project_invoices_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'invoices' and (
        public.is_project_director(((storage.foldername(name))[1])::uuid)
        or exists (
          select 1 from public.client_payments c
          where c.id = ((storage.foldername(name))[3])::uuid and c.kind = 'factura' and c.deleted_at is null
            and c.project_id = ((storage.foldername(name))[1])::uuid
            and (public.is_project_staff(c.project_id) or (c.client_visible and public.is_project_client(c.project_id)))
        )))$p$;
  end if;
end $$;
