-- MIGRATION #4: recommitting after a review.
--
-- When a dharma under review is returned to ACTIVE ("keep it as written"),
-- the next_review_at must advance by one interval — otherwise the review
-- cadence check would immediately flip it back to UNDER_REVIEW. Idempotent.

create or replace function public.advance_dharma_status(p_dharma_id uuid, p_target_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cur record;
  allowed boolean := false;
  new_cadence jsonb;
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

  -- Recommit after review: push the next review one interval into the future,
  -- or the cadence check would flip it straight back to UNDER_REVIEW.
  new_cadence := cur.review_cadence;
  if p_target_status = 'ACTIVE'
     and cur.status = 'UNDER_REVIEW'
     and cur.review_cadence ? 'interval_days' then
    new_cadence := jsonb_set(
      cur.review_cadence,
      '{next_review_at}',
      to_jsonb(to_char(
        (now() at time zone 'utc') + make_interval(days => (cur.review_cadence->>'interval_days')::int),
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      ))
    );
  end if;

  update dharmas set status = p_target_status, review_cadence = new_cadence where id = p_dharma_id;
end;
$$;
