import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { getDharmaCheckinsSince, markDharmaDone } from "../lib/api";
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
import ResolveDharmaDayModal from "./ResolveDharmaDayModal.jsx";
import MalaCelebration from "./MalaCelebration.jsx";
import { StatusBadge, Skeleton } from "./ui.jsx";

const MALA_LENGTH = 108;

// A dharma whose measurability was defined as FREQUENCY-per-week tracks in
// weekly buckets (like the old weekly-target practices); everything else
// tracks daily.
function weeklyTarget(dharma) {
  const p = dharma.violation_condition?.measurability_params;
  if (dharma.measurability_type === "FREQUENCY" && p?.per === "week" && Number(p?.times) > 0) {
    return Number(p.times);
  }
  return null;
}

export default function DharmaCard({ dharma, userId, graceInfo, className = "", onOpen, onChanged }) {
  const trackable = dharma.status === "ACTIVE" && userId;
  const [checkins, setCheckins] = useState(trackable ? null : []); // null = loading
  const [resolving, setResolving] = useState(null); // { date, allowMarkDone } | null
  const [celebrating, setCelebrating] = useState(null); // mala number | null
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!trackable) return;
    const rows = await getDharmaCheckinsSince(userId, dharma.id, dharma.created_at.slice(0, 10));
    setCheckins(rows);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dharma.id, trackable]);

  // Grace is only offered if the dharma's exceptions include a grace entry
  // (set in the wizard) and it hasn't been used in the rolling 30-day window.
  const hasGraceException = (dharma.exceptions || []).some((e) => e.source === "grace");
  const graceAvailable = hasGraceException && (!graceInfo || graceInfo.available);

  let tracking = null;
  if (trackable && checkins !== null) {
    const target = weeklyTarget(dharma);
    if (target) {
      const buckets = computeWeeklyBuckets(dharma.created_at, checkins, target);
      const streak = computeWeeklyStreak(buckets);
      tracking = {
        streak,
        unit: "week",
        beads: buckets.slice(-14).map((b) => ({ key: b.key, status: b.grace ? "grace" : b.met ? "met" : "unmet" })),
        gapDate: null,
        todayCheckin: checkins.find((c) => c.date === todayStr()),
      };
    } else {
      const streak = computeDailyStreak(checkins, dharma.created_at);
      const byDate = {};
      for (const c of checkins) byDate[c.date] = c.status;
      const cyclePos = streak % MALA_LENGTH === 0 && streak > 0 ? MALA_LENGTH : streak % MALA_LENGTH;
      const beadDates = [];
      const cursor = new Date(todayStr() + "T00:00:00");
      cursor.setDate(cursor.getDate() - 1);
      for (let i = 0; i < Math.min(cyclePos, 13); i++) {
        beadDates.unshift(cursor.toISOString().slice(0, 10));
        cursor.setDate(cursor.getDate() - 1);
      }
      const beads = beadDates.map((d) => ({ key: d, status: byDate[d] || "done" }));
      beads.push({ key: todayStr(), status: byDate[todayStr()] || "empty" });
      tracking = {
        streak,
        unit: "day",
        beads,
        gapDate: findUnresolvedGap(checkins, dharma.created_at),
        todayCheckin: checkins.find((c) => c.date === todayStr()),
      };
    }
  }

  // Surprise: when the streak crosses a full mala (108, 216, …), spring the
  // celebration decree — once per mala per device (guarded via localStorage).
  const malasCompleted = tracking ? Math.floor(tracking.streak / MALA_LENGTH) : 0;
  useEffect(() => {
    if (!malasCompleted) return;
    const key = `mala-celebrated:${dharma.id}:${malasCompleted}`;
    if (!localStorage.getItem(key)) setCelebrating(malasCompleted);
  }, [malasCompleted, dharma.id]);

  function closeCelebration() {
    localStorage.setItem(`mala-celebrated:${dharma.id}:${celebrating}`, "1");
    setCelebrating(null);
  }

  async function handleDone() {
    setBusy(true);
    try {
      await markDharmaDone(userId, dharma.id, todayStr());
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`inscription ${className}`}>
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, cursor: onOpen ? "pointer" : undefined }}
        onClick={onOpen}
        onKeyDown={onOpen ? (e) => e.key === "Enter" && onOpen() : undefined}
        role={onOpen ? "button" : undefined}
        tabIndex={onOpen ? 0 : undefined}
        aria-label={onOpen ? `Open history for ${dharma.title}` : undefined}
      >
        <h3 className="display inscription-title">{dharma.title}</h3>
        <StatusBadge status={dharma.status} hideActive />
      </div>
      <div className="inscription-rule" />
      {dharma.description && <p className="inscription-desc">{dharma.description}</p>}
      <TagPills tags={dharma.tags} />
      {dharma.space === "shared" && (
        <p className="mono" style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Proposed by {dharma.creatorName || "a member"} · {formatDate(dharma.created_at)}
        </p>
      )}

      {trackable && checkins === null && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }} aria-busy="true">
          <Skeleton height={13} width="55%" />
          <Skeleton height={40} />
        </div>
      )}

      {trackable && tracking && (
        <>
          <div style={{ marginTop: 12 }}>
            <Mala beads={tracking.beads} streakCount={tracking.streak} cycleLength={MALA_LENGTH} unit={tracking.unit} />
          </div>

          {hasGraceException && !graceAvailable && graceInfo?.lastGraceDate && (
            <p className="mono" style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 6 }}>
              Grace used {formatDate(graceInfo.lastGraceDate)}
            </p>
          )}

          {tracking.gapDate && (
            <div style={{ marginTop: 10, padding: 10, border: "1px solid var(--sindoor)", background: "#8c3b2e0d" }}>
              <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 8 }}>
                {formatDate(tracking.gapDate)}'s bead is unmarked.
              </p>
              <button className="btn-outline" style={{ fontSize: 11, padding: "6px 12px", borderColor: "var(--sindoor)", color: "var(--sindoor)" }} onClick={() => setResolving({ date: tracking.gapDate, allowMarkDone: true })}>
                Resolve
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {!tracking.todayCheckin ? (
              <>
                <button disabled={busy} onClick={handleDone} style={doneBtn}>
                  <Check size={15} /> Kept today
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
                {tracking.todayCheckin.status === "done" ? "Kept today." : tracking.todayCheckin.status === "grace" ? "Grace used today." : "Marked lapsed today."}
              </p>
            )}
          </div>
        </>
      )}

      {celebrating && (
        <MalaCelebration dharma={dharma} malaNumber={celebrating} onClose={closeCelebration} />
      )}

      {resolving && (
        <ResolveDharmaDayModal
          userId={userId}
          dharma={dharma}
          date={resolving.date}
          allowMarkDone={resolving.allowMarkDone}
          graceAvailable={graceAvailable}
          onClose={() => setResolving(null)}
          onResolved={() => {
            setResolving(null);
            load();
            onChanged?.();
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
