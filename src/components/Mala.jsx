import React from "react";
import { MILESTONES } from "./Shared.jsx";

// beads: array of { key, status } oldest-first, already limited to the
// current cycle. streakCount/cycleLength drive the caption text.
export default function Mala({ beads, streakCount, cycleLength, unit = "day" }) {
  const shown = beads.slice(-14);
  const cyclePos = cycleLength > 0 ? (streakCount % cycleLength === 0 && streakCount > 0 ? cycleLength : streakCount % cycleLength) : streakCount;
  const completedCycles = cycleLength > 0 ? Math.floor(streakCount / cycleLength) : 0;
  const justCompleted = streakCount > 0 && streakCount % cycleLength === 0;
  const milestone = unit === "day" && MILESTONES.includes(streakCount);

  return (
    <div>
      <div className={`mala-row${justCompleted ? " mala-shimmer" : ""}`}>
        {shown.map((b, i) => {
          const filled = b.status === "done" || b.status === "met";
          const grace = b.status === "grace";
          return (
            <span
              key={b.key}
              className={`mala-bead${filled || grace ? " mala-bead-filled" : ""}${grace ? " mala-bead-grace" : ""}${i === shown.length - 1 ? " mala-bead-new" : ""}`}
              role="img"
              aria-label={grace ? "Grace used this " + unit : filled ? unit + " completed" : unit + " not completed"}
              title={grace ? "Grace used" : undefined}
            />
          );
        })}
      </div>
      <p
        className={`mono${milestone ? " milestone-badge" : ""}`}
        style={{ fontSize: 11, color: milestone ? "white" : "var(--turmeric)", marginTop: 6, display: "inline-block", padding: milestone ? "2px 8px" : 0 }}
        title={`One bead fills for each ${unit} you keep this vow. ${cycleLength} beads completes a full mala — a badge of honour — then a fresh one begins. A lapse restarts the current mala.`}
      >
        {streakCount === 0
          ? `Bead 1 of ${cycleLength} awaits — keep the vow today to fill it`
          : `${streakCount}-${unit} streak · bead ${cyclePos} of ${cycleLength}`}
        {completedCycles > 0 ? ` · ${completedCycles} mala${completedCycles > 1 ? "s" : ""} completed` : ""}
      </p>
    </div>
  );
}
