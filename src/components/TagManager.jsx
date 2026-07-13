import React, { useEffect, useState } from "react";
import { Pencil, Trash2, Check } from "lucide-react";
import { getTags, addTag, renameTag, deleteTag } from "../lib/api";
import { TAG_NAME_MAX } from "./Shared.jsx";
import { Modal, IconButton, Skeleton, ConfirmDialog } from "./ui.jsx";

export default function TagManager({ space, scopeId, onClose, onChanged }) {
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [newName, setNewName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null); // tag | null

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
    await deleteTag(id);
    setConfirmDelete(null);
    await load();
    onChanged?.();
  }

  return (
    <Modal title="Tags" onClose={onClose}>
      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Skeleton height={20} />
          <Skeleton height={20} width="70%" />
        </div>
      ) : (
        <>
          {tags.length === 0 && (
            <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>No tags yet — add one below to start grouping your vows.</p>
          )}
          {tags.map((t) => (
            <div key={t.id} className="list-row">
              {editingId === t.id ? (
                <>
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    value={editingName}
                    maxLength={TAG_NAME_MAX}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleRename(t.id)}
                    autoFocus
                  />
                  <IconButton label="Save name" onClick={() => handleRename(t.id)}>
                    <Check size={16} color="var(--tulsi)" />
                  </IconButton>
                </>
              ) : (
                <>
                  <span className="display" style={{ flex: 1 }}>{t.name}</span>
                  <IconButton label={`Rename ${t.name}`} onClick={() => { setEditingId(t.id); setEditingName(t.name); }}>
                    <Pencil size={14} />
                  </IconButton>
                  <IconButton label={`Delete ${t.name}`} onClick={() => setConfirmDelete(t)}>
                    <Trash2 size={14} color="var(--sindoor)" />
                  </IconButton>
                </>
              )}
            </div>
          ))}

          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <input
              className="input"
              placeholder="New tag"
              value={newName}
              maxLength={TAG_NAME_MAX}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd(newName)}
            />
            <button className="btn-primary" disabled={!newName.trim()} onClick={() => handleAdd(newName)}>Add</button>
          </div>
        </>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title={`Delete "${confirmDelete.name}"?`}
          body="The tag is removed from every vow that carries it. The vows themselves are untouched."
          confirmLabel="Delete tag"
          onConfirm={() => handleDelete(confirmDelete.id)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </Modal>
  );
}
