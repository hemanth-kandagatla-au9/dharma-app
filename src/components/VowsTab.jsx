import React, { useEffect, useState } from "react";
import { Plus, Check } from "lucide-react";
import { getPersonalVows, getSharedVows, getDoneToday } from "../lib/api";
import { todayStr } from "./Shared.jsx";
import { maybeRemind } from "../lib/reminders";
import { EmptyState, SectionLabel, SkeletonCard, Alert } from "./ui.jsx";
import { getDailyQuote } from "../lib/quotes.js";
import quotes from "../data/quotes.json";
import VowCard from "./VowCard.jsx";
import VowForm from "./VowForm.jsx";
import VowDetail from "./VowDetail.jsx";

const quote = getDailyQuote(quotes);

export default function VowsTab({ userId, household, onToast, onUnkeptChange }) {
  const [scope, setScope] = useState("mine"); // mine | household
  const [personal, setPersonal] = useState(null);
  const [shared, setShared] = useState([]);
  const [doneToday, setDoneToday] = useState(new Set());
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [showArchived, setShowArchived] = useState(false);

  async function load() {
    try {
      const tasks = [getPersonalVows(userId), getDoneToday(userId, todayStr())];
      if (household) tasks.push(getSharedVows(household.id));
      const [p, done, s] = await Promise.all(tasks);
      setPersonal(p);
      setDoneToday(done);
      setShared(s || []);

      const activeAll = [...p, ...(s || [])].filter((v) => v.status === "ACTIVE");
      const unkept = activeAll.filter((v) => !done.has(v.id)).length;
      onUnkeptChange?.(unkept);
      maybeRemind(unkept);
    } catch (e) {
      setError(e.message || String(e));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, household?.id]);

  // household members can't create shared vows without a household; keep the
  // scope valid if it somehow points at "household" with none.
  const viewScope = household ? scope : "mine";

  if (error) return <Alert>Couldn't load your vows: {error}</Alert>;
  if (personal === null) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  const source = viewScope === "mine" ? personal : shared;
  const active = source.filter((v) => v.status === "ACTIVE");
  const archived = source.filter((v) => v.status === "ARCHIVED");

  const personalCount = personal.filter((v) => v.status === "ACTIVE").length;
  const sharedCount = shared.filter((v) => v.status === "ACTIVE").length;

  const kept = active.filter((v) => doneToday.has(v.id)).length;

  // group the visible scope's vows by category
  const groups = {};
  for (const v of active) (groups[v.category || ""] ||= []).push(v);
  const keys = Object.keys(groups).sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));

  return (
    <div>
      <p style={{ fontSize: 14, fontStyle: "italic", color: "var(--ink)", textAlign: "center", margin: "0 0 20px", lineHeight: 1.65 }}>
        “{quote.text}”
        <span className="mono" style={{ display: "block", fontSize: 10, fontStyle: "normal", letterSpacing: "0.15em", textTransform: "uppercase", marginTop: 8, color: "var(--ink-soft)" }}>
          {quote.source} {quote.reference}
        </span>
      </p>

      {household && (
        <div className="segmented" style={{ marginBottom: 18 }}>
          <button className={viewScope === "mine" ? "segmented-active" : ""} onClick={() => setScope("mine")}>
            Mine ({personalCount})
          </button>
          <button className={viewScope === "household" ? "segmented-active" : ""} onClick={() => setScope("household")}>
            Household ({sharedCount})
          </button>
        </div>
      )}

      {active.length > 0 && <TodaySummary kept={kept} total={active.length} scope={viewScope} household={household} />}

      <button
        className="btn-primary"
        style={{ width: "100%", marginBottom: 20, background: "var(--sindoor)", borderColor: "var(--sindoor)" }}
        onClick={() => setCreating(true)}
      >
        <Plus size={16} /> New {viewScope === "household" ? "household vow" : "vow"}
      </button>

      {active.length === 0 ? (
        <EmptyState
          title={viewScope === "household" ? "No household vows yet" : "No vows yet"}
          body={
            viewScope === "household"
              ? `Create a vow everyone in ${household?.name || "your household"} keeps together.`
              : "Make your first commitment — something you'll hold yourself to, one day at a time."
          }
        />
      ) : (
        keys.map((key) => (
          <div key={key || "uncat"} style={{ marginBottom: 20 }}>
            {(key || keys.length > 1) && <SectionLabel>{key || "Uncategorized"}</SectionLabel>}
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

      {archived.length > 0 && (
        <div style={{ marginTop: 20 }}>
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
          initialSpace={viewScope === "household" ? "shared" : "personal"}
          onClose={() => setCreating(false)}
          onSaved={() => { setCreating(false); load(); }}
        />
      )}
      {editing && (
        <VowForm userId={userId} household={household} vow={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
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

function TodaySummary({ kept, total, scope, household }) {
  const allDone = kept >= total;
  const remaining = total - kept;
  const label = scope === "household" ? `${household?.name || "Household"} · today` : "Today";
  return (
    <div
      style={{
        display: "flex", alignItems: "center", gap: 12, marginBottom: 18, padding: "12px 14px",
        border: `1px solid ${allDone ? "var(--tulsi)" : "var(--turmeric)"}`,
        background: allDone ? "var(--status-ok-bg)" : "var(--status-warn-bg)",
        borderRadius: "var(--radius-control)",
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: allDone ? "var(--tulsi)" : "var(--turmeric)", color: "white",
        }}
      >
        <Check size={18} />
      </div>
      <div>
        <p style={{ fontSize: 15, margin: 0, fontWeight: 500 }}>
          {allDone ? "All kept today 🙏" : `${remaining} still to keep`}
        </p>
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-soft)", margin: "2px 0 0" }}>
          {label} · {kept} of {total} done
        </p>
      </div>
    </div>
  );
}
