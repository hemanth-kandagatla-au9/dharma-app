import React, { useState } from "react";
import { createVow, updateVow } from "../lib/api";
import { Modal, Alert } from "./ui.jsx";

// One screen. Title, an optional line of context, who it's for, and how
// often. That's the whole thing — no gates, no wizard.
export default function VowForm({ userId, household, vow, initialSpace, onClose, onSaved }) {
  const editing = !!vow;
  const [title, setTitle] = useState(vow?.title || "");
  const [description, setDescription] = useState(vow?.description || "");
  const [category, setCategory] = useState(vow?.category || "");
  const [space, setSpace] = useState(vow?.space || (household && initialSpace === "shared" ? "shared" : "personal"));
  const [cadenceType, setCadenceType] = useState(vow?.cadence?.type || "daily");
  const [weeklyTarget, setWeeklyTarget] = useState(String(vow?.cadence?.target || 3));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!title.trim()) return setError("Give your vow a title.");
    const cadence =
      cadenceType === "weekly"
        ? { type: "weekly", target: Math.max(1, Number(weeklyTarget) || 1) }
        : { type: "daily" };
    setBusy(true);
    setError("");
    try {
      if (editing) {
        await updateVow(vow.id, { title, description, category, cadence });
      } else {
        await createVow(userId, {
          space,
          householdId: space === "shared" ? household.id : undefined,
          title,
          description,
          category,
          cadence,
        });
      }
      onSaved?.();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? "Edit vow" : "New vow"} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <p className="label" style={{ marginBottom: 8 }}>What are you committing to?</p>
          <textarea
            className="input"
            rows={2}
            value={title}
            maxLength={200}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Walk 30 minutes every morning"
          />
        </div>

        <div>
          <p className="label" style={{ marginBottom: 8 }}>Why / notes <span style={{ textTransform: "none", letterSpacing: 0 }}>(optional)</span></p>
          <textarea
            className="input"
            rows={2}
            value={description}
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What this means to you."
          />
        </div>

        <div>
          <p className="label" style={{ marginBottom: 8 }}>Category <span style={{ textTransform: "none", letterSpacing: 0 }}>(optional)</span></p>
          <input
            className="input"
            value={category}
            maxLength={40}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. Health, Finance, Family"
          />
        </div>

        {!editing && household && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>Who is this for?</p>
            <div className="segmented">
              <button className={space === "personal" ? "segmented-active" : ""} onClick={() => setSpace("personal")}>Just me</button>
              <button className={space === "shared" ? "segmented-active" : ""} onClick={() => setSpace("shared")}>Shared</button>
            </div>
            {space === "shared" && (
              <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 6 }}>
                Everyone in {household.name} will see it and keep their own streak.
              </p>
            )}
          </div>
        )}

        <div>
          <p className="label" style={{ marginBottom: 8 }}>How often?</p>
          <div className="segmented">
            <button className={cadenceType === "daily" ? "segmented-active" : ""} onClick={() => setCadenceType("daily")}>Every day</button>
            <button className={cadenceType === "weekly" ? "segmented-active" : ""} onClick={() => setCadenceType("weekly")}>Times per week</button>
          </div>
          {cadenceType === "weekly" && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
              <input
                className="input"
                type="number"
                min={1}
                max={7}
                style={{ width: 90 }}
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(e.target.value)}
              />
              <span style={{ fontSize: 14, color: "var(--ink-soft)" }}>times per week</span>
            </div>
          )}
        </div>

        {error && <Alert>{error}</Alert>}

        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            style={{ flex: 1, background: "var(--sindoor)", borderColor: "var(--sindoor)" }}
            disabled={busy}
            onClick={save}
          >
            {busy ? "Saving…" : editing ? "Save changes" : "Create vow"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
