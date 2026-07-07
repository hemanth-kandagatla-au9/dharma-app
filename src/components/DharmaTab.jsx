import React, { useEffect, useState } from "react";
import { Plus, Settings } from "lucide-react";
import { getPersonalDharmas, getSharedDharmas, addPersonalDharma, proposeSharedDharma } from "../lib/api";
import { EmptyState } from "./Shared.jsx";
import DharmaCard from "./DharmaCard.jsx";
import AddDharmaModal from "./AddDharmaModal.jsx";
import TagManager from "./TagManager.jsx";

export default function DharmaTab({ userId, household }) {
  const [scope, setScope] = useState("mine"); // mine | ours
  const [personal, setPersonal] = useState([]);
  const [shared, setShared] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const tasks = [getPersonalDharmas(userId)];
    if (household) tasks.push(getSharedDharmas(household.id));
    const [p, s] = await Promise.all(tasks);
    setPersonal(p);
    setShared((s || []).filter((d) => d.status === "active"));
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [userId, household?.id]);

  async function handleAdd({ title, description, tagIds }) {
    if (scope === "mine") {
      await addPersonalDharma(userId, { title, description, tagIds });
    } else {
      await proposeSharedDharma(userId, household.id, { title, description, tagIds });
    }
    setShowAdd(false);
    load();
  }

  if (loading) return null;

  const list = scope === "mine" ? personal : shared;
  // a dharma can carry multiple tags, so it may appear in more than one group
  const tagGroups = {};
  for (const d of list) {
    if (d.tags.length === 0) continue;
    for (const t of d.tags) {
      if (!tagGroups[t.id]) tagGroups[t.id] = { name: t.name, items: [] };
      tagGroups[t.id].items.push(d);
    }
  }
  const untagged = list.filter((d) => d.tags.length === 0);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
        <div>
          <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Dharma</h2>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "4px 0 0" }}>
            Written once. Held always.
          </p>
        </div>
        <button onClick={() => setShowManage(true)} style={{ background: "none", border: "none", color: "var(--ink-soft)" }}>
          <Settings size={18} />
        </button>
      </div>

      {household && (
        <div className="segmented" style={{ marginBottom: 20 }}>
          <button className={scope === "mine" ? "segmented-active" : ""} onClick={() => setScope("mine")}>Mine</button>
          <button className={scope === "ours" ? "segmented-active" : ""} onClick={() => setScope("ours")}>Ours</button>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState title="Nothing inscribed yet" body={scope === "mine" ? "Write the first standard you hold yourself to." : "Propose the first shared vow for your household."} />
      ) : (
        <>
          {Object.entries(tagGroups).map(([tagId, group]) => (
            <div key={tagId} style={{ marginBottom: 22 }}>
              <p className="mono" style={{ fontSize: 10, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--ink-soft)", borderBottom: "1px solid var(--line)", paddingBottom: 8, marginBottom: 12 }}>
                {group.name}
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {group.items.map((d) => <DharmaCard key={d.id} dharma={d} className="reveal" />)}
              </div>
            </div>
          ))}
          {untagged.length > 0 && (
            <div style={{ marginBottom: 22 }}>
              {Object.keys(tagGroups).length > 0 && (
                <p className="mono" style={{ fontSize: 10, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--ink-soft)", borderBottom: "1px solid var(--line)", paddingBottom: 8, marginBottom: 12 }}>
                  Untagged
                </p>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {untagged.map((d) => <DharmaCard key={d.id} dharma={d} className="reveal" />)}
              </div>
            </div>
          )}
        </>
      )}

      {(scope === "mine" || household) && (
        <button className="btn-outline" style={{ width: "100%", marginTop: 8, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderColor: "var(--sindoor)", color: "var(--sindoor)" }} onClick={() => setShowAdd(true)}>
          <Plus size={15} /> {scope === "mine" ? "Inscribe a new Dharma" : "Propose to household"}
        </button>
      )}

      {showAdd && (
        <AddDharmaModal
          space={scope === "mine" ? "personal" : "shared"}
          scopeId={scope === "mine" ? userId : household.id}
          onClose={() => setShowAdd(false)}
          onSave={handleAdd}
        />
      )}
      {showManage && (
        <TagManager space={scope === "mine" ? "personal" : "shared"} scopeId={scope === "mine" ? userId : household.id} onClose={() => setShowManage(false)} onChanged={load} />
      )}
    </div>
  );
}
