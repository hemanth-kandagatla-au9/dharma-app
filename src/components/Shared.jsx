import React from "react";

export const MILESTONES = [7, 21, 108];
export const TAG_NAME_MAX = 60;
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 4000;

export function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function dateOnly(str) {
  return new Date(str.slice(0, 10) + "T00:00:00");
}

// Daily-goal streak: consecutive done/grace days counting back from
// yesterday (today is still "in progress" and doesn't count either way
// until resolved), stopping at the first lapse or first unresolved gap.
export function computeDailyStreak(checkins, createdAt) {
  const byDate = {};
  for (const c of checkins) byDate[c.date] = c.status;

  const startBound = dateOnly(createdAt || todayStr());
  let streak = 0;
  const cursor = dateOnly(todayStr());
  cursor.setDate(cursor.getDate() - 1);

  while (cursor >= startBound) {
    const key = cursor.toISOString().slice(0, 10);
    const status = byDate[key];
    if (status === "done" || status === "grace") {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break; // 'lapsed', or an unresolved gap — either stops the count
    }
  }
  return streak;
}

// does yesterday (or an earlier day back to createdAt) have no checkin at all?
export function findUnresolvedGap(checkins, createdAt) {
  const byDate = {};
  for (const c of checkins) byDate[c.date] = c.status;
  const startBound = dateOnly(createdAt || todayStr());
  const cursor = dateOnly(todayStr());
  cursor.setDate(cursor.getDate() - 1);

  while (cursor >= startBound) {
    const key = cursor.toISOString().slice(0, 10);
    if (!(key in byDate)) return key;
    if (byDate[key] === "lapsed") return null; // streak already properly ended, nothing to resolve
    cursor.setDate(cursor.getDate() - 1);
  }
  return null;
}

// Weekly-target goal: bucket checkins into 7-day weeks since creation; a
// week is "met" if enough 'done' days landed in it, or a single 'grace'
// covers the whole week. One mala bead per completed (fully-elapsed) week.
export function computeWeeklyBuckets(createdAt, checkins, weeklyTarget) {
  const start = dateOnly(createdAt || todayStr());
  const today = dateOnly(todayStr());
  const msDay = 86400000;
  const totalWeeks = Math.floor((today - start) / msDay / 7);

  const buckets = [];
  for (let w = 0; w < totalWeeks; w++) {
    const bucketStart = new Date(start.getTime() + w * 7 * msDay);
    const bucketEnd = new Date(start.getTime() + (w * 7 + 6) * msDay);
    const inBucket = checkins.filter((c) => {
      const d = dateOnly(c.date);
      return d >= bucketStart && d <= bucketEnd;
    });
    const doneCount = inBucket.filter((c) => c.status === "done").length;
    const hasGrace = inBucket.some((c) => c.status === "grace");
    buckets.push({ key: `week-${w}`, met: doneCount >= weeklyTarget || hasGrace, grace: hasGrace });
  }
  return buckets;
}

export function computeWeeklyStreak(buckets) {
  let s = 0;
  for (let i = buckets.length - 1; i >= 0; i--) {
    if (buckets[i].met) s++;
    else break;
  }
  return s;
}

export function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function EmptyState({ title, body }) {
  return (
    <div style={{ textAlign: "center", padding: "36px 20px", maxWidth: 460, margin: "0 auto" }}>
      <p className="display" style={{ fontSize: 20, fontWeight: 600, fontStyle: "italic", color: "var(--sindoor)", marginBottom: 8 }}>{title}</p>
      <p style={{ fontSize: 14, color: "var(--ink)", margin: 0, lineHeight: 1.6 }}>{body}</p>
    </div>
  );
}

export function TagPills({ tags }) {
  if (!tags?.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      {tags.map((t) => (
        <span key={t.id} className="mono" style={{ fontSize: 10, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--ink-soft)", border: "1px solid var(--line)", padding: "2px 8px" }}>
          {t.name}
        </span>
      ))}
    </div>
  );
}
