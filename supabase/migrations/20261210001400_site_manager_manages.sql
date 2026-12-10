-- La jefa o jefe de obra gestiona la obra: la crea, invita y lleva pagos y facturas.
-- Lo que antes solo podía la dirección facultativa pasa a can_edit_project (director o jefe_obra).

drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated
  using (public.can_edit_project(id) or public.is_org_admin(org_id))
  with check (public.can_edit_project(id) or public.is_org_admin(org_id));

drop policy if exists project_members_insert on public.project_members;
drop policy if exists project_members_update on public.project_members;
drop policy if exists project_members_delete on public.project_members;
create policy project_members_insert on public.project_members for insert to authenticated
  with check (public.can_edit_project(project_id));
create policy project_members_update on public.project_members for update to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));
create policy project_members_delete on public.project_members for delete to authenticated
  using (public.can_edit_project(project_id));

drop policy if exists invitations_insert on public.project_invitations;
drop policy if exists invitations_update on public.project_invitations;
drop policy if exists invitations_delete on public.project_invitations;
create policy invitations_insert on public.project_invitations for insert to authenticated
  with check (public.can_edit_project(project_id) and invited_by = auth.uid());
create policy invitations_update on public.project_invitations for update to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));
create policy invitations_delete on public.project_invitations for delete to authenticated
  using (public.can_edit_project(project_id));

drop policy if exists client_payments_director on public.client_payments;
create policy client_payments_manager on public.client_payments for all to authenticated
  using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id));

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists project_invoices_upload on storage.objects';
    execute $p$
      create policy project_invoices_upload on storage.objects for insert to authenticated
      with check (bucket_id = 'project-media' and (storage.foldername(name))[2] = 'invoices' and (
        public.can_edit_project(((storage.foldername(name))[1])::uuid)
        or exists (
          select 1 from public.client_payments c
          where c.id = ((storage.foldername(name))[3])::uuid and c.kind = 'factura' and c.deleted_at is null
            and c.project_id = ((storage.foldername(name))[1])::uuid
            and (public.is_project_staff(c.project_id) or (c.client_visible and public.is_project_client(c.project_id)))
        )))$p$;
  end if;
end $$;
