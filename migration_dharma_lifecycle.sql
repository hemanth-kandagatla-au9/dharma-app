-- MIGRATION: advanced dharma lifecycle (wizard, ratification workflow,
-- violation detection, review/amend/retire).
--
-- Run THIS file (not schema.sql) in Supabase Dashboard → SQL Editor against
-- your EXISTING database. schema.sql remains the canonical full schema for
-- a fresh install. This file is idempotent — safe to re-run.

-- ---------- 0. Retire the old auto-activation trigger ----------
-- Superseded by the staged ratification workflow below (proposal lock ->
-- scenario challenge -> objection -> voting -> cooling-off), which enforces
-- quorum/veto explicitly instead of "everyone has a row".
drop trigger if exists dharma_ratification_activate on dharma_ratifications;
drop function if exists public.maybe_activate_dharma();

-- ---------- 1. Expand dharmas ----------
alter table dharmas add column if not exists category text;
alter table dharmas add column if not exists measurability_type text; -- BOOLEAN | THRESHOLD | FREQUENCY | TIME_BOUND
alter table dharmas add column if not exists violation_condition jsonb;
alter table dharmas add column if not exists severity_tiers jsonb not null default '[]';
alter table dharmas add column if not exists exceptions jsonb not null default '[]';
alter table dharmas add column if not exists review_cadence jsonb;
alter table dharmas add column if not exists version int not null default 1;
alter table dharmas add column if not exists parent_dharma_id uuid references dharmas(id);
alter table dharmas add column if not exists retired_at timestamptz;
alter table dharmas add column if not exists retired_reason text;
alter table dharmas add column if not exists household_impact_reviewed boolean not null default false;

-- DESTRUCTIVE (deliberate): delete all pre-migration dharma rows — the ones
-- still carrying the old lowercase statuses — rather than backfilling them.
-- Their dharma_tags / dharma_ratifications rows go with them via
-- on delete cascade. Dharmas created after this migration are untouched.
delete from dharmas where status in ('active', 'pending');

alter table dharmas drop constraint if exists dharmas_status_check;
alter table dharmas add constraint dharmas_status_check
  check (status in ('DRAFT','PROPOSED','UNDER_REVIEW','APPROVED_PENDING','ACTIVE','SUSPENDED','RETIRED','ARCHIVED'));
alter table dharmas alter column status set default 'DRAFT';

-- ---------- 2. Dharma insert/update policies for the wizard ----------
-- Inserts now always land as DRAFT — the wizard fills in the row across
-- several steps, then advance_dharma_status / the ratification workflow
-- moves it forward.
drop policy if exists "owners insert their own personal dharma" on dharmas;
create policy "owners insert their own personal dharma"
  on dharmas for insert
  with check (space = 'personal' and owner_id = auth.uid() and created_by = auth.uid() and status = 'DRAFT');

drop policy if exists "household members propose shared dharma" on dharmas;
create policy "household members propose shared dharma"
  on dharmas for insert
  with check (
    space = 'shared'
    and created_by = auth.uid()
    and public.is_household_member(household_id)
    and status = 'DRAFT'
  );

-- Drafts are mutable by their own creator only. The moment status leaves
-- DRAFT this policy no longer matches, so the row freezes again (Proposal
-- Lock) — enforced by the DB, not just the UI.
drop policy if exists "creator can edit their own draft dharma" on dharmas;
create policy "creator can edit their own draft dharma"
  on dharmas for update
  using (created_by = auth.uid() and status = 'DRAFT')
  with check (created_by = auth.uid() and status = 'DRAFT');

-- ---------- 3. Scenario stress-test responses ----------
create table if not exists dharma_scenario_responses (
  id uuid primary key default gen_random_uuid(),
  dharma_id uuid not null references dharmas(id) on delete cascade,
  scenario_text text not null,
  category text,
  source text not null default 'standard_bank', -- standard_bank | custom
  answer text not null check (answer in ('followed','violated','exempt')),
  exemption_reasoning text,
  created_at timestamptz not null default now()
);

alter table dharma_scenario_responses enable row level security;

drop policy if exists "see scenario responses on dharma you can see" on dharma_scenario_responses;
create policy "see scenario responses on dharma you can see"
  on dharma_scenario_responses for select
  using (
    dharma_id in (
      select id from dharmas
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );

drop policy if exists "creator adds scenario responses to their own draft dharma" on dharma_scenario_responses;
create policy "creator adds scenario responses to their own draft dharma"
  on dharma_scenario_responses for insert
  with check (
    dharma_id in (select id from dharmas where created_by = auth.uid() and status = 'DRAFT')
  );

-- ---------- 4. Household governance config ----------
-- Default 'unanimous', not 'majority': with 2 adult members, majority is
-- meaningless (it's always both, or a tie). Revisit if the household grows.
alter table households add column if not exists quorum_type text not null default 'unanimous' check (quorum_type in ('unanimous','majority'));
alter table households add column if not exists veto_enabled boolean not null default true;

-- ---------- 5. Ratification workflow state (one row per shared dharma) ----------
create table if not exists dharma_ratification_state (
  dharma_id uuid primary key references dharmas(id) on delete cascade,
  stage text not null default 'scenario_challenge' check (stage in ('scenario_challenge','objection_window','voting','cooling_off','ratified')),
  stage_started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table dharma_ratification_state enable row level security;

drop policy if exists "household members see ratification state" on dharma_ratification_state;
create policy "household members see ratification state"
  on dharma_ratification_state for select
  using (dharma_id in (select id from dharmas where space = 'shared' and public.is_household_member(household_id)));
-- deliberately no insert/update policy: only the security-definer functions
-- below ever write to this table.

-- ---------- 6. Restructure dharma_ratifications into a permanent log ----------
alter table dharma_ratifications add column if not exists id uuid default gen_random_uuid();
update dharma_ratifications set id = gen_random_uuid() where id is null;
alter table dharma_ratifications alter column id set not null;
alter table dharma_ratifications drop constraint if exists dharma_ratifications_pkey;
alter table dharma_ratifications add constraint dharma_ratifications_pkey primary key (id);

alter table dharma_ratifications add column if not exists stage text default 'scenario_challenge';
alter table dharma_ratifications add column if not exists challenge_scenario_text text;
alter table dharma_ratifications add column if not exists response_text text;
alter table dharma_ratifications add column if not exists vote text check (vote in ('approve','veto'));
alter table dharma_ratifications add column if not exists objection_phase text;
alter table dharma_ratifications add column if not exists created_at timestamptz not null default now();
alter table dharma_ratifications alter column stage set default 'scenario_challenge';
alter table dharma_ratifications drop constraint if exists dharma_ratifications_stage_check;
alter table dharma_ratifications add constraint dharma_ratifications_stage_check
  check (stage in ('scenario_challenge','objection','voting','ratified'));

create unique index if not exists dharma_ratifications_one_vote_per_user
  on dharma_ratifications (dharma_id, user_id) where stage = 'voting';

-- Direct client inserts are no longer allowed — every mutation goes through
-- a security-definer function, the only place stage order and minimum
-- durations are enforced (so they can't be skipped via direct table access).
drop policy if exists "household members ratify shared dharma" on dharma_ratifications;

-- ---------- 7. Lifecycle state machine ----------
create or replace function public.advance_dharma_status(p_dharma_id uuid, p_target_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  allowed boolean := false;
begin
  select * into cur from dharmas where id = p_dharma_id;
  if not found then
    raise exception 'dharma % not found', p_dharma_id;
  end if;
  if cur.created_by <> auth.uid() then
    raise exception 'only the creator may advance this dharma''s status';
  end if;

  if cur.status = 'DRAFT' and p_target_status in ('ACTIVE', 'PROPOSED') then
    if cur.measurability_type is null then
      raise exception 'measurability_type is required before activation';
    end if;
    if cur.violation_condition is null then
      raise exception 'violation_condition is required before activation';
    end if;
    if jsonb_array_length(coalesce(cur.severity_tiers, '[]'::jsonb)) < 4 then
      raise exception 'all four severity tiers (Minor/Moderate/Major/Critical) are required';
    end if;
    if cur.review_cadence is null or cur.review_cadence->>'interval_days' is null then
      raise exception 'a review cadence is required (never is not allowed)';
    end if;
    if p_target_status = 'PROPOSED' and cur.space = 'shared' and not cur.household_impact_reviewed then
      raise exception 'household impact assessment must be acknowledged before proposing';
    end if;
    allowed := true;
  elsif cur.status = 'PROPOSED' and p_target_status in ('UNDER_REVIEW', 'APPROVED_PENDING') then
    allowed := true;
  elsif cur.status in ('UNDER_REVIEW', 'APPROVED_PENDING') and p_target_status = 'ACTIVE' then
    allowed := true;
  elsif cur.status = 'ACTIVE' and p_target_status in ('SUSPENDED', 'UNDER_REVIEW') then
    allowed := true;
  elsif cur.status = 'SUSPENDED' and p_target_status in ('ACTIVE', 'UNDER_REVIEW') then
    allowed := true;
  end if;

  if not allowed then
    raise exception 'Illegal status transition from % to %', cur.status, p_target_status;
  end if;

  if p_target_status = 'PROPOSED' and cur.space = 'shared' then
    insert into dharma_ratification_state (dharma_id) values (p_dharma_id)
      on conflict (dharma_id) do nothing;
  end if;

  update dharmas set status = p_target_status where id = p_dharma_id;
end;
$$;

-- RETIRED and ARCHIVED are deliberately unreachable from advance_dharma_status
-- — they only ever happen through retire_dharma (mandatory reason) or
-- amend_dharma (versioned replacement), never a bare status update.
create or replace function public.retire_dharma(p_dharma_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
begin
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'a reason is required to retire a dharma';
  end if;
  select * into cur from dharmas where id = p_dharma_id;
  if not found then
    raise exception 'dharma % not found', p_dharma_id;
  end if;
  if cur.created_by <> auth.uid() then
    raise exception 'only the creator may retire this dharma';
  end if;
  if cur.status not in ('ACTIVE', 'UNDER_REVIEW', 'SUSPENDED') then
    raise exception 'cannot retire a dharma with status %', cur.status;
  end if;
  update dharmas set status = 'RETIRED', retired_at = now(), retired_reason = trim(p_reason) where id = p_dharma_id;
end;
$$;

-- Amendment: never edits the existing row (still write-once/immutable) —
-- inserts a new versioned draft linked via parent_dharma_id and archives
-- the old row. The new draft goes through the normal wizard/RPC pipeline
-- again before it can become ACTIVE.
create or replace function public.amend_dharma(p_dharma_id uuid, p_new_fields jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  new_id uuid;
begin
  select * into cur from dharmas where id = p_dharma_id;
  if not found then
    raise exception 'dharma % not found', p_dharma_id;
  end if;
  if cur.created_by <> auth.uid() then
    raise exception 'only the creator may amend this dharma';
  end if;
  if cur.status <> 'UNDER_REVIEW' then
    raise exception 'only a dharma under review can be amended';
  end if;

  insert into dharmas (
    space, owner_id, household_id, title, description, status, created_by, category,
    measurability_type, violation_condition, severity_tiers, exceptions, review_cadence,
    version, parent_dharma_id
  ) values (
    cur.space, cur.owner_id, cur.household_id,
    coalesce(p_new_fields->>'title', cur.title),
    coalesce(p_new_fields->>'description', cur.description),
    'DRAFT', cur.created_by,
    coalesce(p_new_fields->>'category', cur.category),
    coalesce(p_new_fields->>'measurability_type', cur.measurability_type),
    coalesce(p_new_fields->'violation_condition', cur.violation_condition),
    coalesce(p_new_fields->'severity_tiers', cur.severity_tiers),
    coalesce(p_new_fields->'exceptions', cur.exceptions),
    coalesce(p_new_fields->'review_cadence', cur.review_cadence),
    cur.version + 1, cur.id
  ) returning id into new_id;

  update dharmas set status = 'ARCHIVED' where id = p_dharma_id;
  return new_id;
end;
$$;

-- Runs on demand (e.g. dashboard load) rather than requiring pg_cron:
-- transitions any ACTIVE dharma whose review cadence has come due into
-- UNDER_REVIEW.
create or replace function public.check_due_reviews(p_user_id uuid)
returns setof dharmas
language sql
security definer
set search_path = public
as $$
  update dharmas
  set status = 'UNDER_REVIEW'
  where created_by = p_user_id
    and status = 'ACTIVE'
    and review_cadence is not null
    and (review_cadence->>'next_review_at') is not null
    and (review_cadence->>'next_review_at')::timestamptz <= now()
  returning *;
$$;

-- ---------- 8. Ratification workflow functions ----------
create or replace function public.submit_scenario_challenge(p_dharma_id uuid, p_scenario_text text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  new_id uuid;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or d.space <> 'shared' then
    raise exception 'not a shared dharma';
  end if;
  if d.created_by = auth.uid() then
    raise exception 'the proposer cannot challenge their own dharma';
  end if;
  if not public.is_household_member(d.household_id) then
    raise exception 'not a household member';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'scenario_challenge' then
    raise exception 'dharma is not in the scenario challenge stage';
  end if;
  insert into dharma_ratifications (dharma_id, user_id, stage, challenge_scenario_text)
  values (p_dharma_id, auth.uid(), 'scenario_challenge', p_scenario_text)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.respond_to_scenario_challenge(p_challenge_id uuid, p_response_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  d record;
begin
  select * into r from dharma_ratifications where id = p_challenge_id and stage = 'scenario_challenge';
  if not found then
    raise exception 'challenge not found';
  end if;
  select * into d from dharmas where id = r.dharma_id;
  if d.created_by <> auth.uid() then
    raise exception 'only the proposer may respond to a challenge';
  end if;
  update dharma_ratifications set response_text = p_response_text where id = p_challenge_id;
end;
$$;

create or replace function public.advance_to_objection_window(p_dharma_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  answered_count int;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'scenario_challenge' then
    raise exception 'not in the scenario challenge stage';
  end if;
  if st.stage_started_at > now() - interval '48 hours' then
    raise exception 'the scenario challenge window must stay open at least 48 hours';
  end if;
  select count(*) into answered_count from dharma_ratifications
    where dharma_id = p_dharma_id and stage = 'scenario_challenge' and response_text is not null;
  if answered_count < 1 then
    raise exception 'at least one scenario challenge must be answered before proceeding';
  end if;
  update dharma_ratification_state set stage = 'objection_window', stage_started_at = now() where dharma_id = p_dharma_id;
end;
$$;

create or replace function public.raise_objection(p_dharma_id uuid, p_wizard_phase text, p_objection_text text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  new_id uuid;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'objection_window' then
    raise exception 'not in the objection window';
  end if;
  if p_wizard_phase is null or length(trim(p_wizard_phase)) = 0 then
    raise exception 'an objection must cite a specific wizard phase';
  end if;
  insert into dharma_ratifications (dharma_id, user_id, stage, objection_phase, response_text)
  values (p_dharma_id, auth.uid(), 'objection', p_wizard_phase, p_objection_text)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.advance_to_voting(p_dharma_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
begin
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'objection_window' then
    raise exception 'not in the objection window';
  end if;
  if st.stage_started_at > now() - interval '24 hours' then
    raise exception 'the objection window must stay open at least 24 hours';
  end if;
  update dharma_ratification_state set stage = 'voting', stage_started_at = now() where dharma_id = p_dharma_id;
end;
$$;

create or replace function public.cast_vote(p_dharma_id uuid, p_vote text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  st record;
  h record;
  total_members int;
  approve_count int;
  veto_count int;
  quorum_met boolean := false;
begin
  if p_vote not in ('approve', 'veto') then
    raise exception 'vote must be approve or veto';
  end if;
  select * into d from dharmas where id = p_dharma_id;
  if not found or not public.is_household_member(d.household_id) then
    raise exception 'not permitted';
  end if;
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'voting' then
    raise exception 'not in the voting stage';
  end if;

  insert into dharma_ratifications (dharma_id, user_id, stage, vote)
  values (p_dharma_id, auth.uid(), 'voting', p_vote)
  on conflict (dharma_id, user_id) where stage = 'voting'
  do update set vote = excluded.vote;

  select * into h from households where id = d.household_id;
  select count(*) into total_members from household_members where household_id = d.household_id;
  select count(*) into approve_count from dharma_ratifications where dharma_id = p_dharma_id and stage = 'voting' and vote = 'approve';
  select count(*) into veto_count from dharma_ratifications where dharma_id = p_dharma_id and stage = 'voting' and vote = 'veto';

  if h.veto_enabled and veto_count > 0 then
    return; -- blocked by veto; stays in voting stage
  end if;

  if h.quorum_type = 'unanimous' then
    quorum_met := approve_count >= total_members;
  else
    quorum_met := approve_count > total_members / 2.0;
  end if;

  if quorum_met then
    update dharma_ratification_state set stage = 'cooling_off', stage_started_at = now() where dharma_id = p_dharma_id;
  end if;
end;
$$;

create or replace function public.finalize_ratification(p_dharma_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  st record;
begin
  select * into st from dharma_ratification_state where dharma_id = p_dharma_id;
  if not found or st.stage <> 'cooling_off' then
    raise exception 'not in the cooling-off stage';
  end if;
  if st.stage_started_at > now() - interval '24 hours' then
    raise exception 'the 24-hour cooling-off period has not elapsed yet';
  end if;
  update dharma_ratification_state set stage = 'ratified' where dharma_id = p_dharma_id;
  update dharmas set status = 'ACTIVE' where id = p_dharma_id and status = 'PROPOSED';
end;
$$;

-- ---------- 9. Violation detection + consequence execution ----------
-- Optional link: a Practice (tracked, gracable) can implement a Dharma
-- (immutable vow), which is what lets a check-in be evaluated against that
-- dharma's violation_condition/severity_tiers.
alter table practices add column if not exists dharma_id uuid references dharmas(id);

create table if not exists dharma_consequence_events (
  id uuid primary key default gen_random_uuid(),
  dharma_id uuid not null references dharmas(id) on delete cascade,
  checkin_id uuid references practice_checkins(id) on delete set null,
  tier text not null,
  consequence_type text not null check (consequence_type in ('reflect','cooldown','review_trigger','household_escalation','restorative_action')),
  detail jsonb,
  created_at timestamptz not null default now()
);

alter table dharma_consequence_events enable row level security;

drop policy if exists "see consequence events on dharma you can see" on dharma_consequence_events;
create policy "see consequence events on dharma you can see"
  on dharma_consequence_events for select
  using (
    dharma_id in (
      select id from dharmas
      where (space = 'personal' and owner_id = auth.uid())
         or (space = 'shared' and public.is_household_member(household_id))
    )
  );
-- no insert policy: rows are only ever written by the security-definer
-- trigger below, so RLS default-denies client-side inserts.

-- severity_tiers convention: a jsonb array of
--   { "tier": "Minor"|"Moderate"|"Major"|"Critical",
--     "trigger": { "count": <int> },   -- lapses within a rolling 30-day window
--     "consequence": { "type": "reflect"|"cooldown"|"review_trigger"|"household_escalation"|"restorative_action", ... } }
-- On a lapse, the highest tier whose trigger count is met fires automatically.
create or replace function public.evaluate_dharma_violation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  prac record;
  d record;
  lapse_count int;
  chosen jsonb := null;
  t jsonb;
begin
  if new.status <> 'lapsed' then
    return new;
  end if;

  select * into prac from practices where id = new.practice_id;
  if prac.dharma_id is null then
    return new;
  end if;

  select * into d from dharmas where id = prac.dharma_id;
  if d.id is null or d.status <> 'ACTIVE' then
    return new;
  end if;

  select count(*) into lapse_count
  from practice_checkins
  where practice_id = new.practice_id
    and status = 'lapsed'
    and date >= (new.date::date - interval '30 days');

  for t in select * from jsonb_array_elements(coalesce(d.severity_tiers, '[]'::jsonb))
  loop
    if (t->'trigger'->>'count')::int <= lapse_count
       and (chosen is null or (t->'trigger'->>'count')::int > (chosen->'trigger'->>'count')::int) then
      chosen := t;
    end if;
  end loop;

  if chosen is null then
    return new;
  end if;

  insert into dharma_consequence_events (dharma_id, checkin_id, tier, consequence_type, detail)
  values (d.id, new.id, chosen->>'tier', chosen->'consequence'->>'type', chosen->'consequence');

  if chosen->'consequence'->>'type' = 'review_trigger' then
    update dharmas set status = 'UNDER_REVIEW' where id = d.id and status = 'ACTIVE';
  end if;

  return new;
end;
$$;

drop trigger if exists practice_checkin_violation_check on practice_checkins;
create trigger practice_checkin_violation_check
  after insert or update on practice_checkins
  for each row execute function public.evaluate_dharma_violation();
