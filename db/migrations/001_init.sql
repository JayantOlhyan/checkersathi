-- CheckerSathi lives in its own schema so it can share a database with other
-- products without touching their tables or being exposed by their REST layer.
create schema if not exists checker;

create table checker.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null default '',
  ui_locale text not null default 'en' check (ui_locale in ('en','hi')),
  feedback_locale text not null default 'en' check (feedback_locale in ('en','hi')),
  onboarding jsonb not null default '{"step":0}',
  onboarded_at timestamptz,
  terms_version text,
  terms_at timestamptz,
  created_at timestamptz not null default now()
);
create table checker.login_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  ip_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on checker.login_codes (email, created_at desc);
create index on checker.login_codes (ip_hash, created_at desc);
create table checker.sessions (
  token_hash text primary key,
  user_id uuid not null references checker.users on delete cascade,
  device text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table checker.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'private' check (kind in ('private','school')),
  created_at timestamptz not null default now()
);
create table checker.memberships (
  workspace_id uuid not null references checker.workspaces on delete cascade,
  user_id uuid not null references checker.users on delete cascade,
  role text not null default 'teacher' check (role in ('teacher','moderator','lead','admin')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table checker.classes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references checker.workspaces on delete cascade,
  name text not null, section text not null default '', subject text not null default '',
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create table checker.students (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  class_id uuid not null,
  roll text not null check (roll <> ''),
  name text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, class_id) references checker.classes (workspace_id, id) on delete cascade
);
create unique index on checker.students (class_id, roll) where active;

create table checker.exams (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  class_id uuid not null,
  title text not null, subject text not null default '',
  set_label text not null default 'A', medium text not null default 'en',
  exam_date date,
  scheme jsonb not null,
  revision int not null default 1,
  published_version int,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, class_id) references checker.classes (workspace_id, id) on delete cascade
);
create table checker.exam_versions (
  workspace_id uuid not null,
  exam_id uuid not null,
  version int not null,
  scheme jsonb not null,
  published_by uuid references checker.users on delete set null,
  published_at timestamptz not null default now(),
  primary key (exam_id, version),
  foreign key (workspace_id, exam_id) references checker.exams (workspace_id, id) on delete cascade
);

create table checker.attempts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  exam_id uuid not null,
  student_id uuid,
  roll text not null check (roll <> ''),
  version int not null,
  status text not null default 'draft'
    check (status in ('draft','review','rescan','approved','absent','exempt')),
  rescan_note text not null default '',
  feedback text not null default '',
  revision int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (exam_id, roll),
  foreign key (workspace_id, exam_id) references checker.exams (workspace_id, id) on delete cascade,
  foreign key (exam_id, version) references checker.exam_versions (exam_id, version),
  foreign key (student_id) references checker.students (id) on delete set null
);
create table checker.pages (
  id uuid primary key,
  workspace_id uuid not null,
  attempt_id uuid not null,
  position int not null,
  sha256 text not null,
  width int not null, height int not null,
  rotation int not null default 0 check (rotation in (0,90,180,270)),
  crop jsonb,
  warnings jsonb not null default '[]',
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, attempt_id) references checker.attempts (workspace_id, id) on delete cascade
);
create index on checker.pages (attempt_id, position);
-- Original bytes are write-once. Rotation and crop are stored beside them.
create table checker.page_blobs (
  page_id uuid primary key,
  workspace_id uuid not null,
  bytes bytea not null,
  foreign key (workspace_id, page_id) references checker.pages (workspace_id, id) on delete cascade
);
create table checker.decisions (
  workspace_id uuid not null,
  attempt_id uuid not null,
  question_id text not null,
  decision jsonb not null,
  note text not null default '',
  evidence jsonb not null default '[]',
  updated_by uuid references checker.users on delete set null,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id),
  foreign key (workspace_id, attempt_id) references checker.attempts (workspace_id, id) on delete cascade
);
create table checker.approvals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  attempt_id uuid not null,
  attempt_revision int not null,
  version int not null,
  total_units int not null, max_units int not null, scale int not null,
  snapshot jsonb not null,
  approved_by uuid references checker.users on delete set null,
  approved_at timestamptz not null default now(),
  superseded_at timestamptz, superseded_reason text,
  foreign key (workspace_id, attempt_id) references checker.attempts (workspace_id, id) on delete cascade
);
-- One live approval per paper, whatever the client retries.
create unique index on checker.approvals (attempt_id) where superseded_at is null;
create table checker.audit_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references checker.workspaces on delete cascade,
  actor uuid references checker.users on delete set null,
  action text not null, entity text not null, entity_id text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on checker.audit_events (workspace_id, entity_id, at desc);

create function checker.refuse_change() returns trigger language plpgsql as $$
begin
  raise exception '% rows are immutable', tg_table_name using errcode = '55000';
end $$;
create trigger immutable before update on checker.page_blobs for each row execute function checker.refuse_change();
create function checker.version_immutable() returns trigger language plpgsql as $$
begin
  if new.scheme is distinct from old.scheme or new.version <> old.version or new.exam_id <> old.exam_id then
    raise exception 'published versions are immutable' using errcode = '55000';
  end if;
  return new;
end $$;
create trigger immutable before update on checker.exam_versions for each row execute function checker.version_immutable();

-- Row level security. Every request runs as checker_app with app.user_id set,
-- so a missing WHERE clause in the server cannot leak another workspace.
create function checker.uid() returns uuid language sql stable as
$$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function checker.is_member(ws uuid) returns boolean
  language sql stable security definer set search_path = '' as
$$ select exists (select 1 from checker.memberships m where m.workspace_id = ws and m.user_id = checker.uid()) $$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'checker_app') then create role checker_app nologin; end if;
  execute format('grant checker_app to %I', current_user);
end $$;
revoke all on function checker.is_member(uuid) from public;
grant usage on schema checker to checker_app;
grant execute on function checker.uid(), checker.is_member(uuid) to checker_app;
grant select on checker.workspaces, checker.memberships to checker_app;
grant select, insert, update, delete on
  checker.classes, checker.students, checker.exams, checker.attempts, checker.pages, checker.decisions to checker_app;
grant select, insert on checker.exam_versions, checker.page_blobs, checker.audit_events to checker_app;
grant select, insert, update on checker.approvals to checker_app;

do $$ declare t text; begin
  foreach t in array array['classes','students','exams','exam_versions','attempts','pages','page_blobs','decisions','approvals','audit_events'] loop
    execute format('alter table checker.%I enable row level security', t);
    execute format('create policy member on checker.%I for all to checker_app using (checker.is_member(workspace_id)) with check (checker.is_member(workspace_id))', t);
  end loop;
end $$;
alter table checker.workspaces enable row level security;
create policy member on checker.workspaces for select to checker_app using (checker.is_member(id));
alter table checker.memberships enable row level security;
create policy own on checker.memberships for select to checker_app using (user_id = checker.uid());
alter table checker.users enable row level security;
alter table checker.sessions enable row level security;
alter table checker.login_codes enable row level security;
