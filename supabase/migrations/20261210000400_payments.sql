-- Gable · Pagos del propietario: calendario de pagos, cuándo se ha pagado y facturas.
-- Versión sencilla previa a las certificaciones (fase c): la dirección facultativa
-- registra los pagos; el propietario los consulta con sus facturas.

create table public.client_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  concept text not null check (length(trim(concept)) > 0),
  amount numeric(14,2) not null check (amount >= 0),          -- base imponible
  vat_pct numeric(5,2) not null default 10 check (vat_pct between 0 and 100),
  total numeric(14,2) generated always as (round(amount * (1 + vat_pct / 100), 2)) stored,
  due_date date,
  paid_at date,
  invoice_number text,
  invoice_path text,
  milestone_id uuid references public.milestones (id) on delete set null,
  sort integer not null default 0,
  client_visible boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.client_payments (project_id, due_date);

create trigger trg_client_payments_updated before update on public.client_payments for each row execute function public.set_updated_at();
create trigger trg_client_payments_activity after insert or update or delete on public.client_payments
  for each row execute function public.log_activity();

create or replace function public.can_see_payment(p_payment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.client_payments c
    where c.id = p_payment and c.deleted_at is null
      and (public.is_project_staff(c.project_id) or (c.client_visible and public.is_project_client(c.project_id)))
  )
$$;

-- Resumen calculado en Postgres (el navegador nunca suma dinero).
create or replace function public.payment_summary(p_project uuid)
returns table (contract_total numeric, paid numeric, pending numeric, overdue numeric, next_due_date date, next_due_total numeric)
language sql stable security definer set search_path = '' as $$
  with v as (
    select c.* from public.client_payments c
    where c.project_id = p_project and c.deleted_at is null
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

grant select, insert, update, delete on public.client_payments to authenticated, service_role;
revoke all on public.client_payments from anon;
grant execute on function public.can_see_payment(uuid), public.payment_summary(uuid) to authenticated;
revoke execute on function public.can_see_payment(uuid), public.payment_summary(uuid) from anon, public;

alter table public.client_payments enable row level security;
create policy client_payments_select on public.client_payments for select to authenticated
  using (public.is_project_staff(project_id)
         or (client_visible and deleted_at is null and public.is_project_client(project_id)));
-- Solo la dirección facultativa registra y edita pagos.
create policy client_payments_write on public.client_payments for all to authenticated
  using (public.is_project_director(project_id)) with check (public.is_project_director(project_id));

-- Facturas en `{project_id}/invoices/{payment_id}/...` con la misma visibilidad que el pago.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $p$
      create policy project_invoices_read on storage.objects for select to authenticated
      using (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'invoices'
             and public.can_see_payment(((storage.foldername(name))[3])::uuid))$p$;
    execute $p$
      create policy project_invoices_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'invoices'
                  and public.is_project_director(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;
