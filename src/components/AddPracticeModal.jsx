import React, { useState } from "react";
import { X } from "lucide-react";
import TagPicker from "./TagPicker.jsx";
import { TITLE_MAX, DESCRIPTION_MAX } from "./Shared.jsx";

export default function AddPracticeModal({ space, scopeId, onClose, onSave }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [goalType, setGoalType] = useState("daily");
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [malaLength, setMalaLength] = useState(108);
  const [tagIds, setTagIds] = useState(new Set());
  const [busy, setBusy] = useState(false);

  function toggleTag(id, on) {
    setTagIds((prev) => {
      const next = new Set(prev);
      on ? next.add(id) : next.delete(id);
      return next;
    });
  }

  async function save() {
    setBusy(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        goal_type: goalType,
        weekly_target_count: goalType === "weekly_target" ? weeklyTarget : null,
        mala_length: malaLength,
        tagIds: [...tagIds],
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-sheet" style={{ borderTopColor: "var(--turmeric)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <h3 className="display" style={{ fontSize: 20, fontWeight: 500 }}>
            New practice for {space === "personal" ? "yourself" : "the household"}
          </h3>
          <button onClick={onClose} style={{ background: "none", border: "none" }}><X size={20} color="var(--ink-soft)" /></button>
        </div>

        <p className="label" style={{ marginBottom: 8 }}>Title</p>
        <input className="input display" style={{ marginBottom: 16 }} value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Shambhavi Mahamudra" />

        <p className="label" style={{ marginBottom: 8 }}>Description (optional)</p>
        <textarea className="input" rows={3} style={{ marginBottom: 16, fontSize: 14 }} value={description} maxLength={DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} />

        <p className="label" style={{ marginBottom: 8 }}>Goal</p>
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => setGoalType("daily")}
            style={{ flex: 1, padding: "10px 0", fontSize: 13, border: "1px solid var(--turmeric)", background: goalType === "daily" ? "var(--turmeric)" : "white", color: goalType === "daily" ? "white" : "var(--ink)" }}
          >
            Daily
          </button>
          <button
            type="button"
            onClick={() => setGoalType("weekly_target")}
            style={{ flex: 1, padding: "10px 0", fontSize: 13, border: "1px solid var(--turmeric)", background: goalType === "weekly_target" ? "var(--turmeric)" : "white", color: goalType === "weekly_target" ? "white" : "var(--ink)" }}
          >
            N×/week
          </button>
        </div>

        {goalType === "weekly_target" && (
          <div style={{ marginBottom: 16 }}>
            <p className="label" style={{ marginBottom: 8 }}>Times per week</p>
            <select className="input" value={weeklyTarget} onChange={(e) => setWeeklyTarget(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}×/week</option>)}
            </select>
          </div>
        )}

        <p className="label" style={{ marginBottom: 8 }}>Mala length</p>
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => setMalaLength(21)}
            style={{ flex: 1, padding: "10px 0", fontSize: 13, border: "1px solid var(--line)", background: malaLength === 21 ? "var(--ink)" : "white", color: malaLength === 21 ? "white" : "var(--ink)" }}
          >
            21 <span style={{ fontSize: 10, opacity: 0.8 }}>(habit-forming)</span>
          </button>
          <button
            type="button"
            onClick={() => setMalaLength(108)}
            style={{ flex: 1, padding: "10px 0", fontSize: 13, border: "1px solid var(--line)", background: malaLength === 108 ? "var(--ink)" : "white", color: malaLength === 108 ? "white" : "var(--ink)" }}
          >
            108 <span style={{ fontSize: 10, opacity: 0.8 }}>(traditional)</span>
          </button>
        </div>

        <p className="label" style={{ marginBottom: 8 }}>Tags</p>
        <div style={{ marginBottom: 20 }}>
          <TagPicker space={space} scopeId={scopeId} selected={tagIds} onToggle={toggleTag} />
        </div>

        {space === "shared" && (
          <p style={{ fontSize: 13, color: "var(--ink-soft)", fontStyle: "italic", marginBottom: 16 }}>
            Shared practices need no ratification — they're active immediately.
          </p>
        )}

        <button className="btn-primary" style={{ width: "100%", background: "var(--turmeric)" }} disabled={!title.trim() || busy} onClick={save}>
          Add practice
        </button>
      </div>
    </div>
  );
}
