-- =====================================================================
-- Fintech HR Day — schéma Supabase
-- À coller UNE fois dans Supabase > SQL Editor > New query > Run.
-- Ensuite, remplacez l'email tout en bas par le vôtre pour créer
-- le premier compte Admin IT.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------------------------------------------------

create table if not exists employees (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  email       text not null,
  department  text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists employees_email_key on employees (lower(email));

create table if not exists surveys (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  active      boolean not null default true,   -- false = clôturé à la main
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,                     -- null = pas de date de fin
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);

create table if not exists criteria (
  id          uuid primary key default gen_random_uuid(),
  survey_id   uuid not null references surveys(id) on delete cascade,
  label       text not null,
  description text,
  position    int  not null default 0
);

-- Personnes NON éligibles à être évaluées dans un sondage (temporaires, etc.).
-- Elles peuvent quand même voter.
create table if not exists survey_exclusions (
  survey_id   uuid not null references surveys(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  primary key (survey_id, employee_id)
);

create table if not exists votes (
  id                 uuid primary key default gen_random_uuid(),
  survey_id          uuid not null references surveys(id) on delete cascade,
  voter_employee_id  uuid not null references employees(id) on delete cascade,
  target_employee_id uuid not null references employees(id) on delete cascade,
  created_at         timestamptz not null default now(),
  unique (survey_id, voter_employee_id),
  check (voter_employee_id <> target_employee_id)
);

create table if not exists scores (
  vote_id      uuid not null references votes(id) on delete cascade,
  criterion_id uuid not null references criteria(id) on delete cascade,
  stars        int  not null check (stars between 1 and 5),
  primary key (vote_id, criterion_id)
);

-- Accès à l'espace RH / IT : un email = un accès.
create table if not exists staff (
  email       text primary key,
  role        text not null check (role in ('rh','it')),
  added_by    text,
  created_at  timestamptz not null default now()
);

create table if not exists audit_log (
  id         bigint generated always as identity primary key,
  actor      text,
  action     text not null,
  entity     text not null,
  details    jsonb,
  at         timestamptz not null default now()
);

create table if not exists settings (
  key   text primary key,
  value text
);
insert into settings(key, value) values ('event_title', 'Fintech HR Day')
on conflict (key) do nothing;

-- ---------- Rôles ------------------------------------------------------

create or replace function current_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from staff where lower(email) = current_email()
$$;

create or replace function is_staff() returns boolean
language sql stable as $$ select my_role() is not null $$;

create or replace function is_it() returns boolean
language sql stable as $$ select my_role() = 'it' $$;

-- ---------- Sécurité (RLS) ----------------------------------------------

alter table employees enable row level security;
alter table surveys   enable row level security;
alter table criteria  enable row level security;
alter table votes     enable row level security;
alter table survey_exclusions enable row level security;
alter table scores    enable row level security;
alter table staff     enable row level security;
alter table audit_log enable row level security;
alter table settings  enable row level security;

drop policy if exists staff_all on employees;
create policy staff_all on employees for all using (is_staff()) with check (is_staff());
drop policy if exists staff_all on surveys;
create policy staff_all on surveys   for all using (is_staff()) with check (is_staff());
drop policy if exists staff_all on criteria;
create policy staff_all on criteria  for all using (is_staff()) with check (is_staff());
drop policy if exists staff_all on survey_exclusions;
create policy staff_all on survey_exclusions for all using (is_staff()) with check (is_staff());
drop policy if exists staff_all on settings;
create policy staff_read on settings for select using (is_staff());
drop policy if exists it_write on settings;
create policy it_write on settings for all using (is_it()) with check (is_it());

-- Votes : lecture par le staff, suppression (réinitialisation) par l'IT seulement.
drop policy if exists staff_read on votes;
create policy staff_read on votes  for select using (is_staff());
drop policy if exists it_delete on votes;
create policy it_delete  on votes  for delete using (is_it());
drop policy if exists staff_read on scores;
create policy staff_read on scores for select using (is_staff());

-- Accès : l'IT gère tout le monde ; les RH ne gèrent que les Admin IT.
drop policy if exists staff_read on staff;
create policy staff_read on staff for select using (is_staff());
drop policy if exists staff_insert on staff;
create policy staff_insert on staff for insert
  with check (is_it() or (my_role() = 'rh' and role = 'it'));
drop policy if exists staff_delete on staff;
create policy staff_delete on staff for delete
  using ((is_it() or (my_role() = 'rh' and role = 'it')) and lower(email) <> current_email());

-- Journal : lecture IT seulement, écriture uniquement par les triggers.
drop policy if exists it_read on audit_log;
create policy it_read on audit_log for select using (is_it());

-- ---------- Journal automatique -------------------------------------

create or replace function log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into audit_log(actor, action, entity, details)
  values (nullif(current_email(), ''), lower(tg_op), tg_table_name, rec);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['employees','surveys','criteria','staff','settings'] loop
    execute format('drop trigger if exists audit_%1$s on %1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s
                    for each row execute function log_change()', t);
  end loop;
end $$;

-- Seules les suppressions de votes (réinitialisations) sont journalisées.
drop trigger if exists audit_votes on votes;
create trigger audit_votes after delete on votes
  for each row execute function log_change();

-- ---------- Verrou : un sondage qui a reçu des votes ne se modifie plus -----
-- (seule la clôture reste possible : colonnes active / closed_at / ends_at)

create or replace function survey_has_votes(p_survey uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from votes where survey_id = p_survey)
     and exists (select 1 from surveys where id = p_survey)
$$;

create or replace function guard_locked_survey() returns trigger
language plpgsql as $$
declare sid uuid;
begin
  if tg_table_name = 'surveys' then
    if tg_op = 'UPDATE' and survey_has_votes(old.id)
       and (new.title is distinct from old.title or new.starts_at is distinct from old.starts_at) then
      raise exception 'Ce sondage a déjà reçu des votes : il ne peut plus être modifié, seulement clôturé.';
    end if;
    return new;
  end if;
  sid := case when tg_op = 'DELETE' then old.survey_id else new.survey_id end;
  if survey_has_votes(sid) then
    raise exception 'Ce sondage a déjà reçu des votes : il ne peut plus être modifié, seulement clôturé.';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists lock_surveys on surveys;
create trigger lock_surveys before update on surveys for each row execute function guard_locked_survey();
drop trigger if exists lock_criteria on criteria;
create trigger lock_criteria before insert or update or delete on criteria for each row execute function guard_locked_survey();
drop trigger if exists lock_exclusions on survey_exclusions;
create trigger lock_exclusions before insert or update or delete on survey_exclusions for each row execute function guard_locked_survey();

-- ---------- Statistiques ----------------------------------------------

create or replace view criterion_scores with (security_invoker = true) as
select v.survey_id, v.target_employee_id as employee_id, s.criterion_id,
       round(avg(s.stars)::numeric, 2) as avg_stars, count(*) as n
from votes v join scores s on s.vote_id = v.id
group by v.survey_id, v.target_employee_id, s.criterion_id;

create or replace view employee_scores with (security_invoker = true) as
select v.survey_id, v.target_employee_id as employee_id,
       round(avg(s.stars)::numeric, 2) as avg_stars,
       count(distinct v.id) as votes
from votes v join scores s on s.vote_id = v.id
group by v.survey_id, v.target_employee_id;

-- ---------- Parcours votant (sans compte) ------------------------------

create or replace function survey_public(p_survey uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', s.id, 'title', s.title, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
    'active', s.active and s.starts_at <= now() and (s.ends_at is null or s.ends_at > now()),
    'not_started', s.active and s.starts_at > now(),
    'criteria', coalesce((select json_agg(json_build_object('id', c.id, 'label', c.label, 'description', c.description)
                                  order by c.position, c.label)
                          from criteria c where c.survey_id = s.id), '[]'::json))
  from surveys s where s.id = p_survey
$$;

create or replace function active_survey() returns uuid
language sql stable security definer set search_path = public as $$
  select id from surveys
  where active and starts_at <= now() and (ends_at is null or ends_at > now())
  order by created_at desc limit 1
$$;

create or replace function check_voter(p_survey uuid, p_email text) returns json
language plpgsql stable security definer set search_path = public as $$
declare e employees; s surveys;
begin
  select * into s from surveys where id = p_survey;
  if s.id is null then return json_build_object('ok', false, 'reason', 'survey'); end if;
  if not s.active or (s.ends_at is not null and s.ends_at <= now()) then
    return json_build_object('ok', false, 'reason', 'closed');
  end if;
  if s.starts_at > now() then return json_build_object('ok', false, 'reason', 'notyet'); end if;
  select * into e from employees where lower(email) = lower(trim(p_email)) and active;
  if e.id is null then return json_build_object('ok', false, 'reason', 'unknown'); end if;
  if exists (select 1 from votes where survey_id = p_survey and voter_employee_id = e.id) then
    return json_build_object('ok', false, 'reason', 'already', 'name', e.name);
  end if;
  return json_build_object('ok', true, 'name', e.name);
end $$;

create or replace function search_employees(p_survey uuid, p_email text, p_query text)
returns table (id uuid, name text, department text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (check_voter(p_survey, p_email) ->> 'ok')::boolean then return; end if;
  return query
    select e.id, e.name, e.department from employees e
    where e.active and lower(e.email) <> lower(trim(p_email))
      and length(trim(coalesce(p_query, ''))) >= 2
      and e.name ilike '%' || trim(p_query) || '%'
      and not exists (select 1 from survey_exclusions x where x.survey_id = p_survey and x.employee_id = e.id)
    order by e.name limit 6;
end $$;

create or replace function submit_vote(p_survey uuid, p_email text, p_target uuid, p_scores jsonb)
returns json
language plpgsql security definer set search_path = public as $$
declare voter employees; v_id uuid; expected int; given int;
begin
  if not (check_voter(p_survey, p_email) ->> 'ok')::boolean then
    return json_build_object('ok', false, 'reason', check_voter(p_survey, p_email) ->> 'reason');
  end if;
  select * into voter from employees where lower(email) = lower(trim(p_email));
  if p_target = voter.id or not exists (select 1 from employees where id = p_target and active)
     or exists (select 1 from survey_exclusions where survey_id = p_survey and employee_id = p_target) then
    return json_build_object('ok', false, 'reason', 'target');
  end if;

  select count(*) into expected from criteria where survey_id = p_survey;
  select count(*) into given from jsonb_to_recordset(p_scores) as x(criterion_id uuid, stars int)
    join criteria c on c.id = x.criterion_id and c.survey_id = p_survey
    where x.stars between 1 and 5;
  if expected = 0 or given <> expected then
    return json_build_object('ok', false, 'reason', 'scores');
  end if;

  insert into votes(survey_id, voter_employee_id, target_employee_id)
  values (p_survey, voter.id, p_target) returning id into v_id;
  insert into scores(vote_id, criterion_id, stars)
    select v_id, x.criterion_id, x.stars from jsonb_to_recordset(p_scores) as x(criterion_id uuid, stars int);
  return json_build_object('ok', true);
exception when unique_violation then
  return json_build_object('ok', false, 'reason', 'already');
end $$;

revoke all on function active_survey(), survey_public(uuid), check_voter(uuid, text),
  search_employees(uuid, text, text), submit_vote(uuid, text, uuid, jsonb) from public;
grant execute on function active_survey(), survey_public(uuid), check_voter(uuid, text),
  search_employees(uuid, text, text), submit_vote(uuid, text, uuid, jsonb) to anon, authenticated;
grant execute on function my_role() to authenticated;

-- ---------- Connexion RH / IT : l'email a-t-il un accès ? ------------------
create or replace function is_staff_email(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where lower(email) = lower(trim(p_email)))
$$;
grant execute on function is_staff_email(text) to anon, authenticated;

-- ---------- Droits d'accès aux tables -----------------------------------
-- Les projets Supabase récents n'ouvrent plus les tables automatiquement à l'API.
-- Les politiques RLS ci-dessus restent le vrai filtre : ces droits ne font qu'ouvrir la porte.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- ---------- Premier Admin IT -------------------------------------------
-- Remplacez par VOTRE email puis exécutez cette ligne.
-- insert into staff(email, role, added_by) values ('vous@exemple.com', 'it', 'setup');
