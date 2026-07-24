// Small pure helpers shared across the vow screens: streak math and date
// formatting. Deliberately dependency-free and easy to reason about.

export const MILESTONES = [7, 21, 108];

export function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function dateOnly(str) {
  return new Date(str.slice(0, 10) + "T00:00:00");
}

// Current daily streak: consecutive days marked "done", counting back from
// today. Today counts if it's already done; otherwise the streak runs up to
// yesterday and today is simply still open.
export function computeDailyStreak(checkins) {
  const done = new Set(checkins.filter((c) => c.status === "done").map((c) => c.date));
  const cursor = dateOnly(todayStr());
  // If today isn't done yet, start counting from yesterday.
  if (!done.has(todayStr())) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (done.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// Weekly-target vow: bucket check-ins into 7-day weeks since creation. A week
// is "met" when enough "done" days land in it. One bead per fully-elapsed week.
export function computeWeeklyBuckets(createdAt, checkins, weeklyTarget) {
  const start = dateOnly(createdAt || todayStr());
  const today = dateOnly(todayStr());
  const msDay = 86400000;
  const totalWeeks = Math.floor((today - start) / msDay / 7);

  const buckets = [];
  for (let w = 0; w < totalWeeks; w++) {
    const bucketStart = new Date(start.getTime() + w * 7 * msDay);
    const bucketEnd = new Date(start.getTime() + (w * 7 + 6) * msDay);
    const doneCount = checkins.filter((c) => {
      const d = dateOnly(c.date);
      return c.status === "done" && d >= bucketStart && d <= bucketEnd;
    }).length;
    buckets.push({ key: `week-${w}`, met: doneCount >= weeklyTarget });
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

// "done" days landing in the current (still-open) week, for the "2 of 3 this
// week" caption on a weekly vow.
export function doneThisWeek(createdAt, checkins) {
  const start = dateOnly(createdAt || todayStr());
  const today = dateOnly(todayStr());
  const msDay = 86400000;
  const weeksElapsed = Math.floor((today - start) / msDay / 7);
  const weekStart = new Date(start.getTime() + weeksElapsed * 7 * msDay);
  return checkins.filter((c) => c.status === "done" && dateOnly(c.date) >= weekStart).length;
}

export function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
