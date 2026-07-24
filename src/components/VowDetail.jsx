import React, { useEffect, useState } from "react";
import { Pencil, Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { getCheckins, archiveVow, unarchiveVow, deleteVow } from "../lib/api";
import { todayStr, formatDate } from "./Shared.jsx";
import { Modal, ConfirmDialog, Skeleton } from "./ui.jsx";

function cadenceLabel(vow) {
  if (vow.cadence?.type === "weekly") return `${vow.cadence.target}× per week`;
  return "Every day";
}

export default function VowDetail({ userId, vow, onClose, onEdit, onChanged, onToast }) {
  const [recent, setRecent] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const canDelete = vow.space === "personal" || vow.created_by === userId;

  useEffect(() => {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    getCheckins(userId, vow.id, since.toISOString().slice(0, 10))
      .then((rows) => setRecent(rows.filter((c) => c.status === "done").reverse()))
      .catch(() => setRecent([]));
  }, [userId, vow.id]);

  async function run(fn, doneMsg) {
    setBusy(true);
    try {
      await fn();
      onToast?.({ message: doneMsg });
      onChanged?.();
    } catch (e) {
      onToast?.({ message: e.message || String(e), tone: "danger" });
      setBusy(false);
    }
  }

  return (
    <Modal title={vow.title} onClose={onClose}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        <Chip>{cadenceLabel(vow)}</Chip>
        {vow.category && <Chip>{vow.category}</Chip>}
        <Chip>{vow.space === "shared" ? "Shared" : "Personal"}</Chip>
        {vow.status === "ARCHIVED" && <Chip>Archived</Chip>}
      </div>

      {vow.description && (
        <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.6, marginBottom: 16 }}>{vow.description}</p>
      )}

      {vow.space === "shared" && vow.creatorName && (
        <p className="mono" style={{ fontSize: 10, color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 16 }}>
          Created by {vow.creatorName} · {formatDate(vow.created_at)}
        </p>
      )}

      <p className="label" style={{ marginBottom: 8 }}>Recently kept</p>
      {recent === null ? (
        <Skeleton height={40} />
      ) : recent.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--ink-soft)", fontStyle: "italic", marginBottom: 16 }}>
          No check-ins in the last 30 days yet.
        </p>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
          {recent.map((c) => (
            <span key={c.date} className="mono" style={{ fontSize: 11, color: "var(--tulsi)", border: "1px solid var(--line)", padding: "3px 8px", borderRadius: "var(--radius-control)" }}>
              {c.date === todayStr() ? "Today" : formatDate(c.date)}
            </span>
          ))}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
        <button className="btn-outline" style={{ justifyContent: "flex-start", gap: 10 }} onClick={onEdit} disabled={busy}>
          <Pencil size={15} /> Edit vow
        </button>
        {vow.status === "ACTIVE" ? (
          <button className="btn-outline" style={{ justifyContent: "flex-start", gap: 10 }} disabled={busy} onClick={() => run(() => archiveVow(vow.id), "Vow archived.")}>
            <Archive size={15} /> Archive (stop tracking)
          </button>
        ) : (
          <button className="btn-outline" style={{ justifyContent: "flex-start", gap: 10 }} disabled={busy} onClick={() => run(() => unarchiveVow(vow.id), "Vow restored.")}>
            <ArchiveRestore size={15} /> Restore
          </button>
        )}
        {canDelete && (
          <button
            className="btn-outline"
            style={{ justifyContent: "flex-start", gap: 10, borderColor: "var(--sindoor)", color: "var(--sindoor)" }}
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={15} /> Delete permanently
          </button>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this vow?"
          body={`"${vow.title}" and all its check-ins will be permanently removed. This can't be undone.`}
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => { setConfirmDelete(false); run(() => deleteVow(vow.id), "Vow deleted."); }}
        />
      )}
    </Modal>
  );
}

function Chip({ children }) {
  return (
    <span className="mono" style={{ fontSize: 10, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-soft)", border: "1px solid var(--line)", padding: "3px 9px", borderRadius: "var(--radius-pill)" }}>
      {children}
    </span>
  );
}
