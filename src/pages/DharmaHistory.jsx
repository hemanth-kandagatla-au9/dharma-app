import React, { useEffect, useState } from "react";
import { getDharmaHistory, retireDharma, amendDharma, advanceDharmaStatus } from "../lib/api";
import { formatDate } from "../components/Shared.jsx";
import { Modal, Alert, StatusBadge, SectionLabel, Skeleton } from "../components/ui.jsx";

export default function DharmaHistory({ userId, dharmaId, onClose, onAmended, onChanged }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retireReason, setRetireReason] = useState("");
  const [showRetire, setShowRetire] = useState(false);

  async function load() {
    setData(await getDharmaHistory(dharmaId));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dharmaId]);

  if (!data) {
    return (
      <Modal title="Loading…" onClose={() => onClose?.()} wide>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Skeleton height={16} width="40%" />
          <Skeleton height={12} />
          <Skeleton height={12} width="80%" />
          <Skeleton height={12} width="65%" />
        </div>
      </Modal>
    );
  }
  const { dharma, versions, scenarioResponses, ratificationLog, consequenceEvents } = data;
  const isOwner = dharma.created_by === userId;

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

  async function handleAmend() {
    await run(async () => {
      const newId = await amendDharma(dharma.id, {});
      onAmended?.(newId, dharma.space);
    });
  }

  return (
    <Modal
      title={dharma.title}
      onClose={() => onClose?.()}
      wide
      subtitle={
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <StatusBadge status={dharma.status} />
          <span className="mono" style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--ink-soft)" }}>
            Version {dharma.version}
          </span>
        </div>
      }
    >

        {isOwner && dharma.status === "UNDER_REVIEW" && (
          <div style={{ padding: 12, border: "1px solid var(--sindoor)", marginBottom: 16 }}>
            <p style={{ fontSize: 14, marginBottom: 10 }}>This dharma is due for review. Recommit to it as written, amend it into a new version, or retire it.</p>
            <button
              className="btn-primary"
              style={{ width: "100%", background: "var(--turmeric)", marginBottom: 8 }}
              disabled={busy}
              onClick={() => run(() => advanceDharmaStatus(dharma.id, "ACTIVE"))}
            >
              Recommit — keep it as written
            </button>
            <div style={{ display: "flex", gap: 8, marginBottom: showRetire ? 10 : 0 }}>
              <button className="btn-primary" style={{ flex: 1, background: "var(--sindoor)" }} disabled={busy} onClick={handleAmend}>Amend (new version)</button>
              <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => setShowRetire((v) => !v)}>Retire</button>
            </div>
            {showRetire && (
              <div style={{ marginTop: 10 }}>
                <textarea className="input" rows={2} placeholder="A reason is required to retire this dharma." value={retireReason} onChange={(e) => setRetireReason(e.target.value)} style={{ marginBottom: 6 }} />
                <button className="btn-primary" style={{ width: "100%", background: "var(--ink)" }} disabled={busy || !retireReason.trim()} onClick={() => run(() => retireDharma(dharma.id, retireReason.trim()))}>
                  Confirm retirement
                </button>
              </div>
            )}
          </div>
        )}

        {isOwner && dharma.status === "ACTIVE" && (
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => run(() => advanceDharmaStatus(dharma.id, "UNDER_REVIEW"))}>
              Send to review
            </button>
            <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => run(() => advanceDharmaStatus(dharma.id, "SUSPENDED"))}>
              Pause (suspend)
            </button>
          </div>
        )}

        {isOwner && dharma.status === "SUSPENDED" && (
          <div style={{ marginBottom: 16 }}>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 8 }}>
              This vow is paused — no check-ins, no lapses counted. Reactivate when you're ready to hold it again.
            </p>
            <button className="btn-primary" style={{ width: "100%", background: "var(--turmeric)", borderColor: "var(--turmeric)" }} disabled={busy} onClick={() => run(() => advanceDharmaStatus(dharma.id, "ACTIVE"))}>
              Reactivate
            </button>
          </div>
        )}

        {error && <Alert style={{ marginBottom: 14 }}>{error}</Alert>}

        <Section title="The charter (as inscribed)">
          {dharma.category && <Row left="Category" right={dharma.category} />}
          {dharma.measurability_type && <Row left="Measured as" right={dharma.measurability_type} />}
          {dharma.violation_condition?.description && (
            <p style={{ fontSize: 13, lineHeight: 1.6, padding: "6px 0" }}>
              <span className="mono" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--ink-soft)" }}>Violation · </span>
              {dharma.violation_condition.description}
            </p>
          )}
          {(dharma.exceptions || []).length > 0 && (
            <div style={{ padding: "6px 0" }}>
              <p className="mono" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--ink-soft)", marginBottom: 4 }}>Exceptions</p>
              {dharma.exceptions.map((ex, i) => (
                <p key={i} style={{ fontSize: 13, lineHeight: 1.5 }}>
                  • {ex.label}{ex.description ? ` — ${ex.description}` : ""}
                </p>
              ))}
            </div>
          )}
          {(dharma.severity_tiers || []).length > 0 && (
            <div style={{ padding: "6px 0" }}>
              <p className="mono" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--ink-soft)", marginBottom: 4 }}>Severity tiers</p>
              {dharma.severity_tiers.map((t, i) => (
                <p key={i} style={{ fontSize: 13, lineHeight: 1.5 }}>
                  • {t.tier}: {t.trigger?.count} lapse{t.trigger?.count === 1 ? "" : "s"}/30 days → {(t.consequence?.type || "").replace("_", " ")}
                </p>
              ))}
            </div>
          )}
          {dharma.review_cadence?.interval_days && (
            <Row left="Review cadence" right={`every ${dharma.review_cadence.interval_days} days${dharma.review_cadence.next_review_at ? ` · next ${formatDate(dharma.review_cadence.next_review_at)}` : ""}`} />
          )}
        </Section>

        <Section title="Versions">
          {versions.map((v) => (
            <Row key={v.id} left={`v${v.version} — ${v.status}`} right={formatDate(v.created_at)} highlight={v.id === dharma.id} />
          ))}
        </Section>

        <Section title="Scenario stress-test">
          {scenarioResponses.length === 0 && <Empty />}
          {scenarioResponses.map((s) => (
            <Row key={s.id} left={s.scenario_text} right={s.answer} />
          ))}
        </Section>

        {dharma.space === "shared" && (
          <Section title="Ratification trail">
            {ratificationLog.length === 0 && <Empty />}
            {ratificationLog.map((r) => (
              <Row
                key={r.id}
                left={r.stage === "voting" ? `Vote: ${r.vote}` : r.stage === "objection" ? `Objection (${r.objection_phase}): ${r.response_text}` : `Challenge: ${r.challenge_scenario_text}`}
                right={formatDate(r.created_at)}
              />
            ))}
          </Section>
        )}

        <Section title="Consequence history">
          {consequenceEvents.length === 0 && <Empty />}
          {consequenceEvents.map((c) => (
            <Row key={c.id} left={`${c.tier} → ${c.consequence_type}`} right={formatDate(c.created_at)} />
          ))}
        </Section>

        {dharma.status === "RETIRED" && dharma.retired_reason && (
          <p style={{ fontSize: 13, color: "var(--ink-soft)", fontStyle: "italic", marginTop: 10 }}>Retired: "{dharma.retired_reason}"</p>
        )}
    </Modal>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <SectionLabel>{title}</SectionLabel>
      {children}
    </div>
  );
}

function Row({ left, right, highlight }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", fontSize: 13, color: highlight ? "var(--sindoor)" : "var(--ink)" }}>
      <span>{left}</span>
      <span className="mono" style={{ color: "var(--ink-soft)", whiteSpace: "nowrap" }}>{right}</span>
    </div>
  );
}

function Empty() {
  return <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Nothing recorded.</p>;
}
