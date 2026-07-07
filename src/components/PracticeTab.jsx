import React, { useEffect, useState } from "react";
import { Plus, Settings, ChevronDown, ChevronRight } from "lucide-react";
import { getPersonalPractices, getSharedPractices, addPersonalPractice, addSharedPractice, getGraceStatus } from "../lib/api";
import { EmptyState } from "./Shared.jsx";
import { getDailyQuote } from "../lib/quotes.js";
import quotes from "../data/quotes.json";
import PracticeCard from "./PracticeCard.jsx";
import AddPracticeModal from "./AddPracticeModal.jsx";
import TagManager from "./TagManager.jsx";

const quote = getDailyQuote(quotes);

export default function PracticeTab({ userId, household, debugList, debugQuote }) {
  const [scope, setScope] = useState("mine"); // mine | ours
  const [personal, setPersonal] = useState(debugList?.personal ?? []);
  const [shared, setShared] = useState(debugList?.shared ?? []);
  const [graceInfo, setGraceInfo] = useState({});
  const [showAdd, setShowAdd] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [showPaused, setShowPaused] = useState(false);
  const [showRetired, setShowRetired] = useState(false);
  const [autoOpened, setAutoOpened] = useState(false);
  const [loading, setLoading] = useState(!debugList);

  async function load() {
    if (debugList) return;
    const [p, s, grace] = await Promise.all([
      getPersonalPractices(userId),
      household ? getSharedPractices(household.id) : Promise.resolve([]),
      getGraceStatus(userId),
    ]);
    setPersonal(p);
    setShared(s);
    setGraceInfo(grace);
    setLoading(false);
  }

  useEffect(() => {
    if (debugList) {
      setLoading(false);
      return;
    }
    load();
  }, [userId, household?.id, debugList]);

  async function handleAdd(payload) {
    if (scope === "mine") await addPersonalPractice(userId, payload);
    else await addSharedPractice(userId, household.id, payload);
    setShowAdd(false);
    load();
  }

  const list = scope === "mine" ? personal : shared;
  const active = list.filter((p) => p.status === "active");
  const paused = list.filter((p) => p.status === "paused");
  const retired = list.filter((p) => p.status === "retired");
  const hasAnyPractice = list.length > 0;
  const noActive = active.length === 0 && hasAnyPractice;
  const currentQuote = debugQuote || quote;

  useEffect(() => {
    if (!autoOpened && noActive) {
      if (paused.length > 0) setShowPaused(true);
      if (retired.length > 0) setShowRetired(true);
      setAutoOpened(true);
    }
  }, [autoOpened, noActive, paused.length, retired.length]);

  const showPausedOpen = showPaused;
  const showRetiredOpen = showRetired;

  if (loading) {
    return (
      <div style={{ minHeight: 120, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-soft)" }}>
        Loading practices…
      </div>
    );
  }

  return (
    <div>
      <p style={{ fontSize: 14, fontStyle: "italic", color: "var(--ink)", textAlign: "center", margin: "0 0 18px", lineHeight: 1.65 }}>
        “{currentQuote.text}”
        <span className="mono" style={{ display: "block", fontSize: 10, fontStyle: "normal", letterSpacing: "0.15em", textTransform: "uppercase", marginTop: 8, color: "var(--ink-soft)" }}>
          {currentQuote.source} {currentQuote.reference}
        </span>
      </p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
        <h2 className="display" style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>Practice</h2>
        <button onClick={() => setShowManage(true)} style={{ background: "none", border: "none", color: "var(--ink)" }}>
          <Settings size={18} />
        </button>
      </div>

      {household && (
        <div className="segmented" style={{ marginBottom: 16 }}>
          <button className={scope === "mine" ? "segmented-active" : ""} onClick={() => setScope("mine")}>Mine</button>
          <button className={scope === "ours" ? "segmented-active" : ""} onClick={() => setScope("ours")}>Ours</button>
        </div>
      )}

      {active.length === 0 ? (
        <EmptyState
          title={hasAnyPractice ? "No active practices right now" : "Nothing to practice yet"}
          body={hasAnyPractice
            ? "Your paused and retired practices are available below."
            : scope === "mine"
              ? "Add your first daily discipline."
              : "Add a shared practice for your household."
          }
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {active.map((p) => (
            <PracticeCard key={p.id} practice={p} userId={userId} graceInfo={graceInfo[p.id]} onChanged={load} />
          ))}
        </div>
      )}

      {paused.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <button onClick={() => setShowPaused((v) => !v)} style={sectionToggle}>
            {showPausedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Paused ({paused.length})
          </button>
          {showPausedOpen && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {paused.map((p) => (
                <PracticeCard key={p.id} practice={p} userId={userId} graceInfo={graceInfo[p.id]} onChanged={load} />
              ))}
            </div>
          )}
        </div>
      )}

      {retired.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <button onClick={() => setShowRetired((v) => !v)} style={sectionToggle}>
            {showRetiredOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Retired ({retired.length})
          </button>
          {showRetiredOpen && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
              {retired.map((p) => (
                <PracticeCard key={p.id} practice={p} userId={userId} graceInfo={graceInfo[p.id]} onChanged={load} />
              ))}
            </div>
          )}
        </div>
      )}

      <button className="btn-primary" style={{ width: "100%", marginTop: 20, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: "var(--ink)", color: "var(--paper)" }} onClick={() => setShowAdd(true)}>
        <Plus size={15} /> Add a practice
      </button>

      {showAdd && (
        <AddPracticeModal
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

const sectionToggle = {
  display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
  color: "var(--ink-soft)", fontSize: 12, fontFamily: "'Space Mono', monospace",
  textTransform: "uppercase", letterSpacing: "0.1em", padding: 0,
};
