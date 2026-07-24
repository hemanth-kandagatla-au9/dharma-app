import React, { useEffect, useState } from "react";
import { Check, Undo2, Users } from "lucide-react";
import { getCheckins, markDone, undoCheckin } from "../lib/api";
import { todayStr, computeDailyStreak, computeWeeklyBuckets, computeWeeklyStreak, doneThisWeek } from "./Shared.jsx";
import Mala from "./Mala.jsx";
import { Skeleton } from "./ui.jsx";

const MALA_LENGTH = 108;

function weeklyTarget(vow) {
  return vow.cadence?.type === "weekly" && Number(vow.cadence.target) > 0 ? Number(vow.cadence.target) : null;
}

export default function VowCard({ vow, userId, className = "", onOpen, onChanged, onToast }) {
  const trackable = vow.status === "ACTIVE" && !!userId;
  const [checkins, setCheckins] = useState(trackable ? null : []);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!trackable) return;
    try {
      setCheckins(await getCheckins(userId, vow.id, vow.created_at.slice(0, 10)));
    } catch (e) {
      onToast?.({ message: e.message || String(e), tone: "danger" });
      setCheckins([]);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vow.id, trackable]);

  const target = weeklyTarget(vow);
  let tracking = null;
  if (trackable && checkins !== null) {
    const doneToday = checkins.some((c) => c.date === todayStr() && c.status === "done");
    if (target) {
      const buckets = computeWeeklyBuckets(vow.created_at, checkins, target);
      tracking = {
        streak: computeWeeklyStreak(buckets),
        unit: "week",
        beads: buckets.slice(-14).map((b) => ({ key: b.key, status: b.met ? "met" : "unmet" })),
        doneToday,
        thisWeek: doneThisWeek(vow.created_at, checkins),
      };
    } else {
      const streak = computeDailyStreak(checkins);
      const done = new Set(checkins.filter((c) => c.status === "done").map((c) => c.date));
      const beads = [];
      const cursor = new Date(todayStr() + "T00:00:00");
      // show up to the last 13 days plus today
      for (let i = 13; i >= 1; i--) {
        const d = new Date(cursor);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        beads.push({ key, status: done.has(key) ? "done" : "unmet" });
      }
      beads.push({ key: todayStr(), status: doneToday ? "done" : "empty" });
      tracking = { streak, unit: "day", beads, doneToday };
    }
  }

  async function handleDone() {
    setBusy(true);
    try {
      await markDone(userId, vow.id, todayStr());
      await load();
      onChanged?.();
    } catch (e) {
      onToast?.({ message: e.message || String(e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo() {
    setBusy(true);
    try {
      await undoCheckin(userId, vow.id, todayStr());
      await load();
      onChanged?.();
    } catch (e) {
      onToast?.({ message: e.message || String(e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const archived = vow.status === "ARCHIVED";

  return (
    <div className={`inscription ${className}`} style={archived ? { opacity: 0.7 } : undefined}>
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, cursor: onOpen ? "pointer" : undefined }}
        onClick={onOpen}
        onKeyDown={onOpen ? (e) => e.key === "Enter" && onOpen() : undefined}
        role={onOpen ? "button" : undefined}
        tabIndex={onOpen ? 0 : undefined}
        aria-label={onOpen ? `Open ${vow.title}` : undefined}
      >
        <h3 className="display inscription-title">{vow.title}</h3>
        {vow.space === "shared" && (
          <span className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--tulsi)", whiteSpace: "nowrap" }}>
            <Users size={11} /> Shared
          </span>
        )}
      </div>
      <div className="inscription-rule" />
      {vow.description && <p className="inscription-desc">{vow.description}</p>}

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

          {target && (
            <p className="mono" style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 6 }}>
              {tracking.thisWeek} of {target} this week
            </p>
          )}

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {!tracking.doneToday ? (
              <button disabled={busy} onClick={handleDone} style={doneBtn}>
                <Check size={15} /> {target ? "Mark today" : "Kept today"}
              </button>
            ) : (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <span style={{ fontSize: 13, color: "var(--tulsi)", fontStyle: "italic" }}>Kept today ✓</span>
                <button disabled={busy} onClick={handleUndo} className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "none", border: "none", color: "var(--ink-soft)", fontSize: 11 }}>
                  <Undo2 size={13} /> Undo
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {archived && (
        <p className="mono" style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 10, textTransform: "uppercase", letterSpacing: "0.1em" }}>
          Archived
        </p>
      )}
    </div>
  );
}

const doneBtn = {
  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
  background: "var(--turmeric)", color: "white", border: "none", padding: "10px 0", fontSize: 13,
  borderRadius: "var(--radius-control)",
};
