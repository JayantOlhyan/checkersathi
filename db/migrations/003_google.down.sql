-- Forgets which Google account belongs to whom. Accounts stay and can sign in by email code.
alter table checker.sessions drop column via;
alter table checker.users drop column google_sub;
