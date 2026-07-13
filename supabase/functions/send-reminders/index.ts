// Daily reminder push — Supabase Edge Function.
//
// What it does, in order:
//   1. Flips every overdue ACTIVE dharma to UNDER_REVIEW (check_all_due_reviews).
//   2. For each user, counts: their dharmas now UNDER_REVIEW, and shared
//      PROPOSED dharmas in their household awaiting them (not their own).
//   3. Sends one digest Web Push per subscribed device; prunes dead subscriptions.
//
// Deploy:   supabase functions deploy send-reminders
// Secrets:  supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
// Schedule: enable pg_cron + pg_net in Dashboard → Database → Extensions, then run in SQL Editor:
//
//   select cron.schedule(
//     'send-reminders-daily',
//     '30 2 * * *',   -- 02:30 UTC = 8:00 AM IST, daily
//     $$
//     select net.http_post(
//       url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-reminders',
//       headers := jsonb_build_object(
//         'Content-Type', 'application/json',
//         'Authorization', 'Bearer YOUR_SERVICE_ROLE_KEY'
//       ),
//       body := '{}'::jsonb
//     );
//     $$
//   );

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!
);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });

  // 1. fire due review-cadences for everyone
  const { data: flipped, error: flipErr } = await supabase.rpc("check_all_due_reviews");
  if (flipErr) console.error("check_all_due_reviews failed:", flipErr.message);

  // 2. gather what needs attention
  const [{ data: underReview }, { data: proposed }, { data: members }] = await Promise.all([
    supabase.from("dharmas").select("id, title, created_by").eq("status", "UNDER_REVIEW"),
    supabase.from("dharmas").select("id, title, created_by, household_id").eq("status", "PROPOSED").eq("space", "shared"),
    supabase.from("household_members").select("household_id, user_id"),
  ]);

  const perUser: Record<string, { reviews: number; awaiting: number }> = {};
  const bump = (uid: string, key: "reviews" | "awaiting") => {
    perUser[uid] = perUser[uid] || { reviews: 0, awaiting: 0 };
    perUser[uid][key]++;
  };

  for (const d of underReview ?? []) {
    if (d.created_by) bump(d.created_by, "reviews");
  }
  for (const d of proposed ?? []) {
    for (const m of members ?? []) {
      if (m.household_id === d.household_id && m.user_id !== d.created_by) {
        bump(m.user_id, "awaiting");
      }
    }
  }

  const userIds = Object.keys(perUser);
  if (userIds.length === 0) {
    return Response.json({ flipped: flipped ?? 0, notified: 0 });
  }

  // 3. send digests
  const { data: subs } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, subscription")
    .in("user_id", userIds);

  let sent = 0;
  for (const sub of subs ?? []) {
    const { reviews, awaiting } = perUser[sub.user_id];
    const parts: string[] = [];
    if (reviews > 0) parts.push(`${reviews} vow${reviews > 1 ? "s" : ""} due for review`);
    if (awaiting > 0) parts.push(`${awaiting} proposal${awaiting > 1 ? "s" : ""} awaiting your ratification`);
    if (parts.length === 0) continue;

    const payload = JSON.stringify({
      title: "Dharma Charter",
      body: parts.join(" · "),
      tag: "dharma-daily-digest",
      url: "/",
    });

    try {
      await webpush.sendNotification(sub.subscription, payload);
      sent++;
    } catch (err: unknown) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        // subscription expired or was revoked — clean it up
        await supabase.from("push_subscriptions").delete().eq("id", sub.id);
      } else {
        console.error(`push to ${sub.id} failed:`, err);
      }
    }
  }

  return Response.json({ flipped: flipped ?? 0, notified: sent });
});
