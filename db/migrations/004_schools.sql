-- Schools: an explicit active workspace, departments, scoped roles, teaching assignments and invitations.
-- Replaces the "any member may do anything" policies. A role name on its own gives no access.

alter table checker.workspaces
  add column suspended_at timestamptz,
  add column seats int not null default 50 check (seats between 1 and 2000),
  -- Who gives final approval: the class teacher, or a head of department who did not mark the paper.
  add column approval text not null default 'teacher' check (approval in ('teacher','hod'));
alter table checker.memberships
  add column status text not null default 'active' check (status in ('active','suspended','left')),
  add column changed_at timestamptz;
alter table checker.sessions add column workspace_id uuid references checker.workspaces on delete set null;
-- Kept when the person's account is deleted, so a school's record still says who acted.
alter table checker.audit_events add column actor_label text not null default '';

create table checker.departments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references checker.workspaces on delete cascade,
  name text not null check (name <> ''),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create unique index on checker.departments (workspace_id, lower(name)) where archived_at is null;
create table checker.class_departments (
  workspace_id uuid not null, class_id uuid not null, department_id uuid not null,
  primary key (class_id, department_id),
  foreign key (workspace_id, class_id) references checker.classes (workspace_id, id) on delete cascade,
  foreign key (workspace_id, department_id) references checker.departments (workspace_id, id) on delete cascade
);
create index on checker.class_departments (department_id);

-- memberships.role is the old label and still marks the owner of a private workspace. Schools use only these two tables.
create table checker.role_grants (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null, user_id uuid not null,
  role text not null check (role in ('principal','admin','hod','moderator')),
  department_id uuid,
  granted_by uuid references checker.users on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz, revoked_by uuid references checker.users on delete set null,
  check ((role = 'hod') = (department_id is not null)),
  foreign key (workspace_id, user_id) references checker.memberships (workspace_id, user_id) on delete cascade,
  foreign key (workspace_id, department_id) references checker.departments (workspace_id, id) on delete cascade
);
create unique index on checker.role_grants (workspace_id, user_id, role, coalesce(department_id, '00000000-0000-0000-0000-000000000000')) where revoked_at is null;
create index on checker.role_grants (department_id) where revoked_at is null;
create table checker.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null, user_id uuid not null, class_id uuid not null,
  assigned_by uuid references checker.users on delete set null,
  created_at timestamptz not null default now(),
  ended_at timestamptz, ended_by uuid references checker.users on delete set null,
  foreign key (workspace_id, user_id) references checker.memberships (workspace_id, user_id) on delete cascade,
  foreign key (workspace_id, class_id) references checker.classes (workspace_id, id) on delete cascade
);
create unique index on checker.teaching_assignments (user_id, class_id) where ended_at is null;
create index on checker.teaching_assignments (class_id) where ended_at is null;

-- Everyone who ever entered marks on a paper. decisions.updated_by only knows the last person to save a question,
-- so it cannot tell whether someone is approving their own marking. A trigger fills this; the app role cannot touch it.
create table checker.markers (
  workspace_id uuid not null, attempt_id uuid not null,
  user_id uuid not null references checker.users on delete cascade,
  primary key (attempt_id, user_id),
  foreign key (workspace_id, attempt_id) references checker.attempts (workspace_id, id) on delete cascade
);
insert into checker.markers select distinct workspace_id, attempt_id, updated_by from checker.decisions where updated_by is not null;
create function checker.has_marked(a uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from checker.markers m where m.attempt_id = a and m.user_id = checker.uid()) $$;
create function checker.note_marker() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Changing the pages only sets questions back to "confirm again". That is scanning, not marking.
  if tg_op = 'UPDATE' and (new.updated_by, new.note, new.evidence) is not distinct from (old.updated_by, old.note, old.evidence)
    and new.decision = jsonb_set(old.decision, '{confirmed}', 'false') then return null; end if;
  if checker.uid() is not null then
    insert into checker.markers values (new.workspace_id, new.attempt_id, checker.uid()) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger note_marker after insert or update of decision, note, evidence, updated_by on checker.decisions for each row execute function checker.note_marker();

-- One use, one email, one role. Only a hash of the link's secret is stored.
create table checker.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references checker.workspaces on delete cascade,
  email text not null check (email = lower(email)),
  role text not null check (role in ('principal','admin','hod','teacher')),
  department_id uuid, class_id uuid,
  token_hash text not null unique,
  invited_by uuid references checker.users on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz, accepted_by uuid references checker.users on delete set null,
  revoked_at timestamptz,
  check ((role = 'hod') = (department_id is not null)),
  check (class_id is null or role = 'teacher'),
  foreign key (workspace_id, department_id) references checker.departments (workspace_id, id) on delete cascade,
  foreign key (workspace_id, class_id) references checker.classes (workspace_id, id) on delete cascade
);
create index on checker.invitations (workspace_id, created_at desc);

-- Old school roles, if any exist. A 'lead' could mean several things, so it gets nothing until an operator decides.
insert into checker.role_grants (workspace_id, user_id, role)
  select m.workspace_id, m.user_id, m.role from checker.memberships m join checker.workspaces w on w.id = m.workspace_id
   where w.kind = 'school' and m.role in ('admin','moderator');
insert into checker.teaching_assignments (workspace_id, user_id, class_id)
  select distinct m.workspace_id, m.user_id, c.id from checker.memberships m join checker.workspaces w on w.id = m.workspace_id
    join checker.audit_events a on a.workspace_id = m.workspace_id and a.actor = m.user_id and a.action = 'class.create'
    join checker.classes c on c.workspace_id = m.workspace_id and c.id::text = a.entity_id
   where w.kind = 'school' and m.role = 'teacher';
-- Open sessions keep working for everyone with exactly one private workspace. Anyone else is asked to choose.
update checker.sessions s set workspace_id = o.id from (
  select m.user_id, (array_agg(w.id))[1] as id from checker.memberships m join checker.workspaces w on w.id = m.workspace_id
   where w.kind = 'private' and m.role = 'lead' group by m.user_id having count(*) = 1) o where o.user_id = s.user_id;

/* ---------- who may do what ---------- */
create function checker.ws() returns uuid language sql stable as
$$ select nullif(current_setting('app.workspace_id', true), '')::uuid $$;

-- Every workspace this person can open. Server only: it takes a user id.
create function checker.spaces_of(u uuid) returns table (id uuid, name text, kind text)
  language sql stable security definer set search_path = '' as
$$ select w.id, w.name, w.kind from checker.memberships m join checker.workspaces w on w.id = m.workspace_id
    where m.user_id = u and m.status = 'active' and w.suspended_at is null and (w.kind = 'school' or m.role = 'lead') $$;

-- True only in the workspace this request was opened in.
create or replace function checker.is_member(ws uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select ws = checker.ws() and exists (select 1 from checker.spaces_of(checker.uid()) s where s.id = ws) $$;
create function checker.owns(w uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.is_member(w) and exists (select 1 from checker.workspaces x where x.id = w and x.kind = 'private') $$;
create function checker.holds_as(u uuid, w uuid, r text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from checker.role_grants g join checker.spaces_of(u) s on s.id = g.workspace_id and s.kind = 'school'
     where g.workspace_id = w and g.user_id = u and g.role = r and g.revoked_at is null) $$;
create function checker.holds(w uuid, r text) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.is_member(w) and checker.holds_as(checker.uid(), w, r) $$;
create function checker.leads(w uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.holds(w, 'principal') or checker.holds(w, 'admin') $$;
create function checker.teaches(w uuid, c uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.is_member(w) and exists (select 1 from checker.workspaces x where x.id = w and x.kind = 'school')
     and exists (select 1 from checker.teaching_assignments t where t.workspace_id = w and t.class_id = c and t.user_id = checker.uid() and t.ended_at is null) $$;
create function checker.heads(w uuid, c uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.holds(w, 'hod') and exists (
     select 1 from checker.role_grants g join checker.departments d on d.id = g.department_id and d.archived_at is null
       join checker.class_departments k on k.department_id = d.id
      where g.workspace_id = w and g.user_id = checker.uid() and g.role = 'hod' and g.revoked_at is null and k.class_id = c) $$;

-- see: the class and its pupil list. roster: change that list. read: schemes, scripts, marks. work: scan and mark.
create function checker.class_ok(w uuid, c uuid, act text) returns boolean language sql stable security definer set search_path = '' as
$$ select case act
     when 'see' then checker.owns(w) or checker.teaches(w, c) or checker.heads(w, c) or checker.leads(w)
     when 'roster' then checker.owns(w) or checker.teaches(w, c) or checker.leads(w)
     when 'read' then checker.owns(w) or checker.teaches(w, c) or checker.heads(w, c)
     when 'work' then checker.owns(w) or checker.teaches(w, c)
     else false end $$;
create function checker.exam_ok(w uuid, e uuid, act text) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select checker.class_ok(w, x.class_id, act) from checker.exams x where x.id = e and x.workspace_id = w), false) $$;
create function checker.paper_ok(w uuid, a uuid, act text) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select checker.exam_ok(w, x.exam_id, act) from checker.attempts x where x.id = a and x.workspace_id = w), false) $$;
-- Final approval. A head of department never approves a paper they marked themselves.
create function checker.approve_ok(w uuid, a uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select checker.owns(w) or case s.approval
       when 'teacher' then checker.teaches(w, e.class_id)
       else checker.heads(w, e.class_id) and not checker.has_marked(a) end
     from checker.attempts x join checker.exams e on e.id = x.exam_id join checker.workspaces s on s.id = x.workspace_id
    where x.id = a and x.workspace_id = w), false) $$;
-- A school's paper may be removed only while nothing has been marked or approved on it. Owners of private workspaces decide for themselves.
create function checker.clear_ok(w uuid, a uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.owns(w) or (checker.paper_ok(w, a, 'work')
     and exists (select 1 from checker.attempts x where x.id = a and x.status in ('draft','absent','exempt'))
     and not exists (select 1 from checker.approvals p where p.attempt_id = a)
     and not exists (select 1 from checker.decisions d where d.attempt_id = a)) $$;
create function checker.drop_ok(w uuid, e uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.owns(w) or (checker.exam_ok(w, e, 'work') and not exists (
     select 1 from checker.attempts a where a.exam_id = e and not checker.clear_ok(w, a.id))) $$;

create function checker.may_grant_as(u uuid, w uuid, r text) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.holds_as(u, w, 'principal') or (r = 'teacher' and checker.holds_as(u, w, 'admin')) $$;
create function checker.may_grant(w uuid, r text) returns boolean language sql stable security definer set search_path = '' as
$$ select checker.is_member(w) and checker.may_grant_as(checker.uid(), w, r) $$;
-- Nobody manages their own membership, and an admin cannot touch a principal, an admin or a head of department.
create function checker.may_manage(w uuid, target uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select target <> checker.uid() and (checker.holds(w, 'principal') or (checker.holds(w, 'admin')
     and not exists (select 1 from checker.role_grants g where g.workspace_id = w and g.user_id = target and g.revoked_at is null))) $$;
create function checker.heads_department(w uuid, d uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from checker.role_grants g where g.workspace_id = w and g.department_id = d and g.user_id = checker.uid() and g.revoked_at is null) $$;

-- What the server needs to decide, in one read. Null when this is not an open workspace of theirs.
create function checker.my_access() returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('kind', w.kind, 'approval', w.approval,
     'roles', coalesce((select jsonb_agg(distinct g.role) from checker.role_grants g where g.workspace_id = w.id and g.user_id = checker.uid() and g.revoked_at is null), '[]'),
     'teaches', coalesce((select jsonb_agg(t.class_id) from checker.teaching_assignments t where t.workspace_id = w.id and t.user_id = checker.uid() and t.ended_at is null), '[]'),
     'heads', coalesce((select jsonb_agg(distinct k.class_id) from checker.role_grants g join checker.departments d on d.id = g.department_id and d.archived_at is null
        join checker.class_departments k on k.department_id = d.id where g.workspace_id = w.id and g.user_id = checker.uid() and g.role = 'hod' and g.revoked_at is null), '[]'))
   from checker.workspaces w where w.id = checker.ws() and checker.is_member(w.id) $$;
create function checker.school_people() returns table (user_id uuid, name text, email text, status text, joined timestamptz)
  language sql stable security definer set search_path = '' as
$$ select u.id, u.name, u.email, m.status, m.created_at from checker.memberships m join checker.users u on u.id = m.user_id
    where m.workspace_id = checker.ws() and m.status <> 'left' and checker.leads(m.workspace_id) $$;
-- Counts and an average for the principal. No pupil, no single mark: the average needs at least five approved papers.
create function checker.school_progress() returns table (exam_id uuid, class_name text, title text, subject text, archived_at timestamptz,
    pupils int, approved int, waiting int, absent int, average float) language sql stable security definer set search_path = '' as
$$ select e.id, trim(c.name || ' ' || c.section), e.title, e.subject, e.archived_at,
     (select count(*)::int from checker.students s where s.class_id = e.class_id and s.active),
     (select count(*)::int from checker.attempts a where a.exam_id = e.id and a.status = 'approved'),
     (select count(*)::int from checker.attempts a where a.exam_id = e.id and a.status in ('draft','review','rescan')),
     (select count(*)::int from checker.attempts a where a.exam_id = e.id and a.status in ('absent','exempt')),
     (select case when count(*) >= 5 then avg(100.0 * p.total_units / nullif(p.max_units, 0))::float end
        from checker.approvals p join checker.attempts a on a.id = p.attempt_id where a.exam_id = e.id and p.superseded_at is null)
   from checker.exams e join checker.classes c on c.id = e.class_id
  where e.workspace_id = checker.ws() and e.published_version is not null and checker.holds(e.workspace_id, 'principal') $$;
-- The only way a school's marked papers are ever erased: principal, archived 30 days, exact title, written reason.
create function checker.purge_exam(e uuid, t text, reason text) returns text language plpgsql security definer set search_path = '' as $$
declare x checker.exams; n int;
begin
  select * into x from checker.exams where id = e and workspace_id = checker.ws() for update;
  if not found or not checker.holds(x.workspace_id, 'principal') then return 'not_found'; end if;
  if x.archived_at is null or x.archived_at > now() - interval '30 days' then return 'too_soon'; end if;
  if x.title <> t then return 'title_mismatch'; end if;
  if length(trim(reason)) < 3 then return 'invalid'; end if;
  select count(*) into n from checker.attempts where exam_id = e;
  insert into checker.audit_events (workspace_id, actor, action, entity, entity_id, detail)
    values (x.workspace_id, checker.uid(), 'school.exam_purge', 'exam', e::text, jsonb_build_object('papers', n, 'reason', trim(reason)));
  delete from checker.exams where id = e;
  return 'ok';
end $$;

/* ---------- rules that hold whoever writes ---------- */
-- A school always keeps one working principal. Taking the workspace row first means two people cannot both be "not the last".
create function checker.keep_principal() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if tg_table_name = 'role_grants' then
    if old.role <> 'principal' or old.revoked_at is not null then return null; end if;
  elsif not exists (select 1 from checker.role_grants g where g.workspace_id = old.workspace_id and g.user_id = old.user_id and g.role = 'principal' and g.revoked_at is null) then return null;
  end if;
  select w.kind into k from checker.workspaces w where w.id = old.workspace_id for update;
  if k = 'school' and not exists (select 1 from checker.role_grants g join checker.memberships m on m.workspace_id = g.workspace_id and m.user_id = g.user_id and m.status = 'active'
      where g.workspace_id = old.workspace_id and g.role = 'principal' and g.revoked_at is null) then
    raise exception 'last_principal' using errcode = 'CS409';
  end if;
  return null;
end $$;
create trigger keep_principal after update or delete on checker.role_grants for each row execute function checker.keep_principal();
create trigger keep_principal after update on checker.memberships for each row execute function checker.keep_principal();
create function checker.policy_by_principal() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.approval is distinct from old.approval and current_user = 'checker_app' and not checker.holds(new.id, 'principal') then
    raise exception 'only the principal sets the approval rule' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger policy_by_principal before update on checker.workspaces for each row execute function checker.policy_by_principal();
-- A paper's pupil must be on the list of that exam's own class.
create function checker.pupil_in_class() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.student_id is not null and not exists (select 1 from checker.students s join checker.exams e on e.class_id = s.class_id and e.workspace_id = s.workspace_id
      where s.id = new.student_id and e.id = new.exam_id and e.workspace_id = new.workspace_id) then
    raise exception 'pupil is not in this class' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger pupil_in_class before insert or update of student_id, exam_id on checker.attempts for each row execute function checker.pupil_in_class();

/* ---------- grants and policies ---------- */
revoke all on function checker.ws(), checker.spaces_of(uuid), checker.is_member(uuid), checker.owns(uuid), checker.holds_as(uuid, uuid, text), checker.holds(uuid, text),
  checker.leads(uuid), checker.teaches(uuid, uuid), checker.heads(uuid, uuid), checker.class_ok(uuid, uuid, text), checker.exam_ok(uuid, uuid, text),
  checker.paper_ok(uuid, uuid, text), checker.approve_ok(uuid, uuid), checker.clear_ok(uuid, uuid), checker.drop_ok(uuid, uuid), checker.may_grant_as(uuid, uuid, text),
  checker.may_grant(uuid, text), checker.may_manage(uuid, uuid), checker.heads_department(uuid, uuid), checker.my_access(), checker.school_people(), checker.school_progress(),
  checker.purge_exam(uuid, text, text), checker.keep_principal(), checker.policy_by_principal(), checker.pupil_in_class(), checker.has_marked(uuid), checker.note_marker() from public;
grant execute on function checker.ws(), checker.is_member(uuid), checker.owns(uuid), checker.holds(uuid, text), checker.leads(uuid), checker.class_ok(uuid, uuid, text),
  checker.exam_ok(uuid, uuid, text), checker.paper_ok(uuid, uuid, text), checker.approve_ok(uuid, uuid), checker.clear_ok(uuid, uuid), checker.drop_ok(uuid, uuid),
  checker.may_grant(uuid, text), checker.may_manage(uuid, uuid), checker.heads_department(uuid, uuid), checker.my_access(), checker.school_people(), checker.school_progress(),
  checker.purge_exam(uuid, text, text), checker.has_marked(uuid) to checker_app;

do $$ declare t text; begin
  foreach t in array array['classes','students','exams','exam_versions','attempts','pages','page_blobs','decisions','approvals','audit_events','workspaces'] loop
    execute format('drop policy member on checker.%I', t);
  end loop;
end $$;
drop policy own on checker.memberships;
revoke delete on checker.classes, checker.students, checker.pages from checker_app;

create policy see on checker.classes for select to checker_app using (checker.class_ok(workspace_id, id, 'see'));
create policy add on checker.classes for insert to checker_app with check (checker.owns(workspace_id) or checker.leads(workspace_id));
create policy edit on checker.classes for update to checker_app using (checker.owns(workspace_id) or checker.leads(workspace_id)) with check (checker.owns(workspace_id) or checker.leads(workspace_id));
create policy see on checker.students for select to checker_app using (checker.class_ok(workspace_id, class_id, 'see'));
create policy add on checker.students for insert to checker_app with check (checker.class_ok(workspace_id, class_id, 'roster'));
create policy edit on checker.students for update to checker_app using (checker.class_ok(workspace_id, class_id, 'roster')) with check (checker.class_ok(workspace_id, class_id, 'roster'));

create policy see on checker.exams for select to checker_app using (checker.class_ok(workspace_id, class_id, 'read'));
create policy add on checker.exams for insert to checker_app with check (checker.class_ok(workspace_id, class_id, 'work'));
create policy edit on checker.exams for update to checker_app using (checker.class_ok(workspace_id, class_id, 'work')) with check (checker.class_ok(workspace_id, class_id, 'work'));
create policy remove on checker.exams for delete to checker_app using (checker.drop_ok(workspace_id, id));
create policy see on checker.exam_versions for select to checker_app using (checker.exam_ok(workspace_id, exam_id, 'read'));
create policy add on checker.exam_versions for insert to checker_app with check (checker.exam_ok(workspace_id, exam_id, 'work'));

create policy see on checker.attempts for select to checker_app using (checker.exam_ok(workspace_id, exam_id, 'read'));
create policy add on checker.attempts for insert to checker_app with check (checker.exam_ok(workspace_id, exam_id, 'work'));
create policy edit on checker.attempts for update to checker_app using (checker.exam_ok(workspace_id, exam_id, 'work') or checker.approve_ok(workspace_id, id))
  with check (checker.exam_ok(workspace_id, exam_id, 'work') or (checker.approve_ok(workspace_id, id) and status in ('approved','review')));
create policy remove on checker.attempts for delete to checker_app using (checker.clear_ok(workspace_id, id));
create policy see on checker.pages for select to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'read'));
create policy add on checker.pages for insert to checker_app with check (checker.paper_ok(workspace_id, attempt_id, 'work'));
create policy edit on checker.pages for update to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'work')) with check (checker.paper_ok(workspace_id, attempt_id, 'work'));
-- page_blobs reads pages, whose own policy applies inside this subquery.
create policy see on checker.page_blobs for select to checker_app using (exists (select 1 from checker.pages p where p.id = page_id and p.workspace_id = page_blobs.workspace_id));
create policy add on checker.page_blobs for insert to checker_app with check (exists (select 1 from checker.pages p where p.id = page_id and checker.paper_ok(page_blobs.workspace_id, p.attempt_id, 'work')));
create policy see on checker.decisions for select to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'read'));
create policy add on checker.decisions for insert to checker_app with check (checker.paper_ok(workspace_id, attempt_id, 'work'));
create policy edit on checker.decisions for update to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'work')) with check (checker.paper_ok(workspace_id, attempt_id, 'work'));
create policy remove on checker.decisions for delete to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'work'));
create policy see on checker.approvals for select to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'read'));
create policy add on checker.approvals for insert to checker_app with check (approved_by = checker.uid() and checker.approve_ok(workspace_id, attempt_id));
create policy edit on checker.approvals for update to checker_app using (checker.paper_ok(workspace_id, attempt_id, 'work') or checker.approve_ok(workspace_id, attempt_id))
  with check (checker.paper_ok(workspace_id, attempt_id, 'work') or checker.approve_ok(workspace_id, attempt_id));
revoke update on checker.approvals from checker_app;
grant update (superseded_at, superseded_reason) on checker.approvals to checker_app;
-- Marking history holds marks, so school leaders see only the staff and settings part of the log.
create policy see on checker.audit_events for select to checker_app using (checker.owns(workspace_id) or (action like 'school.%' and checker.leads(workspace_id)));
create policy add on checker.audit_events for insert to checker_app with check (actor = checker.uid() and checker.is_member(workspace_id));

create policy see on checker.workspaces for select to checker_app using (checker.is_member(id));
create policy edit on checker.workspaces for update to checker_app using (checker.leads(id)) with check (checker.leads(id));
grant update (name, approval) on checker.workspaces to checker_app;
create policy see on checker.memberships for select to checker_app using (user_id = checker.uid() or checker.leads(workspace_id));
create policy edit on checker.memberships for update to checker_app using (checker.may_manage(workspace_id, user_id) or (user_id = checker.uid() and checker.is_member(workspace_id)))
  with check (checker.may_manage(workspace_id, user_id) or (user_id = checker.uid() and status = 'left'));
grant update (status, changed_at) on checker.memberships to checker_app;

alter table checker.departments enable row level security;
alter table checker.markers enable row level security;
alter table checker.class_departments enable row level security;
alter table checker.role_grants enable row level security;
alter table checker.teaching_assignments enable row level security;
alter table checker.invitations enable row level security;
grant select, insert on checker.departments, checker.class_departments, checker.role_grants, checker.teaching_assignments to checker_app;
grant update (name, archived_at) on checker.departments to checker_app;
grant delete on checker.class_departments to checker_app;
grant update (revoked_at, revoked_by) on checker.role_grants to checker_app;
grant update (ended_at, ended_by) on checker.teaching_assignments to checker_app;
grant select (id, workspace_id, email, role, department_id, class_id, invited_by, created_at, expires_at, accepted_at, revoked_at) on checker.invitations to checker_app;
grant insert (workspace_id, email, role, department_id, class_id, token_hash, invited_by, expires_at), update (revoked_at) on checker.invitations to checker_app;

create policy see on checker.departments for select to checker_app using (checker.is_member(workspace_id));
create policy add on checker.departments for insert to checker_app with check (checker.leads(workspace_id));
create policy edit on checker.departments for update to checker_app using (checker.leads(workspace_id)) with check (checker.leads(workspace_id));
create policy see on checker.class_departments for select to checker_app using (checker.is_member(workspace_id));
-- Linking a class opens its scripts to the department's head, so a head cannot link classes to their own department.
create policy add on checker.class_departments for insert to checker_app with check (checker.leads(workspace_id) and not checker.heads_department(workspace_id, department_id));
create policy remove on checker.class_departments for delete to checker_app using (checker.leads(workspace_id));
create policy see on checker.role_grants for select to checker_app using ((user_id = checker.uid() and checker.is_member(workspace_id)) or checker.leads(workspace_id));
create policy add on checker.role_grants for insert to checker_app with check (user_id <> checker.uid() and granted_by = checker.uid() and checker.may_grant(workspace_id, role));
create policy edit on checker.role_grants for update to checker_app using ((user_id = checker.uid() and checker.is_member(workspace_id)) or checker.may_grant(workspace_id, role))
  with check (revoked_at is not null and revoked_by = checker.uid());
create policy see on checker.teaching_assignments for select to checker_app using ((user_id = checker.uid() and checker.is_member(workspace_id)) or checker.leads(workspace_id));
create policy add on checker.teaching_assignments for insert to checker_app with check (user_id <> checker.uid() and assigned_by = checker.uid() and checker.may_grant(workspace_id, 'teacher'));
create policy edit on checker.teaching_assignments for update to checker_app using ((user_id = checker.uid() and checker.is_member(workspace_id)) or checker.leads(workspace_id))
  with check (ended_at is not null and ended_by = checker.uid());
create policy see on checker.invitations for select to checker_app using (checker.leads(workspace_id));
create policy add on checker.invitations for insert to checker_app with check (invited_by = checker.uid() and checker.may_grant(workspace_id, role));
create policy edit on checker.invitations for update to checker_app using (checker.may_grant(workspace_id, role)) with check (revoked_at is not null);
