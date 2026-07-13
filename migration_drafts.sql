-- MIGRATION #3: drafts are discardable.
--
-- Immutability applies to inscribed (post-DRAFT) dharmas. An unfinished
-- draft was never vowed, so its creator may delete it — this is what powers
-- the "Discard" action in the Drafts section. Scenario responses attached
-- to the draft go with it via on delete cascade. Idempotent.

drop policy if exists "creator can delete their own draft dharma" on dharmas;
create policy "creator can delete their own draft dharma"
  on dharmas for delete
  using (created_by = auth.uid() and status = 'DRAFT');
