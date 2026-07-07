import React, { useEffect, useState } from "react";
import { X, Pencil, Trash2, Check } from "lucide-react";
import { getTags, addTag, renameTag, deleteTag } from "../lib/api";
import { TAG_NAME_MAX } from "./Shared.jsx";

export default function TagManager({ space, scopeId, onClose, onChanged }) {
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [newName, setNewName] = useState("");

  async function load() {
    const t = await getTags(space, scopeId);
    setTags(t);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [space, scopeId]);

  async function handleAdd(name) {
    if (!name.trim()) return;
    await addTag(space, scopeId, name.trim());
    setNewName("");
    await load();
    onChanged?.();
  }

  async function handleRename(id) {
    if (!editingName.trim()) return;
    await renameTag(id, editingName.trim());
    setEditingId(null);
    await load();
    onChanged?.();
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this tag? It's removed from anything tagged with it.")) return;
    await deleteTag(id);
    await load();
    onChanged?.();
  }

  return (
    <div className="modal-overlay">
      <div className="modal-sheet">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <h3 className="display" style={{ fontSize: 20, fontWeight: 500 }}>Tags</h3>
          <button onClick={onClose} style={{ background: "none", border: "none" }}><X size={20} color="var(--ink-soft)" /></button>
        </div>

        {loading ? null : (
          <>
            {tags.length === 0 && (
              <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>No tags yet.</p>
            )}
            {tags.map((t) => (
              <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: "1px solid var(--paper-dim)" }}>
                {editingId === t.id ? (
                  <>
                    <input className="input" style={{ flex: 1 }} value={editingName} maxLength={TAG_NAME_MAX} onChange={(e) => setEditingName(e.target.value)} autoFocus />
                    <button onClick={() => handleRename(t.id)} style={{ background: "none", border: "none" }}><Check size={16} color="var(--tulsi)" /></button>
                  </>
                ) : (
                  <>
                    <span className="display" style={{ flex: 1 }}>{t.name}</span>
                    <button onClick={() => { setEditingId(t.id); setEditingName(t.name); }} style={{ background: "none", border: "none" }}><Pencil size={14} color="var(--ink-soft)" /></button>
                    <button onClick={() => handleDelete(t.id)} style={{ background: "none", border: "none" }}><Trash2 size={14} color="var(--sindoor)" /></button>
                  </>
                )}
              </div>
            ))}

            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <input className="input" placeholder="New tag" value={newName} maxLength={TAG_NAME_MAX} onChange={(e) => setNewName(e.target.value)} />
              <button className="btn-primary" disabled={!newName.trim()} onClick={() => handleAdd(newName)}>Add</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
