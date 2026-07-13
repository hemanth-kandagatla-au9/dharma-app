import React, { useEffect, useState } from "react";
import {
  getRatificationState,
  getRatificationLog,
  getHouseholdMembers,
  submitScenarioChallenge,
  respondToScenarioChallenge,
  advanceToObjectionWindow,
  raiseObjection,
  advanceToVoting,
  castVote,
  finalizeRatification,
} from "../lib/api";
import { formatDate } from "./Shared.jsx";
import { Modal, Alert } from "./ui.jsx";

const WIZARD_PHASES = ["category", "intent", "measurability", "violation", "scenario", "exceptions", "severity", "cadence", "impact"];

const STAGE_LABELS = {
  scenario_challenge: "Scenario Challenge Round",
  objection_window: "Objection Window",
  voting: "Voting",
  cooling_off: "Cooling-Off Period",
  ratified: "Ratified",
};

const MIN_HOURS = { scenario_challenge: 48, objection_window: 24, cooling_off: 24 };

function hoursSince(iso) {
  return (Date.now() - new Date(iso).getTime()) / 3600000;
}

export default function RatificationPanel({ userId, household, dharma, onClose, onChanged }) {
  const [state, setState] = useState(null);
  const [log, setLog] = useState([]);
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [challengeText, setChallengeText] = useState("");
  const [responses, setResponses] = useState({});
  const [objectionPhase, setObjectionPhase] = useState(WIZARD_PHASES[0]);
  const [objectionText, setObjectionText] = useState("");

  const isProposer = dharma.created_by === userId;

  async function load() {
    const [st, lg, mem] = await Promise.all([
      getRatificationState(dharma.id),
      getRatificationLog(dharma.id),
      getHouseholdMembers(household.id),
    ]);
    setState(st);
    setLog(lg);
    setMembers(mem);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dharma.id]);

  async function run(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      onChanged?.();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!state) return null;

  const challenges = log.filter((r) => r.stage === "scenario_challenge");
  const objections = log.filter((r) => r.stage === "objection");
  const votes = log.filter((r) => r.stage === "voting");
  const approveCount = votes.filter((v) => v.vote === "approve").length;
  const vetoCount = votes.filter((v) => v.vote === "veto").length;
  const myVote = votes.find((v) => v.user_id === userId)?.vote;
  const hoursOpen = hoursSince(state.stage_started_at);
  const minHours = MIN_HOURS[state.stage];
  const windowMet = minHours == null || hoursOpen >= minHours;

  return (
    <Modal
      title={dharma.title}
      onClose={onClose}
      subtitle={
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: "var(--sindoor)", margin: 0 }}>
          {STAGE_LABELS[state.stage]}
          {minHours != null && !windowMet && ` · open ${hoursOpen.toFixed(1)}h of ${minHours}h minimum`}
        </p>
      }
    >

        {state.stage === "scenario_challenge" && (
          <div>
            {challenges.length === 0 && (
              <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>
                {isProposer
                  ? "Waiting on your household: they must pose at least one challenge scenario for you to answer before this can move forward."
                  : "Pose a hard scenario below — the proposer must answer it before this vow can move forward."}
              </p>
            )}
            {challenges.map((c) => (
              <div key={c.id} style={{ marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid var(--paper-dim)" }}>
                <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>{c.profiles?.name || "A member"} · {formatDate(c.created_at)}</p>
                <p style={{ fontSize: 14, marginTop: 4 }}>{c.challenge_scenario_text}</p>
                {c.response_text ? (
                  <p style={{ fontSize: 13, fontStyle: "italic", marginTop: 6, color: "var(--ink)" }}>Response: "{c.response_text}"</p>
                ) : isProposer ? (
                  <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                    <input className="input" placeholder="Your response" value={responses[c.id] || ""} onChange={(e) => setResponses((prev) => ({ ...prev, [c.id]: e.target.value }))} />
                    <button className="btn-primary" style={{ background: "var(--sindoor)" }} disabled={busy || !responses[c.id]?.trim()} onClick={() => run(() => respondToScenarioChallenge(c.id, responses[c.id].trim()))}>
                      Reply
                    </button>
                  </div>
                ) : (
                  <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 4 }}>Awaiting the proposer's response.</p>
                )}
              </div>
            ))}
            {!isProposer && (
              <div style={{ marginTop: 10 }}>
                <textarea className="input" rows={2} placeholder="Pose a new scenario for the proposer to answer" value={challengeText} onChange={(e) => setChallengeText(e.target.value)} style={{ marginBottom: 6 }} />
                <button className="btn-outline" disabled={busy || !challengeText.trim()} onClick={() => run(async () => { await submitScenarioChallenge(dharma.id, challengeText.trim()); setChallengeText(""); })}>
                  Submit challenge
                </button>
              </div>
            )}
            <button className="btn-primary" style={{ width: "100%", marginTop: 14, background: "var(--sindoor)" }} disabled={busy || !windowMet || challenges.filter((c) => c.response_text).length < 1} onClick={() => run(() => advanceToObjectionWindow(dharma.id))}>
              Move to objection window
            </button>
          </div>
        )}

        {state.stage === "objection_window" && (
          <div>
            {objections.length === 0 && <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>No objections raised yet.</p>}
            {objections.map((o) => (
              <div key={o.id} style={{ marginBottom: 10, paddingBottom: 10, borderBottom: "1px solid var(--paper-dim)" }}>
                <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>{o.profiles?.name || "A member"} · cites {o.objection_phase} · {formatDate(o.created_at)}</p>
                <p style={{ fontSize: 14, marginTop: 4 }}>{o.response_text}</p>
              </div>
            ))}
            <div style={{ marginTop: 10 }}>
              <select className="input" style={{ marginBottom: 6 }} value={objectionPhase} onChange={(e) => setObjectionPhase(e.target.value)}>
                {WIZARD_PHASES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <textarea className="input" rows={2} placeholder="Your objection, citing the phase above" value={objectionText} onChange={(e) => setObjectionText(e.target.value)} style={{ marginBottom: 6 }} />
              <button className="btn-outline" disabled={busy || !objectionText.trim()} onClick={() => run(async () => { await raiseObjection(dharma.id, objectionPhase, objectionText.trim()); setObjectionText(""); })}>
                Raise objection
              </button>
            </div>
            <button className="btn-primary" style={{ width: "100%", marginTop: 14, background: "var(--sindoor)" }} disabled={busy || !windowMet} onClick={() => run(() => advanceToVoting(dharma.id))}>
              Move to voting
            </button>
          </div>
        )}

        {state.stage === "voting" && (
          <div>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 10 }}>
              {approveCount} approve · {vetoCount} veto · {members.length} household member(s)
              {household.quorum_type === "unanimous" ? " · requires unanimous approval" : " · requires majority"}
              {household.veto_enabled ? " · veto enabled" : ""}
            </p>
            {vetoCount > 0 && household.veto_enabled && (
              <p style={{ fontSize: 13, color: "var(--sindoor)", marginBottom: 10 }}>Blocked by veto — cannot proceed until withdrawn.</p>
            )}
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn-primary" style={{ flex: 1, background: myVote === "approve" ? "var(--sindoor)" : "var(--ink)" }} disabled={busy} onClick={() => run(() => castVote(dharma.id, "approve"))}>
                Approve
              </button>
              <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => run(() => castVote(dharma.id, "veto"))}>
                Veto
              </button>
            </div>
          </div>
        )}

        {state.stage === "cooling_off" && (
          <div>
            <p style={{ fontSize: 14, marginBottom: 12 }}>Quorum reached. This dharma enters a 24-hour cooling-off period before ratification.</p>
            <button className="btn-primary" style={{ width: "100%", background: "var(--sindoor)" }} disabled={busy || !windowMet} onClick={() => run(() => finalizeRatification(dharma.id))}>
              {windowMet ? "Finalize ratification" : `Wait ${(24 - hoursOpen).toFixed(1)}h more`}
            </button>
          </div>
        )}

      {state.stage === "ratified" && <p style={{ fontSize: 14 }}>This dharma has been ratified and is now active.</p>}

      {error && <Alert style={{ marginTop: 14 }}>{error}</Alert>}
    </Modal>
  );
}
