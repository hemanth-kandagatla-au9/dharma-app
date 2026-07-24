import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { getReflections, addReflection, deleteReflection, getAllVows } from "../lib/api";
import { formatDate } from "./Shared.jsx";
import { EmptyState, Skeleton, Alert, Modal, IconButton } from "./ui.jsx";

export default function JournalTab({ userId, household, onToast }) {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState("");
  const [composing, setComposing] = useState(false);

  async function load() {
    try {
      setEntries(await getReflections(userId));
    } catch (e) {
      setError(e.message || String(e));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function remove(id) {
    try {
      await deleteReflection(id);
      load();
    } catch (e) {
      onToast?.({ message: e.message || String(e), tone: "danger" });
    }
  }

  if (error) return <Alert>Couldn't load the journal: {error}</Alert>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
        <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Journal</h2>
      </div>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "0 0 20px" }}>
        A quiet place to note how it's going.
      </p>

      <button
        className="btn-outline"
        style={{ width: "100%", marginBottom: 20, borderColor: "var(--sindoor)", color: "var(--sindoor)" }}
        onClick={() => setComposing(true)}
      >
        <Plus size={15} /> Write a reflection
      </button>

      {entries === null ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
          <Skeleton height={48} />
          <Skeleton height={48} width="80%" />
        </div>
      ) : entries.length === 0 ? (
        <EmptyState title="Nothing written yet" body="Jot a line whenever you want to remember how a vow felt today." />
      ) : (
        entries.map((r) => (
          <div key={r.id} style={{ padding: "14px 0", borderBottom: "1px solid var(--paper-dim)", display: "flex", gap: 10 }}>
            <div style={{ flex: 1 }}>
              <p className="mono" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--sindoor)" }}>
                {r.vowTitle ? `${r.vowTitle} · ` : ""}{formatDate(r.created_at)}
              </p>
              <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", marginTop: 4 }}>“{r.note}”</p>
            </div>
            <IconButton label="Delete reflection" onClick={() => remove(r.id)}>
              <Trash2 size={15} />
            </IconButton>
          </div>
        ))
      )}

      {composing && (
        <Composer
          userId={userId}
          household={household}
          onClose={() => setComposing(false)}
          onSaved={() => { setComposing(false); load(); }}
          onToast={onToast}
        />
      )}
    </div>
  );
}

function Composer({ userId, household, onClose, onSaved, onToast }) {
  const [note, setNote] = useState("");
  const [vowId, setVowId] = useState("");
  const [vows, setVows] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getAllVows(userId, household?.id)
      .then((all) => setVows(all.filter((v) => v.status === "ACTIVE")))
      .catch(() => {});
  }, [userId, household?.id]);

  async function save() {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await addReflection(userId, note, vowId || null);
      onSaved?.();
    } catch (e) {
      onToast?.({ message: e.message || String(e), tone: "danger" });
      setBusy(false);
    }
  }

  return (
    <Modal title="Write a reflection" onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {vows.length > 0 && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>About a vow <span style={{ textTransform: "none", letterSpacing: 0 }}>(optional)</span></p>
            <select className="input" value={vowId} onChange={(e) => setVowId(e.target.value)}>
              <option value="">General</option>
              {vows.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
            </select>
          </div>
        )}
        <textarea
          className="input"
          rows={5}
          value={note}
          maxLength={2000}
          autoFocus
          onChange={(e) => setNote(e.target.value)}
          placeholder="How's it going?"
        />
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={onClose}>Cancel</button>
          <button className="btn-primary" style={{ flex: 1, background: "var(--sindoor)", borderColor: "var(--sindoor)" }} disabled={busy || !note.trim()} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
