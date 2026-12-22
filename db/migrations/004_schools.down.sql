-- Goes back to private workspaces only. It never brings back the old rule that any member of a workspace may do anything.
do $$ begin
  if exists (select 1 from checker.workspaces where kind = 'school') then
    raise exception 'schools exist: turn SCHOOLS off instead, or restore a backup from before migration 004';
  end if;
end $$;
drop trigger note_marker on checker.decisions;
drop trigger pupil_in_class on checker.attempts;
drop trigger policy_by_principal on checker.workspaces;
drop trigger keep_principal on checker.memberships;
do $$ declare p record; begin
  for p in select tablename, policyname from pg_policies where schemaname = 'checker' and policyname in ('see','add','edit','remove') loop
    execute format('drop policy %I on checker.%I', p.policyname, p.tablename);
  end loop;
end $$;
drop table checker.markers, checker.invitations, checker.teaching_assignments, checker.role_grants, checker.class_departments, checker.departments;
create or replace function checker.is_member(ws uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from checker.memberships m join checker.workspaces w on w.id = m.workspace_id
     where m.workspace_id = ws and m.user_id = checker.uid() and m.role = 'lead' and w.kind = 'private') $$;
drop function checker.pupil_in_class(), checker.policy_by_principal(), checker.keep_principal(), checker.purge_exam(uuid, text, text), checker.school_progress(),
  checker.school_people(), checker.my_access(), checker.heads_department(uuid, uuid), checker.may_manage(uuid, uuid), checker.may_grant(uuid, text), checker.may_grant_as(uuid, uuid, text),
  checker.drop_ok(uuid, uuid), checker.clear_ok(uuid, uuid), checker.approve_ok(uuid, uuid), checker.paper_ok(uuid, uuid, text), checker.exam_ok(uuid, uuid, text),
  checker.class_ok(uuid, uuid, text), checker.heads(uuid, uuid), checker.teaches(uuid, uuid), checker.leads(uuid), checker.holds(uuid, text), checker.holds_as(uuid, uuid, text),
  checker.owns(uuid), checker.spaces_of(uuid), checker.ws(), checker.has_marked(uuid), checker.note_marker();
revoke update (name, approval) on checker.workspaces from checker_app;
revoke update (status, changed_at) on checker.memberships from checker_app;
revoke update (superseded_at, superseded_reason) on checker.approvals from checker_app;
grant update on checker.approvals to checker_app;
grant delete on checker.classes, checker.students, checker.pages to checker_app;
do $$ declare t text; begin
  foreach t in array array['classes','students','exams','exam_versions','attempts','pages','page_blobs','decisions','approvals','audit_events'] loop
    execute format('create policy member on checker.%I for all to checker_app using (checker.is_member(workspace_id)) with check (checker.is_member(workspace_id))', t);
  end loop;
end $$;
create policy member on checker.workspaces for select to checker_app using (checker.is_member(id));
create policy own on checker.memberships for select to checker_app using (user_id = checker.uid());
alter table checker.audit_events drop column actor_label;
alter table checker.sessions drop column workspace_id;
alter table checker.memberships drop column status, drop column changed_at;
alter table checker.workspaces drop column suspended_at, drop column seats, drop column approval;
