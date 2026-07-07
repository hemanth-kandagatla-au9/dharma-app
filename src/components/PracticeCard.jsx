import React, { useEffect, useState } from "react";
import { Check, Pause, Play, Archive } from "lucide-react";
import { getPracticeCheckinsSince, markPracticeDone, updatePracticeStatus } from "../lib/api";
import {
  todayStr,
  computeDailyStreak,
  computeWeeklyBuckets,
  computeWeeklyStreak,
  findUnresolvedGap,
  TagPills,
  formatDate,
} from "./Shared.jsx";
import Mala from "./Mala.jsx";
import ResolvePracticeDayModal from "./ResolvePracticeDayModal.jsx";

export default function PracticeCard({ practice, userId, graceInfo, onChanged }) {
  const [checkins, setCheckins] = useState(practice._debugCheckins ?? null); // null = loading
  const [resolving, setResolving] = useState(null); // { date, allowMarkDone } | null
  const [busy, setBusy] = useState(false);

  async function load() {
    if (practice._debugCheckins) {
      setCheckins(practice._debugCheckins);
      return;
    }
    const rows = await getPracticeCheckinsSince(userId, practice.id, practice.created_at.slice(0, 10));
    setCheckins(rows);
  }

  useEffect(() => {
    load();
  }, [practice.id]);

  if (checkins === null) return <div className="card" style={{ minHeight: 90 }} />;

  const graceAvailable = !graceInfo || graceInfo.available;
  const isDaily = practice.goal_type === "daily";

  let streak, beads, cycleLength, unit, gapDate, todayCheckin;

  if (isDaily) {
    streak = computeDailyStreak(checkins, practice.created_at);
    cycleLength = practice.mala_length;
    unit = "day";
    gapDate = findUnresolvedGap(checkins, practice.created_at);
    todayCheckin = checkins.find((c) => c.date === todayStr());
    const byDate = {};
    for (const c of checkins) byDate[c.date] = c.status;
    const cyclePos = streak % cycleLength === 0 && streak > 0 ? cycleLength : streak % cycleLength;
    const beadDates = [];
    const cursor = new Date(todayStr() + "T00:00:00");
    cursor.setDate(cursor.getDate() - 1);
    for (let i = 0; i < Math.min(cyclePos, 13); i++) {
      beadDates.unshift(cursor.toISOString().slice(0, 10));
      cursor.setDate(cursor.getDate() - 1);
    }
    beads = beadDates.map((d) => ({ key: d, status: byDate[d] || "done" }));
    beads.push({ key: todayStr(), status: byDate[todayStr()] || "empty" }); // today's bead, awaiting a tap
  } else {
    const buckets = computeWeeklyBuckets(practice.created_at, checkins, practice.weekly_target_count);
    streak = computeWeeklyStreak(buckets);
    cycleLength = practice.mala_length;
    unit = "week";
    beads = buckets.slice(-14).map((b) => ({ key: b.key, status: b.grace ? "grace" : b.met ? "met" : "unmet" }));
    todayCheckin = checkins.find((c) => c.date === todayStr());
  }

  async function handleDone() {
    setBusy(true);
    try {
      await markPracticeDone(userId, practice.id, todayStr());
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(status) {
    setBusy(true);
    try {
      await updatePracticeStatus(practice.id, status);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 className="display" style={{ fontSize: 17, fontWeight: 500, margin: 0 }}>{practice.title}</h3>
          <TagPills tags={practice.tags} />
        </div>
        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          {practice.status === "active" ? (
            <IconBtn title="Pause" onClick={() => handleStatus("paused")}><Pause size={14} /></IconBtn>
          ) : (
            <IconBtn title="Resume" onClick={() => handleStatus("active")}><Play size={14} /></IconBtn>
          )}
          <IconBtn title="Retire" onClick={() => handleStatus("retired")}><Archive size={14} /></IconBtn>
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <Mala beads={beads} streakCount={streak} cycleLength={cycleLength} unit={unit} />
      </div>

      {!graceAvailable && (
        <p className="mono" style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 6 }}>
          Grace used {formatDate(graceInfo.lastGraceDate)}
        </p>
      )}

      {gapDate && (
        <div style={{ marginTop: 10, padding: 10, border: "1px solid var(--sindoor)", background: "#8c3b2e0d" }}>
          <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 8 }}>
            {formatDate(gapDate)}'s bead is unmarked.
          </p>
          <button className="btn-outline" style={{ fontSize: 11, padding: "6px 12px", borderColor: "var(--sindoor)", color: "var(--sindoor)" }} onClick={() => setResolving({ date: gapDate, allowMarkDone: true })}>
            Resolve
          </button>
        </div>
      )}

      {practice.status === "active" && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {!todayCheckin ? (
            <>
              <button disabled={busy} onClick={handleDone} style={doneBtn}>
                <Check size={15} /> Mark done
              </button>
              <button
                disabled={busy}
                onClick={() => setResolving({ date: todayStr(), allowMarkDone: false })}
                style={{ ...doneBtn, flex: "0 0 auto", background: "transparent", color: "var(--ink-soft)", border: "1px solid var(--line)" }}
              >
                Lapsed today?
              </button>
            </>
          ) : (
            <p style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic", margin: 0 }}>
              {todayCheckin.status === "done" ? "Done for today." : todayCheckin.status === "grace" ? "Grace used today." : "Marked lapsed today."}
            </p>
          )}
        </div>
      )}

      {resolving && (
        <ResolvePracticeDayModal
          userId={userId}
          practice={practice}
          date={resolving.date}
          allowMarkDone={resolving.allowMarkDone}
          graceAvailable={graceAvailable}
          onClose={() => setResolving(null)}
          onResolved={() => {
            setResolving(null);
            load();
          }}
        />
      )}
    </div>
  );
}

const doneBtn = {
  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
  background: "var(--turmeric)", color: "white", border: "none", padding: "10px 0", fontSize: 13,
};

function IconBtn({ children, onClick, title }) {
  return (
    <button title={title} onClick={onClick} style={{ background: "none", border: "none", color: "var(--ink-soft)", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {children}
    </button>
  );
}
