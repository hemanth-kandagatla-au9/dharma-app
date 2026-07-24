import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { getAllVows } from "../lib/api";
import { EmptyState, SectionLabel, SkeletonCard, Alert } from "./ui.jsx";
import { getDailyQuote } from "../lib/quotes.js";
import quotes from "../data/quotes.json";
import VowCard from "./VowCard.jsx";
import VowForm from "./VowForm.jsx";
import VowDetail from "./VowDetail.jsx";

const quote = getDailyQuote(quotes);

export default function VowsTab({ userId, household, onToast }) {
  const [vows, setVows] = useState(null); // null = loading
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null); // vow being edited
  const [viewing, setViewing] = useState(null); // vow being viewed
  const [showArchived, setShowArchived] = useState(false);

  async function load() {
    try {
      setVows(await getAllVows(userId, household?.id));
    } catch (e) {
      setError(e.message || String(e));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, household?.id]);

  if (error) return <Alert>Couldn't load your vows: {error}</Alert>;
  if (vows === null) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  const active = vows.filter((v) => v.status === "ACTIVE");
  const archived = vows.filter((v) => v.status === "ARCHIVED");

  // group active vows by category (a plain string); "" collects the rest.
  const groups = {};
  for (const v of active) {
    const key = v.category || "";
    (groups[key] ||= []).push(v);
  }
  const groupKeys = Object.keys(groups).sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));

  return (
    <div>
      <p style={{ fontSize: 14, fontStyle: "italic", color: "var(--ink)", textAlign: "center", margin: "0 0 20px", lineHeight: 1.65 }}>
        “{quote.text}”
        <span className="mono" style={{ display: "block", fontSize: 10, fontStyle: "normal", letterSpacing: "0.15em", textTransform: "uppercase", marginTop: 8, color: "var(--ink-soft)" }}>
          {quote.source} {quote.reference}
        </span>
      </p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
        <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Your vows</h2>
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>
          {active.length} active
        </span>
      </div>

      {active.length === 0 ? (
        <EmptyState title="No vows yet" body="Make your first commitment — something you'll hold yourself to, one day at a time." />
      ) : (
        groupKeys.map((key) => (
          <div key={key || "uncategorized"} style={{ marginBottom: 22 }}>
            {groupKeys.length > 1 || key ? <SectionLabel>{key || "Uncategorized"}</SectionLabel> : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {groups[key].map((v) => (
                <VowCard
                  key={v.id}
                  vow={v}
                  userId={userId}
                  className="reveal"
                  onOpen={() => setViewing(v)}
                  onChanged={load}
                  onToast={onToast}
                />
              ))}
            </div>
          </div>
        ))
      )}

      <button
        className="btn-primary"
        style={{ width: "100%", marginTop: 8, background: "var(--sindoor)", borderColor: "var(--sindoor)" }}
        onClick={() => setCreating(true)}
      >
        <Plus size={16} /> New vow
      </button>

      {archived.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <button
            onClick={() => setShowArchived((v) => !v)}
            className="mono"
            style={{ background: "none", border: "none", color: "var(--ink-soft)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.1em", padding: 0, marginBottom: 12 }}
          >
            {showArchived ? "Hide" : "Show"} archived ({archived.length})
          </button>
          {showArchived && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {archived.map((v) => (
                <VowCard key={v.id} vow={v} userId={userId} onOpen={() => setViewing(v)} onChanged={load} onToast={onToast} />
              ))}
            </div>
          )}
        </div>
      )}

      {creating && (
        <VowForm
          userId={userId}
          household={household}
          onClose={() => setCreating(false)}
          onSaved={() => { setCreating(false); load(); }}
        />
      )}
      {editing && (
        <VowForm
          userId={userId}
          household={household}
          vow={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      {viewing && (
        <VowDetail
          userId={userId}
          vow={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => { const v = viewing; setViewing(null); setEditing(v); }}
          onChanged={() => { setViewing(null); load(); }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
