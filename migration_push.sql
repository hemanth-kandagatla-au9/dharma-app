-- MIGRATION #5: web push notifications.
--
-- Stores each device's push subscription so the send-reminders Edge Function
-- can deliver notifications (reviews due, proposals awaiting ratification)
-- even when the app is closed. Idempotent.

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  subscription jsonb not null,        -- PushSubscription.toJSON(): { endpoint, keys: { p256dh, auth } }
  endpoint text generated always as (subscription->>'endpoint') stored,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table push_subscriptions enable row level security;

drop policy if exists "users manage their own push subscriptions" on push_subscriptions;
create policy "users manage their own push subscriptions"
  on push_subscriptions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Flip every user's overdue ACTIVE dharmas to UNDER_REVIEW in one pass.
-- Called by the scheduled Edge Function (service role) before it sends
-- notifications; complements the per-user check_due_reviews that runs on
-- app open. Not callable by clients.
create or replace function public.check_all_due_reviews()
returns int
language sql
security definer
set search_path = public
as $$
  with flipped as (
    update dharmas
    set status = 'UNDER_REVIEW'
    where status = 'ACTIVE'
      and review_cadence is not null
      and (review_cadence->>'next_review_at') is not null
      and (review_cadence->>'next_review_at')::timestamptz <= now()
    returning 1
  )
  select count(*)::int from flipped;
$$;

revoke execute on function public.check_all_due_reviews() from public, anon, authenticated;
