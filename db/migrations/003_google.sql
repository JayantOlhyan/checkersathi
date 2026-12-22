-- Google sign-in. google_sub is Google's permanent account number; an email address can change hands.
alter table checker.users add column google_sub text unique;
alter table checker.sessions add column via text not null default 'code' check (via in ('code','google'));
