-- Gable · WhatsApp para el propietario.
-- El propietario lo hace todo desde WhatsApp (chat 1:1 con el número de Gable; más adelante, un grupo
-- por reforma). Lo que el equipo escribe en Gable dentro de un tema, o en el chat de la reforma, se pone
-- en una cola de salida con una cabecera que dice de qué se habla («*Cocina · Encimera* #T12»).
-- Lo que el propietario responde entra por el webhook y `wa_route_inbound` lo guarda en su sitio:
--   1. respuesta citando un aviso      → el tema (o chat) de ese aviso
--   2. referencia #T12 en el texto     → ese tema
--   3. aviso enviado en las últimas 24 h → el tema de ese aviso
--   4. si no                           → chat general de su reforma más reciente
-- El envío real lo hace la Edge Function `whatsapp-send`; la recepción, `whatsapp-webhook`.

alter table public.profiles add column if not exists whatsapp_opt_in_at timestamptz;
alter table public.issue_comments add column if not exists channel public.chat_channel not null default 'app';

create type public.wa_status as enum ('pendiente', 'enviado', 'error');

create table public.wa_outbox (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  to_user_id uuid not null references public.profiles (id) on delete cascade,
  to_phone text not null check (to_phone ~ '^\+[1-9][0-9]{7,14}$'),
  header text not null,
  body text not null,
  issue_id uuid references public.issues (id) on delete set null,
  chat_message_id uuid references public.chat_messages (id) on delete set null,
  issue_comment_id uuid references public.issue_comments (id) on delete set null,
  photo_path text,
  status public.wa_status not null default 'pendiente',
  wa_message_id text unique,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index on public.wa_outbox (status, created_at);
create index on public.wa_outbox (to_user_id, sent_at desc);

create table public.wa_inbound (
  id uuid primary key default gen_random_uuid(),
  wa_message_id text not null unique,
  from_phone text not null,
  user_id uuid references public.profiles (id) on delete set null,
  project_id uuid references public.projects (id) on delete cascade,
  issue_id uuid references public.issues (id) on delete set null,
  reason text not null check (reason in ('cita', 'referencia', 'reciente', 'general', 'desconocido')),
  body text,
  created_at timestamptz not null default now()
);
create index on public.wa_inbound (user_id, created_at desc);

grant select on public.wa_outbox, public.wa_inbound to authenticated;
grant all on public.wa_outbox, public.wa_inbound to service_role;
revoke all on public.wa_outbox, public.wa_inbound from anon;
alter table public.wa_outbox enable row level security;
alter table public.wa_inbound enable row level security;
-- Solo el equipo ve el registro; escribe únicamente el servidor (service_role).
create policy wa_outbox_staff on public.wa_outbox for select to authenticated using (public.is_project_staff(project_id));
create policy wa_inbound_staff on public.wa_inbound for select to authenticated using (project_id is not null and public.is_project_staff(project_id));

-- ---------------------------------------------------------------------------
-- Salida: avisos al propietario con cabecera
-- ---------------------------------------------------------------------------
create or replace function public.wa_topic_header(p_issue uuid) returns text
language sql stable security definer set search_path = '' as $$
  select format('*%s · %s* #T%s', coalesce(z.name, 'Toda la casa'), i.title, i.number)
  from public.issues i left join public.zones z on z.id = i.zone_id
  where i.id = p_issue
$$;

-- Encola un aviso para cada propietario de la reforma con móvil y WhatsApp aceptado.
create or replace function public.wa_enqueue(p_project uuid, p_author uuid, p_header text, p_body text,
  p_issue uuid default null, p_chat uuid default null, p_comment uuid default null, p_photo text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_who text;
begin
  -- Solo lo que escribe el equipo sale hacia el propietario.
  if p_author is null or not exists (select 1 from public.project_members m
      where m.project_id = p_project and m.user_id = p_author and m.role <> 'cliente') then
    return;
  end if;
  select split_part(p.full_name, ' ', 1) into v_who from public.profiles p where p.id = p_author;
  insert into public.wa_outbox (project_id, to_user_id, to_phone, header, body, issue_id, chat_message_id, issue_comment_id, photo_path)
  select p_project, pr.id, pr.phone_e164, p_header,
         coalesce(nullif(v_who, '') || ': ', '') || coalesce(nullif(trim(p_body), ''), '📷 Foto'),
         p_issue, p_chat, p_comment, p_photo
  from public.project_members m join public.profiles pr on pr.id = m.user_id
  where m.project_id = p_project and m.role = 'cliente'
    and pr.phone_e164 is not null and pr.whatsapp_opt_in_at is not null;
end $$;

create or replace function public.wa_on_issue_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.channel = 'app' and exists (select 1 from public.issues i where i.id = new.issue_id and i.client_visible and i.deleted_at is null) then
    perform public.wa_enqueue(new.project_id, new.author_id, public.wa_topic_header(new.issue_id), new.body, new.issue_id, null, new.id, new.photo_path);
  end if;
  return null;
end $$;
create trigger trg_issue_comments_wa after insert on public.issue_comments
  for each row execute function public.wa_on_issue_comment();

create or replace function public.wa_on_issue() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Tema nuevo visible para el propietario (o que pasa a ser visible).
  if new.client_visible and new.deleted_at is null and (tg_op = 'INSERT' or not old.client_visible) then
    perform public.wa_enqueue(new.project_id, new.created_by, public.wa_topic_header(new.id),
      coalesce(new.description, new.title), new.id, null, null, new.photo_path);
  end if;
  return null;
end $$;
create trigger trg_issues_wa after insert or update of client_visible on public.issues
  for each row execute function public.wa_on_issue();

create or replace function public.wa_on_chat_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.channel = 'app' and new.kind <> 'sistema' and new.deleted_at is null then
    perform public.wa_enqueue(new.project_id, new.author_id, '*Chat de la reforma*', new.body, null, new.id, null, new.photo_path);
  end if;
  return null;
end $$;
create trigger trg_chat_messages_wa after insert on public.chat_messages
  for each row execute function public.wa_on_chat_message();

revoke execute on function public.wa_enqueue(uuid, uuid, text, text, uuid, uuid, uuid, text),
  public.wa_on_issue_comment(), public.wa_on_issue(), public.wa_on_chat_message() from authenticated, anon, public;

-- ---------------------------------------------------------------------------
-- Entrada: respuesta del propietario → su módulo
-- ---------------------------------------------------------------------------
create or replace function public.wa_route_inbound(p_wa_message_id text, p_from_phone text, p_body text,
  p_context_wa_id text default null, p_photo_path text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid; v_project uuid; v_issue uuid; v_reason text; v_ref int;
  v_out public.wa_outbox; v_row uuid; v_table text;
  -- Un adjunto sin texto lleva un aviso hasta que el webhook enlaza el fichero descargado.
  v_text text := coalesce(nullif(trim(coalesce(p_body, '')), ''), case when p_photo_path is null then '📎 Adjunto enviado por WhatsApp' end);
begin
  if exists (select 1 from public.wa_inbound where wa_message_id = p_wa_message_id) then
    return jsonb_build_object('duplicado', true);
  end if;
  select id into v_user from public.profiles where phone_e164 = p_from_phone;
  if v_user is null then
    insert into public.wa_inbound (wa_message_id, from_phone, reason, body) values (p_wa_message_id, p_from_phone, 'desconocido', p_body);
    return jsonb_build_object('reason', 'desconocido');
  end if;

  -- 1. Respuesta citando un aviso nuestro.
  if p_context_wa_id is not null then
    select * into v_out from public.wa_outbox where wa_message_id = p_context_wa_id and to_user_id = v_user;
    if found then v_project := v_out.project_id; v_issue := v_out.issue_id; v_reason := 'cita'; end if;
  end if;

  -- 2. Referencia #T12 en el texto (en sus reformas, la más reciente primero).
  if v_reason is null then
    v_ref := (regexp_match(coalesce(p_body, ''), '#\s?[Tt]\s?(\d{1,6})'))[1]::int;
    if v_ref is not null then
      select i.project_id, i.id into v_project, v_issue
      from public.issues i join public.project_members m on m.project_id = i.project_id and m.user_id = v_user and m.role = 'cliente'
      where i.number = v_ref and i.client_visible and i.deleted_at is null
      order by (select max(o.sent_at) from public.wa_outbox o where o.project_id = i.project_id and o.to_user_id = v_user) desc nulls last
      limit 1;
      if v_issue is not null then v_reason := 'referencia'; end if;
    end if;
  end if;

  -- 3. Último aviso enviado en las últimas 24 h.
  if v_reason is null then
    select * into v_out from public.wa_outbox
    where to_user_id = v_user and status = 'enviado' and sent_at > now() - interval '24 hours'
    order by sent_at desc limit 1;
    if found then v_project := v_out.project_id; v_issue := v_out.issue_id; v_reason := 'reciente'; end if;
  end if;

  -- 4. Chat general de su reforma más reciente.
  if v_reason is null then
    select m.project_id into v_project from public.project_members m join public.projects p on p.id = m.project_id
    where m.user_id = v_user and m.role = 'cliente' and p.deleted_at is null
    order by p.created_at desc limit 1;
    v_reason := 'general'; v_issue := null;
  end if;

  if v_project is null then
    insert into public.wa_inbound (wa_message_id, from_phone, user_id, reason, body) values (p_wa_message_id, p_from_phone, v_user, 'desconocido', p_body);
    return jsonb_build_object('reason', 'desconocido');
  end if;

  if v_issue is not null then
    insert into public.issue_comments (issue_id, project_id, author_id, body, photo_path, channel)
    values (v_issue, v_project, v_user, v_text, p_photo_path, 'whatsapp') returning id into v_row;
    v_table := 'issue_comments';
  else
    insert into public.chat_messages (project_id, author_id, kind, body, photo_path, channel)
    values (v_project, v_user, case when p_photo_path is null then 'texto' else 'foto' end::public.chat_kind,
            v_text, p_photo_path, 'whatsapp') returning id into v_row;
    v_table := 'chat_messages';
  end if;
  insert into public.wa_inbound (wa_message_id, from_phone, user_id, project_id, issue_id, reason, body)
  values (p_wa_message_id, p_from_phone, v_user, v_project, v_issue, v_reason, p_body);
  return jsonb_build_object('reason', v_reason, 'project_id', v_project, 'issue_id', v_issue, 'table', v_table, 'id', v_row);
end $$;
revoke execute on function public.wa_route_inbound(text, text, text, text, text) from authenticated, anon, public;
grant execute on function public.wa_route_inbound(text, text, text, text, text) to service_role;

-- El propietario acepta (o deja de recibir) WhatsApp en su propio perfil.
create or replace function public.set_whatsapp_opt_in(p_on boolean, p_phone text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  update public.profiles
  set phone_e164 = coalesce(nullif(trim(p_phone), ''), phone_e164),
      whatsapp_opt_in_at = case when p_on then coalesce(whatsapp_opt_in_at, now()) else null end
  where id = auth.uid();
end $$;
revoke execute on function public.set_whatsapp_opt_in(boolean, text) from anon, public;
grant execute on function public.set_whatsapp_opt_in(boolean, text) to authenticated;
