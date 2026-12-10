-- Gable · Fase (a): identidad, organizaciones, obras, roles e invitaciones.
-- Convenciones: tablas y columnas en inglés; valores de enum en español.
-- Importes numeric (nunca float). RLS activada en todas las tablas.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'member');
create type public.project_role as enum ('director', 'jefe_obra', 'colaborador', 'cliente', 'subcontrata');
create type public.project_type as enum ('reforma', 'obra_nueva', 'rehabilitacion', 'otra');
create type public.project_status as enum ('planificada', 'en_curso', 'pausada', 'finalizada', 'archivada');

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email extensions.citext,
  phone_e164 text unique check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_verified_at timestamptz,
  locale text not null default 'es',
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  tax_id text,
  logo_path text,
  brand_color text check (brand_color is null or brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  address text,
  default_retention_pct numeric(5,2) not null default 5 check (default_retention_pct between 0 and 100),
  default_vat_pct numeric(5,2) not null default 10 check (default_vat_pct between 0 and 100),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.organization_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null default 'member',
  job_title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.organization_members (user_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  name text not null check (length(trim(name)) > 0),
  code text,
  type public.project_type not null default 'reforma',
  status public.project_status not null default 'planificada',
  address text,
  city text,
  province text,
  lat numeric(9,6),
  lng numeric(9,6),
  start_date date,
  planned_end_date date,
  actual_end_date date,
  contract_amount numeric(14,2) not null default 0 check (contract_amount >= 0),
  current_phase text,
  next_milestone text,
  next_milestone_date date,
  retention_pct numeric(5,2) not null default 5 check (retention_pct between 0 and 100),
  vat_pct numeric(5,2) not null default 10 check (vat_pct between 0 and 100),
  cover_photo_id uuid, -- FK a photos se añade en la fase (d)
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (planned_end_date is null or start_date is null or planned_end_date >= start_date)
);
create index on public.projects (org_id);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.project_role not null,
  org_id uuid references public.organizations (id), -- organización a la que representa (null para clientes)
  invited_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index on public.project_members (user_id);

create table public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  email extensions.citext not null,
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  full_name text,
  role public.project_role not null,
  org_id uuid references public.organizations (id),
  invited_by uuid references public.profiles (id),
  expires_at timestamptz not null default now() + interval '30 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.project_invitations (email) where accepted_at is null;
create unique index project_invitations_pending_uq
  on public.project_invitations (project_id, email) where accepted_at is null;

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.zones (project_id);

create table public.activity_log (
  id bigint generated always as identity primary key,
  org_id uuid,
  project_id uuid,
  actor_id uuid,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  diff jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_log (project_id, created_at desc);

-- updated_at
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_orgs_updated before update on public.organizations for each row execute function public.set_updated_at();
create trigger trg_org_members_updated before update on public.organization_members for each row execute function public.set_updated_at();
create trigger trg_projects_updated before update on public.projects for each row execute function public.set_updated_at();
create trigger trg_project_members_updated before update on public.project_members for each row execute function public.set_updated_at();
create trigger trg_invitations_updated before update on public.project_invitations for each row execute function public.set_updated_at();
create trigger trg_zones_updated before update on public.zones for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Perfil automático al crear un usuario en Auth
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, phone_e164)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone_e164', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Funciones auxiliares de RLS (security definer: evitan recursión de políticas)
-- ---------------------------------------------------------------------------
create or replace function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = auth.uid()
  )
$$;

create or replace function public.is_org_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = auth.uid() and m.role in ('owner', 'admin')
  )
$$;

create or replace function public.project_role(p_project uuid) returns public.project_role
language sql stable security definer set search_path = '' as $$
  select pm.role from public.project_members pm
  where pm.project_id = p_project and pm.user_id = auth.uid()
$$;

create or replace function public.is_project_member(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project and pm.user_id = auth.uid()
  )
$$;

-- Equipo interno: director, jefe de obra, colaborador o admin de la organización propietaria.
create or replace function public.is_project_staff(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project and pm.user_id = auth.uid()
      and pm.role in ('director', 'jefe_obra', 'colaborador')
  ) or exists (
    select 1 from public.projects p
    join public.organization_members m on m.org_id = p.org_id
    where p.id = p_project and m.user_id = auth.uid() and m.role in ('owner', 'admin')
  )
$$;

create or replace function public.can_edit_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project and pm.user_id = auth.uid()
      and pm.role in ('director', 'jefe_obra')
  )
$$;

create or replace function public.is_project_director(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project and pm.user_id = auth.uid() and pm.role = 'director'
  )
$$;

create or replace function public.is_project_client(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project and pm.user_id = auth.uid() and pm.role = 'cliente'
  )
$$;

-- ¿Comparte el usuario actual alguna obra u organización con p_user?
create or replace function public.shares_context_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members a
    join public.project_members b on b.project_id = a.project_id
    where a.user_id = auth.uid() and b.user_id = p_user
  ) or exists (
    select 1 from public.organization_members a
    join public.organization_members b on b.org_id = a.org_id
    where a.user_id = auth.uid() and b.user_id = p_user
  )
$$;

-- ---------------------------------------------------------------------------
-- Registro de actividad (solo inserción, por trigger)
-- ---------------------------------------------------------------------------
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb;
  v_old jsonb;
  v_project uuid;
  v_org uuid;
  v_entity text;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_old := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;

  if tg_table_name = 'projects' then
    v_project := (v_row ->> 'id')::uuid;
  else
    v_project := (v_row ->> 'project_id')::uuid;
  end if;
  select p.org_id into v_org from public.projects p where p.id = v_project;

  v_entity := coalesce(v_row ->> 'id', concat_ws(':', v_row ->> 'project_id', v_row ->> 'user_id'));

  insert into public.activity_log (org_id, project_id, actor_id, entity_type, entity_id, action, diff)
  values (
    v_org, v_project, auth.uid(), tg_table_name, v_entity, lower(tg_op),
    case
      when tg_op = 'UPDATE' then (
        select jsonb_object_agg(k, jsonb_build_object('de', v_old -> k, 'a', v_row -> k))
        from jsonb_object_keys(v_row) k
        where k not in ('updated_at') and (v_old -> k) is distinct from (v_row -> k)
      )
      else v_row
    end
  );
  return null;
end $$;

create trigger trg_projects_activity after insert or update or delete on public.projects
  for each row execute function public.log_activity();
create trigger trg_project_members_activity after insert or update or delete on public.project_members
  for each row execute function public.log_activity();

create or replace function public.forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'Tabla inmutable: %', tg_table_name using errcode = '42501';
end $$;

create trigger trg_activity_log_immutable before update or delete on public.activity_log
  for each row execute function public.forbid_mutation();

-- ---------------------------------------------------------------------------
-- RPC: crear organización, crear obra, aceptar invitaciones
-- ---------------------------------------------------------------------------
create or replace function public.create_organization(p_name text, p_tax_id text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;
  insert into public.organizations (name, tax_id, created_by)
  values (p_name, p_tax_id, auth.uid()) returning id into v_org;
  insert into public.organization_members (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  return v_org;
end $$;

create or replace function public.create_project(
  p_org uuid,
  p_name text,
  p_type public.project_type default 'reforma',
  p_my_role public.project_role default 'director',
  p_address text default null,
  p_city text default null,
  p_province text default null,
  p_start_date date default null,
  p_planned_end_date date default null,
  p_contract_amount numeric default 0
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
  v_org public.organizations;
begin
  if not public.is_org_member(p_org) then
    raise exception 'No perteneces a esta organización' using errcode = '42501';
  end if;
  if p_my_role not in ('director', 'jefe_obra') then
    raise exception 'Quien crea la obra entra como director o jefe de obra' using errcode = '22023';
  end if;
  select * into v_org from public.organizations where id = p_org;

  insert into public.projects (org_id, name, type, address, city, province, start_date,
                               planned_end_date, contract_amount, retention_pct, vat_pct, created_by)
  values (p_org, p_name, p_type, p_address, p_city, p_province, p_start_date,
          p_planned_end_date, coalesce(p_contract_amount, 0), v_org.default_retention_pct,
          v_org.default_vat_pct, auth.uid())
  returning id into v_project;

  insert into public.project_members (project_id, user_id, role, org_id, invited_by)
  values (v_project, auth.uid(), p_my_role, p_org, auth.uid());
  return v_project;
end $$;

-- Acepta todas las invitaciones pendientes para el email del usuario actual.
-- El magic link demuestra la propiedad del email, así que no hace falta token.
create or replace function public.claim_invitations() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_count integer := 0;
  r public.project_invitations;
begin
  select email into v_email from auth.users where id = auth.uid();
  if v_email is null then
    return 0;
  end if;
  for r in
    select * from public.project_invitations
    where lower(email::text) = lower(v_email) and accepted_at is null and expires_at > now()
    for update
  loop
    insert into public.project_members (project_id, user_id, role, org_id, invited_by)
    values (r.project_id, auth.uid(), r.role, r.org_id, r.invited_by)
    on conflict (project_id, user_id) do nothing;
    update public.project_invitations
      set accepted_at = now(), accepted_by = auth.uid()
      where id = r.id;
    if r.full_name is not null then
      update public.profiles set full_name = r.full_name where id = auth.uid() and full_name = '';
    end if;
    if r.phone_e164 is not null then
      update public.profiles set phone_e164 = r.phone_e164
        where id = auth.uid() and phone_e164 is null
          and not exists (select 1 from public.profiles x where x.phone_e164 = r.phone_e164);
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke insert, update, delete on public.activity_log from authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_invitations enable row level security;
alter table public.zones enable row level security;
alter table public.activity_log enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_context_with(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- organizations (alta solo por RPC create_organization)
create policy orgs_select on public.organizations for select to authenticated
  using (public.is_org_member(id));
create policy orgs_update on public.organizations for update to authenticated
  using (public.is_org_admin(id)) with check (public.is_org_admin(id));

-- organization_members
create policy org_members_select on public.organization_members for select to authenticated
  using (public.is_org_member(org_id));
create policy org_members_insert on public.organization_members for insert to authenticated
  with check (public.is_org_admin(org_id));
create policy org_members_update on public.organization_members for update to authenticated
  using (public.is_org_admin(org_id)) with check (public.is_org_admin(org_id));
create policy org_members_delete on public.organization_members for delete to authenticated
  using (public.is_org_admin(org_id) or user_id = auth.uid());

-- projects (alta solo por RPC create_project)
create policy projects_select on public.projects for select to authenticated
  using (public.is_project_member(id) or public.is_org_admin(org_id));
create policy projects_update on public.projects for update to authenticated
  using (public.is_project_director(id) or public.is_org_admin(org_id))
  with check (public.is_project_director(id) or public.is_org_admin(org_id));

-- project_members
create policy project_members_select on public.project_members for select to authenticated
  using (public.is_project_member(project_id) or public.is_project_staff(project_id));
create policy project_members_insert on public.project_members for insert to authenticated
  with check (public.is_project_director(project_id));
create policy project_members_update on public.project_members for update to authenticated
  using (public.is_project_director(project_id)) with check (public.is_project_director(project_id));
create policy project_members_delete on public.project_members for delete to authenticated
  using (public.is_project_director(project_id));

-- project_invitations: las gestiona el director; el resto del equipo las ve
create policy invitations_select on public.project_invitations for select to authenticated
  using (public.is_project_staff(project_id));
create policy invitations_insert on public.project_invitations for insert to authenticated
  with check (public.is_project_director(project_id) and invited_by = auth.uid());
create policy invitations_update on public.project_invitations for update to authenticated
  using (public.is_project_director(project_id)) with check (public.is_project_director(project_id));
create policy invitations_delete on public.project_invitations for delete to authenticated
  using (public.is_project_director(project_id));

-- zones: las lee cualquiera de la obra (la galería del cliente agrupa por zona)
create policy zones_select on public.zones for select to authenticated
  using (public.is_project_member(project_id) or public.is_project_staff(project_id));
create policy zones_write on public.zones for all to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

-- activity_log: solo lectura para el equipo interno
create policy activity_select on public.activity_log for select to authenticated
  using (project_id is not null and public.is_project_staff(project_id));
