import React, { useState } from "react";
import { X } from "lucide-react";
import { markPracticeDone, invokePracticeGrace, reportPracticeLapse } from "../lib/api";
import { formatDate } from "./Shared.jsx";

// Used two ways:
//  - allowMarkDone=true: resolving a past, unmarked day ("yesterday's bead")
//  - allowMarkDone=false: proactively reporting *today* as lapsed
export default function ResolvePracticeDayModal({ userId, practice, date, allowMarkDone, graceAvailable, onClose, onResolved }) {
  const [action, setAction] = useState(null); // null | "grace" | "lapse"
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function markDone() {
    setBusy(true);
    setError("");
    try {
      await markPracticeDone(userId, practice.id, date);
      onResolved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmReason() {
    if (!reason.trim()) return;
    setBusy(true);
    setError("");
    try {
      if (action === "grace") await invokePracticeGrace(userId, practice.id, date, reason.trim());
      else await reportPracticeLapse(userId, practice.id, date, reason.trim());
      onResolved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-sheet">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <h3 className="display" style={{ fontSize: 20, fontWeight: 500 }}>{practice.title}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none" }}><X size={20} color="var(--ink-soft)" /></button>
        </div>

        {action === null ? (
          <>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>
              {allowMarkDone
                ? `${formatDate(date)}'s bead is unmarked. What happened?`
                : "Report today as lapsed?"}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {allowMarkDone && (
                <button className="btn-primary" style={{ background: "var(--turmeric)" }} disabled={busy} onClick={markDone}>Mark done</button>
              )}
              {graceAvailable && (
                <button className="btn-primary" style={{ background: "var(--sindoor)" }} onClick={() => setAction("grace")}>Use Grace</button>
              )}
              <button className="btn-outline" onClick={() => setAction("lapse")}>
                {allowMarkDone ? "Accept the lapse — restart the mala" : "Report as lapsed"}
              </button>
            </div>
            {error && <p style={{ color: "var(--sindoor)", fontSize: 13, marginTop: 12 }}>{error}</p>}
          </>
        ) : (
          <>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 16 }}>
              {action === "grace" ? "This is your one Grace for this practice in the last 30 days. What happened?" : "What happened?"}
            </p>
            <textarea
              className="input"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="A reason is required."
              autoFocus
              style={{ marginBottom: 14 }}
            />
            {error && <p style={{ color: "var(--sindoor)", fontSize: 13, marginBottom: 12 }}>{error}</p>}
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn-outline" style={{ flex: 1 }} onClick={() => setAction(null)}>Back</button>
              <button
                className="btn-primary"
                style={{ flex: 1, background: action === "grace" ? "var(--sindoor)" : "var(--ink)" }}
                disabled={!reason.trim() || busy}
                onClick={confirmReason}
              >
                Confirm
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
