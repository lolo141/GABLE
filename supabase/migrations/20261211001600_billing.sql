-- Gable · Suscripción de cada empresa (Stripe).
-- Cada organización empieza con 14 días de prueba. Los planes solo se diferencian por el número
-- de reformas activas (las finalizadas y archivadas no cuentan). Los propietarios nunca pagan.
-- Sin suscripción activa la empresa sigue viendo y usando sus reformas, pero no puede crear nuevas.

alter table public.organizations
  add column plan text not null default 'prueba' check (plan in ('prueba', 'autonomo', 'estudio', 'empresa')),
  add column subscription_status text not null default 'trialing'
    check (subscription_status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete', 'unpaid')),
  add column trial_ends_at timestamptz not null default (now() + interval '14 days'),
  add column billing_interval text check (billing_interval in ('month', 'year')),
  add column current_period_end timestamptz,
  add column cancel_at_period_end boolean not null default false,
  add column stripe_customer_id text unique,
  add column stripe_subscription_id text unique;

-- Límite de reformas activas por plan (null = sin límite).
create or replace function public.plan_project_limit(p_plan text) returns integer
language sql immutable set search_path = '' as $$
  select case p_plan when 'prueba' then 3 when 'autonomo' then 3 when 'estudio' then 10 else null end
$$;

-- ¿Puede la empresa crear reformas? Prueba vigente, suscripción activa o con un pago fallido reciente.
create or replace function public.org_subscription_ok(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organizations o where o.id = p_org and (
      (o.subscription_status = 'trialing' and o.plan = 'prueba' and o.trial_ends_at > now())
      or o.subscription_status in ('active', 'trialing')  and o.plan <> 'prueba'
      or (o.subscription_status = 'past_due' and coalesce(o.current_period_end, now()) > now() - interval '7 days')
    )
  )
$$;

create or replace function public.org_active_projects(p_org uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.projects p
  where p.org_id = p_org and p.deleted_at is null and p.status not in ('finalizada', 'archivada')
$$;

-- Resumen para la página «Plan y facturación».
create or replace function public.org_billing(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.organizations;
begin
  if not public.is_org_member(p_org) then raise exception 'No perteneces a esta empresa' using errcode = '42501'; end if;
  select * into o from public.organizations where id = p_org;
  return jsonb_build_object(
    'plan', o.plan, 'status', o.subscription_status, 'trial_ends_at', o.trial_ends_at,
    'interval', o.billing_interval, 'current_period_end', o.current_period_end,
    'cancel_at_period_end', o.cancel_at_period_end, 'has_customer', o.stripe_customer_id is not null,
    'active_projects', public.org_active_projects(p_org), 'limit', public.plan_project_limit(o.plan),
    'ok', public.org_subscription_ok(p_org), 'is_admin', public.is_org_admin(p_org));
end $$;
grant execute on function public.org_billing(uuid) to authenticated;

-- Al crear o reactivar una reforma: suscripción válida y dentro del límite del plan.
create or replace function public.enforce_plan_on_projects() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_limit integer; v_plan text;
begin
  if tg_op = 'UPDATE' and not (old.status in ('finalizada', 'archivada') and new.status not in ('finalizada', 'archivada')) then
    return new;
  end if;
  if new.status in ('finalizada', 'archivada') then return new; end if;
  if not public.org_subscription_ok(new.org_id) then
    raise exception 'La prueba gratis ha terminado o la suscripción no está activa. Elige un plan en «Plan y facturación».' using errcode = 'P0001', hint = 'plan';
  end if;
  select plan into v_plan from public.organizations where id = new.org_id;
  v_limit := public.plan_project_limit(v_plan);
  if v_limit is not null and public.org_active_projects(new.org_id) >= v_limit then
    raise exception 'Tu plan admite % reformas activas. Finaliza alguna o cambia de plan en «Plan y facturación».', v_limit using errcode = 'P0001', hint = 'plan';
  end if;
  return new;
end $$;
create trigger trg_projects_plan before insert or update of status on public.projects
  for each row execute function public.enforce_plan_on_projects();

-- Los campos de facturación solo los cambia Stripe (service_role) o la base de datos.
create or replace function public.protect_billing_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and (
       new.plan, new.subscription_status, new.trial_ends_at, new.billing_interval, new.current_period_end,
       new.cancel_at_period_end, new.stripe_customer_id, new.stripe_subscription_id)
     is distinct from (
       old.plan, old.subscription_status, old.trial_ends_at, old.billing_interval, old.current_period_end,
       old.cancel_at_period_end, old.stripe_customer_id, old.stripe_subscription_id) then
    raise exception 'La suscripción solo se cambia desde Stripe' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_orgs_protect_billing before update on public.organizations
  for each row execute function public.protect_billing_columns();
