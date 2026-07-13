import React, { useEffect, useState } from "react";
import { Plus, Settings } from "lucide-react";
import { getPersonalDharmas, getSharedDharmas, getGraceStatus, deleteDharmaDraft } from "../lib/api";
import { EmptyState, SectionLabel, SkeletonCard, Alert, IconButton, ConfirmDialog } from "./ui.jsx";
import { getDailyQuote } from "../lib/quotes.js";
import quotes from "../data/quotes.json";
import DharmaCard from "./DharmaCard.jsx";
import DharmaWizard from "./DharmaWizard/DharmaWizard.jsx";
import TagManager from "./TagManager.jsx";
import DharmaHistory from "../pages/DharmaHistory.jsx";

const quote = getDailyQuote(quotes);

const VISIBLE_STATUSES = ["ACTIVE", "PROPOSED", "UNDER_REVIEW", "APPROVED_PENDING", "SUSPENDED"];
const ARCHIVED_STATUSES = ["RETIRED", "ARCHIVED"];

export default function DharmaTab({ userId, household, onOpenManual }) {
  const [scope, setScope] = useState("mine"); // mine | ours
  const [personal, setPersonal] = useState([]);
  const [shared, setShared] = useState([]);
  const [graceInfo, setGraceInfo] = useState({});
  const [showAdd, setShowAdd] = useState(false);
  const [resuming, setResuming] = useState(null); // { id, space } | null
  const [showManage, setShowManage] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(null); // draft row | null
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function load() {
    try {
      const tasks = [getPersonalDharmas(userId), getGraceStatus(userId)];
      if (household) tasks.push(getSharedDharmas(household.id));
      const [p, grace, s] = await Promise.all(tasks);
      setPersonal(p);
      setGraceInfo(grace);
      setShared(s || []);
    } catch (e) {
      setLoadError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [userId, household?.id]);

  function handleAdd() {
    setShowAdd(false);
    setResuming(null);
    load();
  }

  async function handleDiscard(draftId) {
    await deleteDharmaDraft(draftId);
    setConfirmDiscard(null);
    load();
  }

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={2} />
      </div>
    );
  }
  if (loadError) {
    return <Alert>Couldn't load dharmas: {loadError}</Alert>;
  }

  const all = scope === "mine" ? personal : shared;
  const list = all.filter((d) => VISIBLE_STATUSES.includes(d.status));
  const archived = all.filter((d) => ARCHIVED_STATUSES.includes(d.status));
  // only your own drafts are shown — a partner's unfinished draft is theirs
  // to finish or discard, not yet household business
  const drafts = all.filter((d) => d.status === "DRAFT" && (d.created_by === userId || (scope === "mine" && d.owner_id === userId)));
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
      <p style={{ fontSize: 14, fontStyle: "italic", color: "var(--ink)", textAlign: "center", margin: "0 0 18px", lineHeight: 1.65 }}>
        “{quote.text}”
        <span className="mono" style={{ display: "block", fontSize: 10, fontStyle: "normal", letterSpacing: "0.15em", textTransform: "uppercase", marginTop: 8, color: "var(--ink-soft)" }}>
          {quote.source} {quote.reference}
        </span>
      </p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
        <div>
          <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Dharma</h2>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "4px 0 0" }}>
            Written once. Held always.
          </p>
        </div>
        <IconButton label="Manage tags" onClick={() => setShowManage(true)}>
          <Settings size={18} />
        </IconButton>
      </div>

      {household && (
        <div className="segmented" style={{ marginBottom: 20 }}>
          <button className={scope === "mine" ? "segmented-active" : ""} onClick={() => setScope("mine")}>Mine</button>
          <button className={scope === "ours" ? "segmented-active" : ""} onClick={() => setScope("ours")}>Ours</button>
        </div>
      )}

      {drafts.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <SectionLabel accent>Unfinished drafts</SectionLabel>
          {drafts.map((d) => (
            <div key={d.id} className="list-row">
              <span style={{ flex: 1, fontStyle: "italic", color: "var(--ink-soft)" }}>{d.title}</span>
              <button className="btn-primary btn-sm" style={{ background: "var(--sindoor)", borderColor: "var(--sindoor)" }} onClick={() => setResuming({ id: d.id, space: d.space })}>
                Resume
              </button>
              <button className="btn-outline btn-sm" onClick={() => setConfirmDiscard(d)}>
                Discard
              </button>
            </div>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <>
          <EmptyState title="Nothing inscribed yet" body={scope === "mine" ? "Write the first standard you hold yourself to." : "Propose the first shared vow for your household."} />
          {onOpenManual && (
            <p style={{ textAlign: "center", marginBottom: 16, fontSize: 14 }}>
              New here?{" "}
              <button className="btn-link" onClick={onOpenManual}>Read the 3-minute guide first</button>
            </p>
          )}
        </>
      ) : (
        <>
          {Object.entries(tagGroups).map(([tagId, group]) => (
            <div key={tagId} style={{ marginBottom: 22 }}>
              <SectionLabel>{group.name}</SectionLabel>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {group.items.map((d) => <DharmaCard key={d.id} dharma={d} userId={userId} graceInfo={graceInfo[d.id]} className="reveal" onOpen={() => setViewing(d.id)} onChanged={load} />)}
              </div>
            </div>
          ))}
          {untagged.length > 0 && (
            <div style={{ marginBottom: 22 }}>
              {Object.keys(tagGroups).length > 0 && <SectionLabel>Untagged</SectionLabel>}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {untagged.map((d) => <DharmaCard key={d.id} dharma={d} userId={userId} graceInfo={graceInfo[d.id]} className="reveal" onOpen={() => setViewing(d.id)} onChanged={load} />)}
              </div>
            </div>
          )}
        </>
      )}

      {archived.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <button onClick={() => setShowArchived((v) => !v)} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: "var(--ink-soft)", fontSize: 12, fontFamily: "'Space Mono', monospace", textTransform: "uppercase", letterSpacing: "0.1em", padding: 0, marginBottom: 10 }}>
            {showArchived ? "Hide" : "Show"} retired & archived ({archived.length})
          </button>
          {showArchived && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 16 }}>
              {archived.map((d) => <DharmaCard key={d.id} dharma={d} onOpen={() => setViewing(d.id)} />)}
            </div>
          )}
        </div>
      )}

      {(scope === "mine" || household) && (
        <button className="btn-outline" style={{ width: "100%", marginTop: 8, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, borderColor: "var(--sindoor)", color: "var(--sindoor)" }} onClick={() => setShowAdd(true)}>
          <Plus size={15} /> {scope === "mine" ? "Inscribe a new Dharma" : "Propose to household"}
        </button>
      )}

      {showAdd && (
        <DharmaWizard
          userId={userId}
          household={household}
          space={scope === "mine" ? "personal" : "shared"}
          onClose={() => setShowAdd(false)}
          onDone={handleAdd}
        />
      )}
      {resuming && (
        <DharmaWizard
          userId={userId}
          household={household}
          space={resuming.space}
          resumeDraftId={resuming.id}
          onClose={() => {
            setResuming(null);
            load();
          }}
          onDone={handleAdd}
        />
      )}
      {showManage && (
        <TagManager space={scope === "mine" ? "personal" : "shared"} scopeId={scope === "mine" ? userId : household.id} onClose={() => setShowManage(false)} onChanged={load} />
      )}
      {confirmDiscard && (
        <ConfirmDialog
          title="Discard this draft?"
          body={`"${confirmDiscard.title}" and its saved answers will be deleted. This can't be undone.`}
          confirmLabel="Discard draft"
          onConfirm={() => handleDiscard(confirmDiscard.id)}
          onCancel={() => setConfirmDiscard(null)}
        />
      )}
      {viewing && (
        <DharmaHistory
          userId={userId}
          dharmaId={viewing}
          onClose={() => setViewing(null)}
          onAmended={(newDraftId, space) => {
            // amendment produced a fresh DRAFT — drop straight into the
            // wizard to finish it rather than leaving it stranded in Drafts
            setViewing(null);
            setResuming({ id: newDraftId, space });
          }}
          onChanged={load}
        />
      )}
    </div>
  );
}
