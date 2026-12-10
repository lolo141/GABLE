-- Gable · Enlace de la obra, como en Tricount: el jefe de obra o la arquitecta lo crean y lo
-- comparten por WhatsApp o email. Quien lo abre se une con su nombre y su email (magic link,
-- sin contraseña ni registro). El enlace se puede regenerar para invalidar el anterior.

create table public.project_join_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  code text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 16),
  role public.project_role not null default 'cliente' check (role in ('cliente', 'colaborador')),
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index project_join_links_active_uq on public.project_join_links (project_id, role) where revoked_at is null;

grant select, insert, update on public.project_join_links to authenticated, service_role;
revoke all on public.project_join_links from anon;
alter table public.project_join_links enable row level security;
create policy join_links_select on public.project_join_links for select to authenticated
  using (public.is_project_staff(project_id));
create policy join_links_insert on public.project_join_links for insert to authenticated
  with check (public.can_edit_project(project_id) and created_by = auth.uid());
create policy join_links_update on public.project_join_links for update to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

-- Lo que ve quien abre el enlace antes de unirse: la obra y quién le invita. Nada más.
create or replace function public.join_link_info(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'project_id', p.id,
    'project_name', p.name,
    'city', p.city,
    'role', l.role,
    'invited_by', coalesce(nullif(split_part(pr.full_name, ' ', 1), ''), 'El equipo'),
    'members', (select coalesce(jsonb_agg(split_part(x.full_name, ' ', 1) order by m.role), '[]'::jsonb)
                from public.project_members m join public.profiles x on x.id = m.user_id
                where m.project_id = p.id and x.full_name <> '')
  )
  from public.project_join_links l
  join public.projects p on p.id = l.project_id and p.deleted_at is null
  left join public.profiles pr on pr.id = l.created_by
  where l.code = p_code and l.revoked_at is null;
$$;

-- Sin sesión: deja la invitación preparada para ese email. Al abrir el magic link,
-- claim_invitations() la acepta. Devuelve la obra para redirigir después.
create or replace function public.join_link_request(p_code text, p_name text, p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.project_join_links;
  v_email text := lower(trim(p_email));
  v_name text := nullif(trim(p_name), '');
begin
  select * into l from public.project_join_links where code = p_code and revoked_at is null;
  if l.id is null then raise exception 'Este enlace ya no es válido. Pide uno nuevo a tu equipo.'; end if;
  if v_name is null or length(v_name) > 80 then raise exception 'Escribe tu nombre.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'El email no es válido.'; end if;
  if (select count(*) from public.project_invitations where project_id = l.project_id and accepted_at is null) >= 50 then
    raise exception 'Demasiadas invitaciones pendientes en esta obra.';
  end if;

  update public.project_invitations set full_name = v_name, expires_at = now() + interval '30 days'
    where project_id = l.project_id and lower(email::text) = v_email and accepted_at is null;
  if not found then
    insert into public.project_invitations (project_id, email, full_name, role, org_id, invited_by)
    values (l.project_id, v_email, v_name, l.role,
            case when l.role = 'colaborador' then (select org_id from public.projects where id = l.project_id) end,
            l.created_by);
  end if;
  return l.project_id;
end $$;

-- Con sesión (ya entró antes en Gable en este móvil): se une al momento.
create or replace function public.join_with_link(p_code text, p_name text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l public.project_join_links;
begin
  if auth.uid() is null then raise exception 'Necesitas entrar primero.'; end if;
  select * into l from public.project_join_links where code = p_code and revoked_at is null;
  if l.id is null then raise exception 'Este enlace ya no es válido. Pide uno nuevo a tu equipo.'; end if;
  insert into public.project_members (project_id, user_id, role, org_id, invited_by)
  values (l.project_id, auth.uid(), l.role,
          case when l.role = 'colaborador' then (select org_id from public.projects where id = l.project_id) end,
          l.created_by)
  on conflict (project_id, user_id) do nothing;
  if nullif(trim(p_name), '') is not null then
    update public.profiles set full_name = trim(p_name) where id = auth.uid() and full_name = '';
  end if;
  return l.project_id;
end $$;

revoke execute on function public.join_link_info(text), public.join_link_request(text, text, text), public.join_with_link(text, text) from public;
grant execute on function public.join_link_info(text), public.join_link_request(text, text, text) to anon, authenticated;
grant execute on function public.join_with_link(text, text) to authenticated;
