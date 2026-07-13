import React, { useState } from "react";
import { Modal, Badge } from "./ui.jsx";
import { pickCelebration } from "../lib/celebrations.js";

const CONFETTI = ["🪔", "✨", "🌸", "🎉", "🪷", "✨", "🌼", "🎊", "🪔", "✨", "🌸", "🪷"];

/** Shown once per completed mala (108 kept days). The decree stays sealed
 *  until revealed — and the pick is deterministic, so both partners see the
 *  same one. */
export default function MalaCelebration({ dharma, malaNumber, onClose }) {
  const [revealed, setRevealed] = useState(false);
  const decree = pickCelebration(dharma.id, malaNumber);

  return (
    <Modal title="A mala is complete" onClose={onClose} accent="var(--turmeric)">
      <div style={{ position: "relative", overflow: "hidden", margin: "-8px 0 4px" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className="confetti-piece"
              style={{ left: `${(i / CONFETTI.length) * 100}%`, animationDelay: `${(i % 6) * 0.35}s`, fontSize: i % 3 === 0 ? 18 : 13 }}
            >
              {c}
            </span>
          ))}
        </div>

        <div style={{ textAlign: "center", padding: "18px 8px 8px" }}>
          <p className="mono" style={{ fontSize: 10, letterSpacing: "0.25em", textTransform: "uppercase", color: "var(--turmeric)", marginBottom: 8 }}>
            108 days unbroken · mala {malaNumber}
          </p>
          <p className="display" style={{ fontSize: 22, fontWeight: 500, fontStyle: "italic", margin: "0 0 6px" }}>
            “{dharma.title}”
          </p>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", margin: "0 0 20px" }}>
            You held this vow every single day for a full mala. That deserves more than a badge —
            a celebration decree has been sealed for the two of you.
          </p>

          {!revealed ? (
            <button
              className="btn-primary btn-block"
              style={{ background: "var(--turmeric)", borderColor: "var(--turmeric)" }}
              onClick={() => setRevealed(true)}
            >
              🎁 Break the seal
            </button>
          ) : (
            <div className="reveal">
              <div style={{ border: "1px solid var(--turmeric)", background: "#c9a22711", padding: 18, textAlign: "left", marginBottom: 14 }}>
                <Badge tone="warn">{decree.category}</Badge>
                <p style={{ fontSize: 15, lineHeight: 1.7, margin: "10px 0 0" }}>{decree.text}</p>
              </div>
              <p style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic", marginBottom: 14 }}>
                The decree is the same on both your devices — no rerolls, no substitutions. Honour it within the week.
              </p>
              <button className="btn-primary btn-block" onClick={onClose}>
                We accept — celebration pending
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
