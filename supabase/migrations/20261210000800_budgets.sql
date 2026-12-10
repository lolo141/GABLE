-- Gable · Fase (b): presupuesto por capítulos y partidas, importable desde BC3.
-- Una obra puede tener varias versiones de presupuesto; solo una es la vigente y su total
-- (sin IVA) pasa a ser el importe de contrato de la obra. El propietario solo ve totales
-- por capítulo con IVA, a través de client_budget_summary().

create type public.budget_source as enum ('bc3', 'manual', 'copia');

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  version integer not null default 1,
  is_current boolean not null default false,
  source public.budget_source not null default 'manual',
  bc3_file_path text,
  bc3_meta jsonb not null default '{}'::jsonb,
  total_amount numeric(14,2) not null default 0,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (project_id, version)
);
create unique index budgets_one_current on public.budgets (project_id) where is_current and deleted_at is null;

create table public.budget_chapters (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.budgets (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  parent_id uuid references public.budget_chapters (id) on delete cascade,
  code text not null default '',
  title text not null check (length(trim(title)) > 0),
  sort integer not null default 0,
  total_amount numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.budget_chapters (budget_id, parent_id, sort);

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.budgets (id) on delete cascade,
  chapter_id uuid not null references public.budget_chapters (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  code text not null default '',
  unit text not null default '',
  short_description text not null check (length(trim(short_description)) > 0),
  long_description text,
  quantity numeric(14,3) not null default 0,
  unit_price numeric(14,4) not null default 0,
  amount numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.budget_items (chapter_id, sort);
create index on public.budget_items (budget_id);

create trigger trg_budgets_updated before update on public.budgets for each row execute function public.set_updated_at();
create trigger trg_budget_chapters_updated before update on public.budget_chapters for each row execute function public.set_updated_at();
create trigger trg_budget_items_updated before update on public.budget_items for each row execute function public.set_updated_at();
create trigger trg_budgets_activity after insert or update or delete on public.budgets for each row execute function public.log_activity();

-- ---------------------------------------------------------------------------
-- Coherencia: obra y presupuesto los pone la base de datos a partir del padre.
-- ---------------------------------------------------------------------------
create or replace function public.budget_child_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'budget_chapters' then
    if new.parent_id is not null then
      new.budget_id := coalesce((select c.budget_id from public.budget_chapters c where c.id = new.parent_id), new.budget_id);
    end if;
    select b.project_id into new.project_id from public.budgets b where b.id = new.budget_id;
  else
    select c.budget_id, c.project_id into new.budget_id, new.project_id from public.budget_chapters c where c.id = new.chapter_id;
  end if;
  return new;
end $$;
create trigger trg_budget_chapters_before before insert or update on public.budget_chapters for each row execute function public.budget_child_before();
create trigger trg_budget_items_before before insert or update on public.budget_items for each row execute function public.budget_child_before();

create or replace function public.budget_version_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(max(version), 0) + 1 into new.version from public.budgets where project_id = new.project_id;
  return new;
end $$;
create trigger trg_budgets_version before insert on public.budgets for each row execute function public.budget_version_before();

-- ---------------------------------------------------------------------------
-- Totales: capítulos (con subcapítulos) y presupuesto. Si es el vigente, también la obra.
-- ---------------------------------------------------------------------------
create or replace function public.recalc_budget(p_budget uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_total numeric(14,2);
begin
  with recursive tree as (
    select c.id as chapter_id, c.id as ancestor from public.budget_chapters c where c.budget_id = p_budget
    union all
    select c.id, t.ancestor from public.budget_chapters c join tree t on c.parent_id = t.chapter_id
  ), sums as (
    select t.ancestor, coalesce(sum(i.amount), 0) as total
    from tree t left join public.budget_items i on i.chapter_id = t.chapter_id
    group by t.ancestor
  )
  update public.budget_chapters c set total_amount = s.total
  from sums s where c.id = s.ancestor and c.total_amount is distinct from s.total;

  select coalesce(sum(amount), 0) into v_total from public.budget_items where budget_id = p_budget;
  update public.budgets set total_amount = v_total where id = p_budget and total_amount is distinct from v_total;
end $$;

create or replace function public.budget_items_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Durante una importación se recalcula una sola vez al final.
  if coalesce(current_setting('gable.bulk_budget', true), '') = 'on' then return null; end if;
  perform public.recalc_budget(coalesce(new.budget_id, old.budget_id));
  return null;
end $$;
create trigger trg_budget_items_after after insert or update of quantity, unit_price, chapter_id or delete on public.budget_items
  for each row execute function public.budget_items_after();
create trigger trg_budget_chapters_after after update of parent_id or delete on public.budget_chapters
  for each row execute function public.budget_items_after();

create or replace function public.budget_sync_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_current and new.deleted_at is null then
    update public.projects set contract_amount = new.total_amount where id = new.project_id and contract_amount is distinct from new.total_amount;
  end if;
  return null;
end $$;
create trigger trg_budgets_sync_project after insert or update of total_amount, is_current, deleted_at on public.budgets
  for each row execute function public.budget_sync_project();

revoke execute on function public.budget_child_before(), public.budget_version_before(), public.budget_items_after(),
  public.budget_sync_project(), public.recalc_budget(uuid) from authenticated, anon, public;

-- ---------------------------------------------------------------------------
-- Operaciones: importar un árbol completo y marcar la versión vigente.
-- p_tree: [{code, title, chapters: [...], items: [{code, unit, short_description, long_description, quantity, unit_price}]}]
-- ---------------------------------------------------------------------------
create or replace function public.insert_budget_chapters(p_budget uuid, p_parent uuid, p_nodes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb; it jsonb; v_id uuid; v_sort integer := 0; v_isort integer;
begin
  for n in select * from jsonb_array_elements(coalesce(p_nodes, '[]'::jsonb)) loop
    insert into public.budget_chapters (budget_id, parent_id, code, title, sort)
    values (p_budget, p_parent, coalesce(n->>'code', ''), coalesce(nullif(trim(n->>'title'), ''), coalesce(n->>'code', 'Capítulo')), v_sort)
    returning id into v_id;
    v_sort := v_sort + 1;
    v_isort := 0;
    for it in select * from jsonb_array_elements(coalesce(n->'items', '[]'::jsonb)) loop
      insert into public.budget_items (chapter_id, code, unit, short_description, long_description, quantity, unit_price, sort)
      values (v_id, coalesce(it->>'code', ''), coalesce(it->>'unit', ''),
              coalesce(nullif(trim(it->>'short_description'), ''), coalesce(it->>'code', 'Partida')),
              nullif(it->>'long_description', ''), coalesce((it->>'quantity')::numeric, 0), coalesce((it->>'unit_price')::numeric, 0), v_isort);
      v_isort := v_isort + 1;
    end loop;
    perform public.insert_budget_chapters(p_budget, v_id, n->'chapters');
  end loop;
end $$;
revoke execute on function public.insert_budget_chapters(uuid, uuid, jsonb) from authenticated, anon, public;

create or replace function public.import_budget(p_project uuid, p_name text, p_source public.budget_source, p_meta jsonb, p_tree jsonb, p_make_current boolean default true)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.can_edit_project(p_project) then
    raise exception 'Solo la dirección facultativa y el jefe de obra pueden importar presupuestos.' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p_tree, '[]'::jsonb)) = 0 then raise exception 'El presupuesto no tiene capítulos.'; end if;
  insert into public.budgets (project_id, name, source, bc3_meta, created_by)
  values (p_project, coalesce(nullif(trim(p_name), ''), 'Presupuesto'), p_source, coalesce(p_meta, '{}'::jsonb), auth.uid())
  returning id into v_id;
  perform set_config('gable.bulk_budget', 'on', true);
  perform public.insert_budget_chapters(v_id, null, p_tree);
  perform set_config('gable.bulk_budget', 'off', true);
  perform public.recalc_budget(v_id);
  if p_make_current then perform public.set_current_budget(v_id); end if;
  return v_id;
end $$;

create or replace function public.set_current_budget(p_budget uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
begin
  select project_id into v_project from public.budgets where id = p_budget and deleted_at is null;
  if v_project is null or not public.can_edit_project(v_project) then
    raise exception 'No puedes cambiar el presupuesto de esta obra.' using errcode = '42501';
  end if;
  update public.budgets set is_current = false where project_id = v_project and is_current and id <> p_budget;
  update public.budgets set is_current = true where id = p_budget;
end $$;

-- Copia una versión para editarla sin tocar la vigente.
create or replace function public.copy_budget(p_budget uuid, p_name text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.budgets; v_id uuid;
begin
  select * into b from public.budgets where id = p_budget and deleted_at is null;
  if b.id is null or not public.can_edit_project(b.project_id) then
    raise exception 'No puedes copiar este presupuesto.' using errcode = '42501';
  end if;
  insert into public.budgets (project_id, name, source, bc3_meta, created_by)
  values (b.project_id, coalesce(nullif(trim(p_name), ''), b.name || ' (copia)'), 'copia', b.bc3_meta || jsonb_build_object('copied_from', b.id), auth.uid())
  returning id into v_id;
  perform set_config('gable.bulk_budget', 'on', true);
  create temporary table _map (old_id uuid primary key, new_id uuid) on commit drop;
  with recursive t as (
    select c.*, 0 as depth from public.budget_chapters c where c.budget_id = b.id and c.parent_id is null
    union all select c.*, t.depth + 1 from public.budget_chapters c join t on c.parent_id = t.id
  ) insert into _map select id, gen_random_uuid() from t;
  insert into public.budget_chapters (id, budget_id, parent_id, code, title, sort)
  select m.new_id, v_id, pm.new_id, c.code, c.title, c.sort
  from public.budget_chapters c join _map m on m.old_id = c.id left join _map pm on pm.old_id = c.parent_id;
  insert into public.budget_items (chapter_id, code, unit, short_description, long_description, quantity, unit_price, sort)
  select m.new_id, i.code, i.unit, i.short_description, i.long_description, i.quantity, i.unit_price, i.sort
  from public.budget_items i join _map m on m.old_id = i.chapter_id;
  perform set_config('gable.bulk_budget', 'off', true);
  perform public.recalc_budget(v_id);
  return v_id;
end $$;

-- Lo que ve el propietario: capítulos de primer nivel con su total y el IVA de la obra.
create or replace function public.client_budget_summary(p_project uuid)
returns table (code text, title text, sort integer, total numeric, total_with_vat numeric, vat_pct numeric)
language sql stable security definer set search_path = '' as $$
  select c.code, c.title, c.sort, c.total_amount, round(c.total_amount * (1 + p.vat_pct / 100), 2), p.vat_pct
  from public.budgets b
  join public.projects p on p.id = b.project_id
  join public.budget_chapters c on c.budget_id = b.id and c.parent_id is null
  where b.project_id = p_project and b.is_current and b.deleted_at is null
    and (public.is_project_member(p_project) or public.is_project_staff(p_project))
  order by c.sort;
$$;

grant execute on function public.import_budget(uuid, text, public.budget_source, jsonb, jsonb, boolean), public.set_current_budget(uuid),
  public.copy_budget(uuid, text), public.client_budget_summary(uuid) to authenticated;
revoke execute on function public.import_budget(uuid, text, public.budget_source, jsonb, jsonb, boolean), public.set_current_budget(uuid),
  public.copy_budget(uuid, text), public.client_budget_summary(uuid) from anon, public;

-- ---------------------------------------------------------------------------
-- RLS: el equipo ve el presupuesto; editan dirección y jefe de obra. El propietario no
-- accede a las tablas (ni a las partidas): solo a client_budget_summary().
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.budgets, public.budget_chapters, public.budget_items to authenticated, service_role;
revoke all on public.budgets, public.budget_chapters, public.budget_items from anon;
alter table public.budgets enable row level security;
alter table public.budget_chapters enable row level security;
alter table public.budget_items enable row level security;

create policy budgets_select on public.budgets for select to authenticated using (public.is_project_staff(project_id));
create policy budgets_insert on public.budgets for insert to authenticated with check (public.can_edit_project(project_id));
create policy budgets_update on public.budgets for update to authenticated using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));
create policy budgets_delete on public.budgets for delete to authenticated using (public.can_edit_project(project_id) and not is_current);

create policy budget_chapters_select on public.budget_chapters for select to authenticated using (public.is_project_staff(project_id));
create policy budget_chapters_write on public.budget_chapters for all to authenticated
  using (public.can_edit_project(project_id))
  with check (public.can_edit_project((select b.project_id from public.budgets b where b.id = budget_id)));

create policy budget_items_select on public.budget_items for select to authenticated using (public.is_project_staff(project_id));
create policy budget_items_write on public.budget_items for all to authenticated
  using (public.can_edit_project(project_id))
  with check (public.can_edit_project((select c.project_id from public.budget_chapters c where c.id = chapter_id)));
