-- Removes plans, subscriptions and the admin log, payment records included. Classes, papers and marks stay.
drop function checker.has_access();
drop function checker.access_until(uuid);
drop function checker.trial_until(uuid);
drop table checker.admin_events, checker.subscriptions, checker.billing, checker.plans;
