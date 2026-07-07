import React, { useState } from "react";
import { X } from "lucide-react";
import TagPicker from "./TagPicker.jsx";
import { TITLE_MAX, DESCRIPTION_MAX } from "./Shared.jsx";

export default function AddDharmaModal({ space, scopeId, onClose, onSave }) {
  const [step, setStep] = useState("form"); // form | confirm
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagIds, setTagIds] = useState(new Set());
  const [busy, setBusy] = useState(false);

  function toggleTag(id, on) {
    setTagIds((prev) => {
      const next = new Set(prev);
      on ? next.add(id) : next.delete(id);
      return next;
    });
  }

  async function inscribe() {
    setBusy(true);
    try {
      await onSave({ title: title.trim(), description: description.trim(), tagIds: [...tagIds] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-sheet" style={{ borderTopColor: "var(--sindoor)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <h3 className="display" style={{ fontSize: 20, fontWeight: 500 }}>
            {space === "personal" ? "Inscribe a new Dharma" : "Propose a Dharma"}
          </h3>
          <button onClick={onClose} style={{ background: "none", border: "none" }}><X size={20} color="var(--ink-soft)" /></button>
        </div>

        {step === "form" ? (
          <>
            <p className="label" style={{ marginBottom: 8 }}>Title</p>
            <input className="input display" style={{ marginBottom: 16 }} value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. I do not lie, even to spare feelings" />

            <p className="label" style={{ marginBottom: 8 }}>Description</p>
            <textarea className="input" rows={4} style={{ marginBottom: 16, fontSize: 14 }} value={description} maxLength={DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} placeholder="What this vow means, and why you hold it." />

            <p className="label" style={{ marginBottom: 8 }}>Tags</p>
            <div style={{ marginBottom: 20 }}>
              <TagPicker space={space} scopeId={scopeId} selected={tagIds} onToggle={toggleTag} />
            </div>

            {space === "shared" && (
              <p style={{ fontSize: 13, color: "var(--ink-soft)", fontStyle: "italic", marginBottom: 16 }}>
                This activates only once every household member has ratified it.
              </p>
            )}

            <button className="btn-primary" style={{ width: "100%", background: "var(--sindoor)" }} disabled={!title.trim()} onClick={() => setStep("confirm")}>
              Continue
            </button>
          </>
        ) : (
          <>
            <div className="inscription" style={{ marginBottom: 20 }}>
              <h3 className="display inscription-title">{title}</h3>
              <div className="inscription-rule" />
              {description && <p className="inscription-desc">{description}</p>}
            </div>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>
              This cannot be edited or removed once inscribed. Continue?
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn-outline" style={{ flex: 1 }} onClick={() => setStep("form")}>Back</button>
              <button className="btn-primary" style={{ flex: 1, background: "var(--sindoor)" }} disabled={busy} onClick={inscribe}>
                {space === "personal" ? "Inscribe" : "Propose to household"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
