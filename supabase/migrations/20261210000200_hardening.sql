-- Recomendaciones del linter de Supabase.
alter function public.set_updated_at() set search_path = '';
alter function public.forbid_mutation() set search_path = '';
-- Las funciones de trigger no deben poder llamarse por la API.
revoke execute on function public.handle_new_user() from authenticated, anon, public;
revoke execute on function public.log_activity() from authenticated, anon, public;
