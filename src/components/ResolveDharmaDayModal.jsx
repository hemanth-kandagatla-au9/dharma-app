import React, { useState } from "react";
import { markDharmaDone, invokeDharmaGrace, reportDharmaLapse } from "../lib/api";
import { formatDate } from "./Shared.jsx";
import { Modal, Alert } from "./ui.jsx";

// Used two ways:
//  - allowMarkDone=true: resolving a past, unmarked day ("yesterday's bead")
//  - allowMarkDone=false: proactively reporting *today* as lapsed
export default function ResolveDharmaDayModal({ userId, dharma, date, allowMarkDone, graceAvailable, onClose, onResolved }) {
  const [action, setAction] = useState(null); // null | "grace" | "lapse"
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function markDone() {
    setBusy(true);
    setError("");
    try {
      await markDharmaDone(userId, dharma.id, date);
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
      if (action === "grace") await invokeDharmaGrace(userId, dharma.id, date, reason.trim());
      else await reportDharmaLapse(userId, dharma.id, date, reason.trim());
      onResolved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={dharma.title} onClose={onClose}>
      {action === null ? (
        <>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>
            {allowMarkDone
              ? `${formatDate(date)}'s bead is unmarked. What happened?`
              : "Report today as lapsed?"}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {allowMarkDone && (
              <button className="btn-primary" style={{ background: "var(--turmeric)", borderColor: "var(--turmeric)" }} disabled={busy} onClick={markDone}>Mark kept</button>
            )}
            {graceAvailable && (
              <button className="btn-primary" style={{ background: "var(--sindoor)", borderColor: "var(--sindoor)" }} onClick={() => setAction("grace")}>Use Grace</button>
            )}
            <button className="btn-outline" onClick={() => setAction("lapse")}>
              {allowMarkDone ? "Accept the lapse — restart the mala" : "Report as lapsed"}
            </button>
          </div>
          {error && <Alert style={{ marginTop: 12 }}>{error}</Alert>}
        </>
      ) : (
        <>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 16 }}>
            {action === "grace" ? "This is your one Grace for this dharma in the last 30 days. What happened?" : "What happened? A lapse may trigger this dharma's consequences."}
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
          {error && <Alert style={{ marginBottom: 12 }}>{error}</Alert>}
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
    </Modal>
  );
}
