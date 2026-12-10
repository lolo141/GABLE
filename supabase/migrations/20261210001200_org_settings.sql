-- Gable · Personalización por empresa.
-- Cada organización guarda su marca (color principal, color de acento y logo) y sus preferencias:
-- qué bloques ve el propietario y en qué orden, títulos propios, plantillas de trabajos,
-- calendarios de pago y mensaje de bienvenida. Todo en un jsonb para poder crecer sin migraciones.

alter table public.organizations
  add column accent_color text check (accent_color is null or accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 400000);

-- Marca y preferencias que necesita ver cualquiera de la obra (también el propietario,
-- que no pertenece a la organización): solo lo de presentación, nada interno.
create or replace function public.project_branding(p_project uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'org_name', o.name,
    'brand_color', o.brand_color,
    'accent_color', o.accent_color,
    'logo', o.settings->'logo',
    'owner_blocks', o.settings->'owner_blocks',
    'block_titles', o.settings->'block_titles',
    'welcome', o.settings->'welcome'
  )
  from public.projects p join public.organizations o on o.id = p.org_id
  where p.id = p_project and (public.is_project_member(p_project) or public.is_org_member(o.id))
$$;
revoke execute on function public.project_branding(uuid) from anon, public;
grant execute on function public.project_branding(uuid) to authenticated;
