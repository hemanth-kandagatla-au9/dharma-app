-- ============================================================
-- migration_simplify.sql  —  SIMPLIFICATION REVAMP (idempotent)
-- ============================================================
-- Turns the write-once, wizard-gated, ratified "dharma" model into a
-- simple, friendly vow tracker:
--
--   * vows are created directly as ACTIVE  (no DRAFT / 10-step wizard)
--   * vows are freely EDITABLE and DELETABLE by their owner / household
--   * shared vows activate immediately     (no 5-stage ratification)
--   * daily or weekly check-ins with streaks
--   * NO violation-detection / consequence engine
--   * NO review-cadence auto-flip to UNDER_REVIEW
--
-- This migration only relaxes rules and adds two small columns; it does
-- not drop any tables, so existing data is preserved. Safe to run more
-- than once.  Apply it in the Supabase SQL editor.
-- ============================================================

-- ------------------------------------------------------------
-- 1. New columns
-- ------------------------------------------------------------
-- How often a vow is kept. { "type": "daily" } or { "type": "weekly", "target": <int> }
alter table dharmas
  add column if not exists cadence jsonb not null default '{"type":"daily"}'::jsonb;

-- Journal reflections can now be tied straight to a vow (not only to a
-- check-in). Nullable — a standalone note has no vow.
alter table dharma_reflections
  add column if not exists dharma_id uuid references dharmas(id) on delete cascade;

-- ------------------------------------------------------------
-- 2. Dharmas: create ACTIVE directly, edit + delete freely
-- ------------------------------------------------------------
-- Replace the DRAFT-only INSERT policies.
drop policy if exists "owners insert their own personal dharma" on dharmas;
create policy "owners insert their own personal dharma"
  on dharmas for insert
  with check (space = 'personal' and owner_id = auth.uid() and created_by = auth.uid());

drop policy if exists "household members propose shared dharma" on dharmas;
drop policy if exists "household members create shared dharma" on dharmas;
create policy "household members create shared dharma"
  on dharmas for insert
  with check (space = 'shared' and created_by = auth.uid() and public.is_household_member(household_id));

-- Replace the "DRAFT rows only" UPDATE policy with full owner / member edit.
drop policy if exists "creator can edit their own draft dharma" on dharmas;
drop policy if exists "owner edits personal dharma" on dharmas;
create policy "owner edits personal dharma"
  on dharmas for update
  using (space = 'personal' and owner_id = auth.uid())
  with check (space = 'personal' and owner_id = auth.uid());

drop policy if exists "household members edit shared dharma" on dharmas;
create policy "household members edit shared dharma"
  on dharmas for update
  using (space = 'shared' and public.is_household_member(household_id))
  with check (space = 'shared' and public.is_household_member(household_id));

-- Replace the "DRAFT rows only" DELETE policy: owners delete personal vows;
-- the creator deletes shared vows.
drop policy if exists "creator can delete their own draft dharma" on dharmas;
drop policy if exists "owner deletes personal dharma" on dharmas;
create policy "owner deletes personal dharma"
  on dharmas for delete
  using (space = 'personal' and owner_id = auth.uid());

drop policy if exists "creator deletes shared dharma" on dharmas;
create policy "creator deletes shared dharma"
  on dharmas for delete
  using (space = 'shared' and created_by = auth.uid());

-- ------------------------------------------------------------
-- 3. Check-ins: allow "undo" (delete). Insert policy already
--    requires the vow to be ACTIVE, which still holds.
-- ------------------------------------------------------------
drop policy if exists "users delete their own dharma checkins" on dharma_checkins;
create policy "users delete their own dharma checkins"
  on dharma_checkins for delete
  using (user_id = auth.uid());

-- ------------------------------------------------------------
-- 4. Reflections (journal): allow edit + delete of your own notes.
-- ------------------------------------------------------------
drop policy if exists "users update their own dharma reflections" on dharma_reflections;
create policy "users update their own dharma reflections"
  on dharma_reflections for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "users delete their own dharma reflections" on dharma_reflections;
create policy "users delete their own dharma reflections"
  on dharma_reflections for delete
  using (user_id = auth.uid());

-- ------------------------------------------------------------
-- 5. Retire the heavy machinery
-- ------------------------------------------------------------
-- No more automatic violation detection / tiered consequences on a lapse.
drop trigger if exists dharma_checkin_violation_check on dharma_checkins;

-- Note: the ratification RPCs, the wizard, and check_due_reviews are simply
-- no longer called by the app. New vows never set a review_cadence, so the
-- review auto-flip can never match them even if an old cron job still runs.
-- ============================================================
