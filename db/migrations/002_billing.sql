-- Plans, subscriptions and the admin log. Nothing here can reach classes, pupils, papers or marks.
create table checker.plans (
  id text primary key check (id ~ '^[a-z0-9-]{1,30}$'),
  name_en text not null, name_hi text not null,
  days int not null check (days between 1 and 400),
  price_paise int check (price_paise >= 0),          -- null: no price decided yet
  active boolean not null default true,
  position int not null default 0
);
insert into checker.plans (id, name_en, name_hi, days, position) values
  ('day', '1 day', '1 दिन', 1, 1), ('week', '1 week', '1 सप्ताह', 7, 2), ('month', '1 month', '1 महीना', 30, 3);

-- One row. charging_since is the switch: null means everyone uses the app free.
create table checker.billing (
  id boolean primary key default true check (id),
  charging_since timestamptz,
  trial_days int not null default 7 check (trial_days between 0 and 90),
  how_to_pay text not null default ''
);
insert into checker.billing default values;

-- What was sold is copied in, so editing a plan never rewrites an old record.
-- When an account is deleted the payment record stays, without the person.
create table checker.subscriptions (
  id uuid primary key,
  user_id uuid references checker.users on delete set null,
  plan_id text references checker.plans on delete set null,
  days int not null check (days > 0),
  paid_paise int not null check (paid_paise >= 0),
  reference text not null default '',
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at),
  created_by uuid references checker.users on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create index on checker.subscriptions (user_id, ends_at desc);

create table checker.admin_events (
  id bigint generated always as identity primary key,
  actor uuid references checker.users on delete set null,
  actor_email text not null,
  action text not null,
  target uuid references checker.users on delete set null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);

-- When this person's access ends. Null while charging is off.
-- People who joined before charging began get the full trial from that day.
create function checker.trial_until(u uuid) returns timestamptz
  language sql stable security definer set search_path = '' as
$$ select greatest(p.created_at, b.charging_since) + make_interval(days => b.trial_days)
     from checker.users p, checker.billing b where p.id = u and b.charging_since is not null $$;
create function checker.access_until(u uuid) returns timestamptz
  language sql stable security definer set search_path = '' as
$$ select case when checker.trial_until(u) is not null then
     greatest(checker.trial_until(u), (select max(s.ends_at) from checker.subscriptions s where s.user_id = u and s.cancelled_at is null)) end $$;
create function checker.has_access() returns boolean
  language sql stable security definer set search_path = '' as
$$ select coalesce(checker.access_until(checker.uid()) > now(), true) $$;

revoke all on function checker.trial_until(uuid), checker.access_until(uuid), checker.has_access() from public;
grant execute on function checker.has_access() to checker_app;

-- Teachers see the price list and their own record. Only the server's owner role can write.
alter table checker.plans enable row level security;
alter table checker.billing enable row level security;
alter table checker.subscriptions enable row level security;
alter table checker.admin_events enable row level security;
grant select (id, user_id, plan_id, days, paid_paise, starts_at, ends_at, created_at, cancelled_at) on checker.subscriptions to checker_app;
create policy own on checker.subscriptions for select to checker_app using (user_id = checker.uid());
