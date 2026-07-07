import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getTags, addTag, deleteTag } from "../lib/api";
import { TAG_NAME_MAX } from "./Shared.jsx";

export default function TagPicker({ space, scopeId, selected, onToggle }) {
  const [tags, setTags] = useState([]);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setTags(await getTags(space, scopeId));
  }

  useEffect(() => {
    load();
  }, [space, scopeId]);

  async function createTag() {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const t = await addTag(space, scopeId, newName.trim());
      setTags((prev) => [...prev, t].sort((a, b) => a.name.localeCompare(b.name)));
      onToggle(t.id, true);
      setNewName("");
      setAdding(false);
    } finally {
      setBusy(false);
    }
  }

  async function removeTag(id) {
    if (!window.confirm("Delete this tag? It's removed from anything tagged with it.")) return;
    await deleteTag(id);
    setTags((prev) => prev.filter((t) => t.id !== id));
    onToggle(id, false);
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {tags.map((t) => (
        <Chip key={t.id} label={t.name} active={selected.has(t.id)} onClick={() => onToggle(t.id, !selected.has(t.id))} onDelete={() => removeTag(t.id)} />
      ))}
      {!adding ? (
        <Chip label="+ New" dashed onClick={() => setAdding(true)} />
      ) : (
        <span style={{ display: "flex", gap: 6 }}>
          <input className="input" style={{ width: 130, padding: "6px 8px" }} value={newName} maxLength={TAG_NAME_MAX} onChange={(e) => setNewName(e.target.value)} autoFocus placeholder="Tag name" />
          <button className="btn-primary" style={{ padding: "6px 10px" }} disabled={busy || !newName.trim()} onClick={createTag}>Add</button>
          <button className="btn-outline" style={{ padding: "6px 10px" }} onClick={() => setAdding(false)}>Cancel</button>
        </span>
      )}
    </div>
  );
}

function Chip({ label, active, dashed, onClick, onDelete }) {
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => e.key === "Enter" && onClick()}
      style={{
        display: "inline-flex",
        alignItems: "center",
        fontSize: 12,
        padding: "6px 10px",
        border: dashed ? "1px dashed var(--line)" : `1px solid ${active ? "var(--sindoor)" : "var(--line)"}`,
        background: active ? "var(--sindoor)" : "white",
        color: active ? "white" : "var(--ink-soft)",
        transition: "background-color .15s ease, color .15s ease, border-color .15s ease",
        cursor: "pointer",
      }}
    >
      {label}
      {onDelete && (
        <X
          size={12}
          className="chip-x"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        />
      )}
    </span>
  );
}
