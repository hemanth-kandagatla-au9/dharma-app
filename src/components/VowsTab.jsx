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

  if (error) return <Alert>Couldn't load your vows: {error}</Alert>;
  if (personal === null) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  const personalActive = personal.filter((v) => v.status === "ACTIVE");
  const sharedActive = shared.filter((v) => v.status === "ACTIVE");
  const archived = [...personal, ...shared].filter((v) => v.status === "ARCHIVED");

  const activeAll = [...personalActive, ...sharedActive];
  const keptCount = activeAll.filter((v) => doneToday.has(v.id)).length;
  const total = activeAll.length;

  return (
    <div>
      <p style={{ fontSize: 14, fontStyle: "italic", color: "var(--ink)", textAlign: "center", margin: "0 0 20px", lineHeight: 1.65 }}>
        “{quote.text}”
        <span className="mono" style={{ display: "block", fontSize: 10, fontStyle: "normal", letterSpacing: "0.15em", textTransform: "uppercase", marginTop: 8, color: "var(--ink-soft)" }}>
          {quote.source} {quote.reference}
        </span>
      </p>

      {total > 0 && <TodaySummary kept={keptCount} total={total} />}

      {total === 0 && archived.length === 0 && (
        <EmptyState title="No vows yet" body="Make your first commitment — something you'll hold yourself to, one day at a time." />
      )}

      <VowSection
        label="My vows"
        count={personalActive.length}
        vows={personalActive}
        userId={userId}
        doneToday={doneToday}
        onView={setViewing}
        onChanged={load}
        onToast={onToast}
        emptyText={household ? "Nothing just for you yet." : null}
      />

      {household && (
        <VowSection
          label="Household vows"
          sublabel={`Shared across ${household.name}`}
          count={sharedActive.length}
          vows={sharedActive}
          userId={userId}
          doneToday={doneToday}
          onView={setViewing}
          onChanged={load}
          onToast={onToast}
          emptyText="No shared vows yet — create one for everyone to keep."
        />
      )}

      <button
        className="btn-primary"
        style={{ width: "100%", marginTop: 4, background: "var(--sindoor)", borderColor: "var(--sindoor)" }}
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
        <VowForm userId={userId} household={household} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); load(); }} />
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

function TodaySummary({ kept, total }) {
  const allDone = kept >= total;
  const remaining = total - kept;
  return (
    <div
      style={{
        display: "flex", alignItems: "center", gap: 12, marginBottom: 22, padding: "12px 14px",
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
          {allDone ? "All kept today 🙏" : `${remaining} vow${remaining === 1 ? "" : "s"} still to keep today`}
        </p>
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-soft)", margin: "2px 0 0" }}>
          {kept} of {total} done
        </p>
      </div>
    </div>
  );
}

function VowSection({ label, sublabel, count, vows, userId, doneToday, onView, onChanged, onToast, emptyText }) {
  if (count === 0 && !emptyText) return null;

  // group this section's vows by category (a plain string); "" collects the rest.
  const groups = {};
  for (const v of vows) (groups[v.category || ""] ||= []).push(v);
  const keys = Object.keys(groups).sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));

  return (
    <div style={{ marginBottom: 26 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "1px solid var(--line)", paddingBottom: 6, marginBottom: 14 }}>
        <div>
          <span className="display" style={{ fontSize: 18, fontWeight: 500 }}>{label}</span>
          {sublabel && <span className="mono" style={{ display: "block", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--ink-soft)", marginTop: 2 }}>{sublabel}</span>}
        </div>
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>{count}</span>
      </div>

      {count === 0 ? (
        <p style={{ fontSize: 13, color: "var(--ink-soft)", fontStyle: "italic", margin: 0 }}>{emptyText}</p>
      ) : (
        keys.map((key) => (
          <div key={key || "uncat"} style={{ marginBottom: key || keys.length > 1 ? 16 : 0 }}>
            {(key || keys.length > 1) && <SectionLabel>{key || "Uncategorized"}</SectionLabel>}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {groups[key].map((v) => (
                <VowCard
                  key={v.id}
                  vow={v}
                  userId={userId}
                  keptToday={doneToday.has(v.id)}
                  className="reveal"
                  onOpen={() => onView(v)}
                  onChanged={onChanged}
                  onToast={onToast}
                />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
