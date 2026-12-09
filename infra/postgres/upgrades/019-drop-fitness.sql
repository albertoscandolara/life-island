-- Removes Fitness: its schema (workouts, body measurements, events, the
-- training plan, outbox) and its role. Fitness is no longer part of the island.
-- Runs any number of times: once both are gone it does nothing.

do $$
begin
  if exists (select from pg_namespace where nspname = 'fitness') then
    set local client_min_messages = warning;
    drop schema fitness cascade;
    reset client_min_messages;
  end if;
  if exists (select from pg_roles where rolname = 'fitness_svc') then
    execute 'revoke all on database ' || quote_ident(current_database()) || ' from fitness_svc';
    drop owned by fitness_svc;
    drop role fitness_svc;
    raise notice 'Fitness: removed the fitness schema and role.';
  end if;
end $$;
