import React, { useEffect, useMemo, useState } from "react";
import {
  createDharmaDraft,
  updateDharmaDraft,
  advanceDharmaStatus,
  addScenarioResponse,
  getActiveSharedDharmasForConflictCheck,
  getDharma,
  getScenarioResponses,
} from "../../lib/api";
import { CATEGORIES, getScenariosForCategory } from "../../lib/scenarioBank";
import { isAiConfigured, generateAiScenarios } from "../../lib/aiScenarios";
import { Modal, Alert, Skeleton } from "../ui.jsx";

const VAGUE_REGEX = /\b(try|trying to|try to|should|maybe|attempt|might|hope|hopefully|consider|sort of|kind of)\b/i;

const CONSEQUENCE_TYPES = [
  { value: "reflect", label: "Reflect (journal prompt)" },
  { value: "cooldown", label: "Cooldown period" },
  { value: "review_trigger", label: "Trigger a review" },
  { value: "household_escalation", label: "Escalate to household" },
  { value: "restorative_action", label: "Restorative action" },
];

const REVIEW_INTERVALS = [
  { value: 7, label: "Weekly" },
  { value: 30, label: "Monthly" },
  { value: 90, label: "Quarterly" },
  { value: 180, label: "Every 6 months" },
  { value: 365, label: "Yearly" },
];

const TIER_NAMES = ["Minor", "Moderate", "Major", "Critical"];

function emptyTiers() {
  return TIER_NAMES.map((tier) => ({ tier, trigger: { count: "" }, consequence: { type: "" } }));
}

export default function DharmaWizard({ userId, household, space, resumeDraftId, onClose, onDone }) {
  const isShared = space === "shared";
  const phases = useMemo(
    () => (isShared
      ? ["category", "intent", "measurability", "violation", "scenario", "exceptions", "severity", "cadence", "impact", "final"]
      : ["category", "intent", "measurability", "violation", "scenario", "exceptions", "severity", "cadence", "final"]),
    [isShared]
  );
  const [phaseIndex, setPhaseIndex] = useState(0);
  const phase = phases[phaseIndex];

  const [dharmaId, setDharmaId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [category, setCategory] = useState("");
  const [customCategory, setCustomCategory] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [measurabilityType, setMeasurabilityType] = useState("");
  const [measParams, setMeasParams] = useState({});

  const [violationText, setViolationText] = useState("");

  const [scenarioAnswers, setScenarioAnswers] = useState({}); // scenario_text -> { answer, reasoning }
  const [customScenario, setCustomScenario] = useState("");
  const [customAnswer, setCustomAnswer] = useState({ answer: "", reasoning: "" });
  const [scenarioSubmitted, setScenarioSubmitted] = useState(false);
  const [aiScenarios, setAiScenarios] = useState(null); // null = use static bank
  const [aiInterpretation, setAiInterpretation] = useState("");
  const [aiUsed, setAiUsed] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [exceptions, setExceptions] = useState([]);
  const [graceIncluded, setGraceIncluded] = useState(false);

  const [severityTiers, setSeverityTiers] = useState(emptyTiers());

  const [reviewIntervalDays, setReviewIntervalDays] = useState("");

  const [conflicts, setConflicts] = useState([]);
  const [impactAcknowledged, setImpactAcknowledged] = useState(false);
  const [loadingConflicts, setLoadingConflicts] = useState(false);

  const [checklist, setChecklist] = useState({});
  const [hydrating, setHydrating] = useState(!!resumeDraftId);

  // Resume an unfinished draft (or one produced by amendment): pull the row
  // and any persisted scenario responses back into wizard state.
  useEffect(() => {
    if (!resumeDraftId) return;
    (async () => {
      try {
        const d = await getDharma(resumeDraftId);
        setDharmaId(d.id);
        setTitle(d.title || "");
        setDescription(d.description || "");
        if (d.category) {
          setCategory(d.category);
          setCustomCategory(!CATEGORIES.includes(d.category));
        }
        setMeasurabilityType(d.measurability_type || "");
        setMeasParams(d.violation_condition?.measurability_params || {});
        setViolationText(d.violation_condition?.description || "");
        const storedExceptions = d.exceptions || [];
        setGraceIncluded(storedExceptions.some((e) => e.source === "grace"));
        setExceptions(storedExceptions.filter((e) => e.source !== "grace"));
        if ((d.severity_tiers || []).length === 4) {
          setSeverityTiers(d.severity_tiers.map((t) => ({
            tier: t.tier,
            trigger: { count: String(t.trigger?.count ?? "") },
            consequence: t.consequence || { type: "" },
          })));
        }
        if (d.review_cadence?.interval_days) setReviewIntervalDays(String(d.review_cadence.interval_days));
        setImpactAcknowledged(!!d.household_impact_reviewed);

        const responses = await getScenarioResponses(d.id);
        if (responses.length > 0) {
          setScenarioSubmitted(true);
          const bankAnswers = {};
          const storedTexts = [];
          for (const r of responses) {
            if (r.source === "custom") {
              setCustomScenario(r.scenario_text);
              setCustomAnswer({ answer: r.answer, reasoning: r.exemption_reasoning || "" });
            } else {
              bankAnswers[r.scenario_text] = { answer: r.answer, reasoning: r.exemption_reasoning || "" };
              storedTexts.push(r.scenario_text);
            }
          }
          setScenarioAnswers(bankAnswers);
          // show the exact scenarios that were answered (they may have been
          // AI-generated), not the current static bank
          if (storedTexts.length > 0) setAiScenarios(storedTexts);
        }
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setHydrating(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeDraftId]);

  const staticScenarios = useMemo(() => getScenariosForCategory(category), [category]);
  const bankScenarios = aiScenarios || staticScenarios;

  async function handleGenerateScenarios() {
    setGenerating(true);
    setError("");
    try {
      const { interpretation, scenarios } = await generateAiScenarios({
        title,
        category,
        description,
        violation: violationText,
      });
      setAiScenarios(scenarios);
      setAiInterpretation(interpretation);
      setAiUsed(true);
      setScenarioAnswers({}); // fresh list, fresh answers
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setGenerating(false);
    }
  }
  const exemptCount = useMemo(() => {
    const fromBank = Object.values(scenarioAnswers).filter((a) => a.answer === "exempt").length;
    const fromCustom = customAnswer.answer === "exempt" ? 1 : 0;
    return fromBank + fromCustom;
  }, [scenarioAnswers, customAnswer]);

  useEffect(() => {
    if (phase === "impact" && dharmaId) {
      setLoadingConflicts(true);
      getActiveSharedDharmasForConflictCheck(household.id, dharmaId)
        .then((rows) => {
          setConflicts(rows.filter((r) => r.category && r.category === category));
          setLoadingConflicts(false);
        })
        .catch(() => setLoadingConflicts(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function detectVague(text) {
    return VAGUE_REGEX.test(text);
  }

  async function goNext() {
    setError("");
    if (phase === "category") {
      if (!category.trim()) return setError(customCategory ? "Name your custom category." : "Choose a category to continue.");
      setPhaseIndex((i) => i + 1);
      return;
    }

    if (phase === "intent") {
      if (!title.trim()) return setError("A title is required.");
      if (detectVague(title)) return setError("Rephrase using a specific, actionable commitment — avoid words like 'try', 'should', 'maybe'.");
      setBusy(true);
      try {
        if (!dharmaId) {
          const row = await createDharmaDraft(userId, {
            space,
            householdId: isShared ? household.id : undefined,
            title: title.trim(),
            tagIds: [],
          });
          setDharmaId(row.id);
        } else {
          await updateDharmaDraft(dharmaId, { title: title.trim() });
        }
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "measurability") {
      if (!measurabilityType) return setError("Select a measurability type.");
      if (measurabilityType === "THRESHOLD" && !measParams.max) return setError("Enter a maximum threshold.");
      if (measurabilityType === "FREQUENCY" && !measParams.times) return setError("Enter how many times per period.");
      if (measurabilityType === "TIME_BOUND" && !measParams.by) return setError("Enter the time bound.");
      setBusy(true);
      try {
        await updateDharmaDraft(dharmaId, {
          category,
          description: description.trim(),
          measurability_type: measurabilityType,
        });
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "violation") {
      if (!violationText.trim() || violationText.trim().length < 10) return setError("Describe, specifically, what counts as a violation.");
      if (detectVague(violationText)) return setError("Rephrase using specific, unambiguous language.");
      setBusy(true);
      try {
        await updateDharmaDraft(dharmaId, {
          violation_condition: { description: violationText.trim(), measurability_params: measParams },
        });
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "scenario") {
      const answeredBank = bankScenarios.every((s) => scenarioAnswers[s]?.answer);
      if (!answeredBank) return setError("Answer every scenario below before continuing.");
      if (!customScenario.trim()) return setError("Add one custom scenario of your own.");
      if (!customAnswer.answer) return setError("Answer your custom scenario.");
      setBusy(true);
      try {
        // scenarioSubmitted guards against duplicate inserts/seeded exceptions
        // if the user goes Back into this step and forward again.
        if (!scenarioSubmitted) {
          for (const s of bankScenarios) {
            const a = scenarioAnswers[s];
            await addScenarioResponse(dharmaId, {
              scenario_text: s,
              category,
              source: aiUsed ? "ai" : "standard_bank",
              answer: a.answer,
              exemption_reasoning: a.answer === "exempt" ? a.reasoning || null : null,
            });
          }
          await addScenarioResponse(dharmaId, {
            scenario_text: customScenario.trim(),
            category,
            source: "custom",
            answer: customAnswer.answer,
            exemption_reasoning: customAnswer.answer === "exempt" ? customAnswer.reasoning || null : null,
          });
          const seeded = [];
          for (const s of bankScenarios) {
            const a = scenarioAnswers[s];
            if (a.answer === "exempt") seeded.push({ label: s, description: a.reasoning || "", source: "scenario" });
          }
          if (customAnswer.answer === "exempt") seeded.push({ label: customScenario.trim(), description: customAnswer.reasoning || "", source: "scenario" });
          setExceptions((prev) => [...prev, ...seeded]);
          setScenarioSubmitted(true);
        }
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "exceptions") {
      const effectiveExceptions = graceIncluded ? [...exceptions, { label: "Grace", description: "One pre-approved pass per rolling 30-day window.", source: "grace" }] : exceptions;
      if (exemptCount >= 2 && effectiveExceptions.length < exemptCount) {
        return setError(`You marked ${exemptCount} scenarios as exempt but only have ${effectiveExceptions.length} exception(s) recorded — add or merge exceptions to cover the gap.`);
      }
      setBusy(true);
      try {
        await updateDharmaDraft(dharmaId, { exceptions: effectiveExceptions });
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "severity") {
      for (const t of severityTiers) {
        if (!t.trigger.count || Number(t.trigger.count) <= 0) return setError(`${t.tier} tier needs a trigger count.`);
        if (!t.consequence.type) return setError(`${t.tier} tier needs a consequence.`);
      }
      for (let i = 1; i < severityTiers.length; i++) {
        if (Number(severityTiers[i].trigger.count) <= Number(severityTiers[i - 1].trigger.count)) {
          return setError("Each tier's trigger count must be higher than the one before it.");
        }
      }
      setBusy(true);
      try {
        await updateDharmaDraft(dharmaId, {
          severity_tiers: severityTiers.map((t) => ({
            tier: t.tier,
            trigger: { count: Number(t.trigger.count) },
            consequence: t.consequence,
          })),
        });
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "cadence") {
      if (!reviewIntervalDays) return setError("Choose a review cadence — 'never' isn't an option.");
      setBusy(true);
      try {
        const next = new Date();
        next.setDate(next.getDate() + Number(reviewIntervalDays));
        await updateDharmaDraft(dharmaId, {
          review_cadence: { interval_days: Number(reviewIntervalDays), next_review_at: next.toISOString() },
        });
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (phase === "impact") {
      if (conflicts.length > 0 && !impactAcknowledged) {
        return setError("Acknowledge the potential conflicts above before continuing.");
      }
      setBusy(true);
      try {
        await updateDharmaDraft(dharmaId, { household_impact_reviewed: true });
        setPhaseIndex((i) => i + 1);
      } catch (e) {
        setError(e.message || String(e));
      } finally {
        setBusy(false);
      }
      return;
    }
  }

  async function submit() {
    const items = declarationItems();
    if (items.some((it) => !checklist[it.key])) return setError("Check every item in the declaration before submitting.");
    setBusy(true);
    setError("");
    try {
      await advanceDharmaStatus(dharmaId, isShared ? "PROPOSED" : "ACTIVE");
      onDone?.(dharmaId);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  function declarationItems() {
    return [
      { key: "title", text: `I am inscribing: "${title}"` },
      { key: "category", text: `Category: ${category}` },
      { key: "measurability", text: `Measured as: ${measurabilityType}` },
      { key: "violation", text: `Violation means: ${violationText}` },
      { key: "severity", text: "All four severity tiers and their consequences are set." },
      { key: "cadence", text: `Reviewed every ${REVIEW_INTERVALS.find((r) => r.value === Number(reviewIntervalDays))?.label || reviewIntervalDays + " days"}.` },
      ...(isShared ? [{ key: "impact", text: "Household impact has been assessed and acknowledged." }] : []),
      { key: "final", text: isShared ? "I understand this will be proposed to my household, not activated immediately." : "I understand this cannot be edited or deleted once active — only reviewed, amended, or retired." },
    ];
  }

  function setScenarioAnswer(scenario, patch) {
    setScenarioAnswers((prev) => ({ ...prev, [scenario]: { ...prev[scenario], ...patch } }));
  }

  function updateTier(idx, patch) {
    setSeverityTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  }

  if (hydrating) {
    return (
      <Modal title="Resume draft" onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Skeleton height={14} width="50%" />
          <Skeleton height={44} />
          <Skeleton height={44} width="80%" />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={resumeDraftId ? "Resume draft" : isShared ? "Propose a Dharma" : "Inscribe a new Dharma"}
      onClose={onClose}
      subtitle={
        <>
          <p style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic", margin: "0 0 8px" }}>
            {isShared
              ? "Shared vow — after the wizard, it must be ratified by your household before it activates."
              : "Personal vow — no one else's approval needed; it activates the moment you finish."}
          </p>
          <div aria-hidden="true" style={{ display: "flex", gap: 4, marginBottom: 6 }}>
            {phases.map((p, i) => (
              <span key={p} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= phaseIndex ? "var(--sindoor)" : "var(--paper-dim)", transition: "background-color 180ms ease" }} />
            ))}
          </div>
          <p className="mono" style={{ fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: "var(--ink-soft)", margin: 0 }}>
            Step {phaseIndex + 1} of {phases.length} — {phase}
          </p>
        </>
      }
    >

        {phase === "category" && (
          <div>
            <p className="label" style={{ marginBottom: 10 }}>Choose a category</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  className={!customCategory && category === c ? "btn-primary" : "btn-outline"}
                  style={{ textTransform: "capitalize", background: !customCategory && category === c ? "var(--sindoor)" : undefined }}
                  onClick={() => { setCustomCategory(false); setCategory(c); }}
                >
                  {c}
                </button>
              ))}
              <button
                className={customCategory ? "btn-primary" : "btn-outline"}
                style={{ background: customCategory ? "var(--sindoor)" : undefined }}
                onClick={() => { setCustomCategory(true); setCategory(""); }}
              >
                Custom…
              </button>
            </div>
            {customCategory && (
              <input
                className="input"
                style={{ marginTop: 10 }}
                placeholder="Name your category (e.g. parenting, craft, study)"
                value={category}
                maxLength={40}
                autoFocus
                onChange={(e) => setCategory(e.target.value.toLowerCase())}
              />
            )}
          </div>
        )}

        {phase === "intent" && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>Statement</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 8 }}>
              State it as a firm commitment. Avoid vague verbs like "try", "should", "maybe".
            </p>
            <textarea className="input" rows={3} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. I do not check my phone before morning practice" style={{ marginBottom: 8 }} />
            {detectVague(title) && <p style={{ color: "var(--sindoor)", fontSize: 13, marginBottom: 8 }}>This reads as vague — rephrase it as a specific, actionable commitment.</p>}
            <p className="label" style={{ marginBottom: 8 }}>Description (optional)</p>
            <textarea className="input" rows={3} value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} placeholder="Why you hold this." />
          </div>
        )}

        {phase === "measurability" && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>How is this measured?</p>
            <select className="input" style={{ marginBottom: 12 }} value={measurabilityType} onChange={(e) => setMeasurabilityType(e.target.value)}>
              <option value="">-- choose --</option>
              <option value="BOOLEAN">Boolean (did you or didn't you)</option>
              <option value="THRESHOLD">Threshold (no more than N)</option>
              <option value="FREQUENCY">Frequency (N times per period)</option>
              <option value="TIME_BOUND">Time-bound (by a certain time)</option>
            </select>
            {measurabilityType === "THRESHOLD" && (
              <input className="input" type="number" placeholder="Maximum allowed (e.g. 2)" value={measParams.max || ""} onChange={(e) => setMeasParams({ max: e.target.value })} />
            )}
            {measurabilityType === "FREQUENCY" && (
              <div style={{ display: "flex", gap: 8 }}>
                <input className="input" type="number" placeholder="Times" value={measParams.times || ""} onChange={(e) => setMeasParams({ ...measParams, times: e.target.value })} />
                <select className="input" value={measParams.per || "week"} onChange={(e) => setMeasParams({ ...measParams, per: e.target.value })}>
                  <option value="day">per day</option>
                  <option value="week">per week</option>
                  <option value="month">per month</option>
                </select>
              </div>
            )}
            {measurabilityType === "TIME_BOUND" && (
              <input className="input" type="time" value={measParams.by || ""} onChange={(e) => setMeasParams({ by: e.target.value })} />
            )}
          </div>
        )}

        {phase === "violation" && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>What, specifically, counts as a violation?</p>
            <textarea className="input" rows={4} value={violationText} onChange={(e) => setViolationText(e.target.value)} placeholder="e.g. Checking my phone screen before finishing morning practice counts as a violation, regardless of reason." />
          </div>
        )}

        {phase === "scenario" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <p className="label" style={{ margin: 0 }}>Scenario stress-test</p>
              {isAiConfigured() && !scenarioSubmitted && (
                <button
                  className="btn-outline"
                  style={{ fontSize: 11, padding: "5px 10px", borderColor: "var(--turmeric)", color: "var(--turmeric)" }}
                  disabled={generating}
                  onClick={handleGenerateScenarios}
                >
                  {generating ? "Generating…" : aiUsed ? "↻ Regenerate" : "✦ Tailor scenarios to this vow (AI)"}
                </button>
              )}
            </div>
            {aiUsed && (
              <div style={{ padding: 10, border: "1px solid var(--turmeric)", background: "#c9a22711", marginBottom: 12 }}>
                {aiInterpretation && (
                  <p style={{ fontSize: 13, marginBottom: 4 }}>
                    <span className="mono" style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--turmeric)" }}>Understood as · </span>
                    {aiInterpretation}
                  </p>
                )}
                <p style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic", margin: 0 }}>
                  If this reading of your vow is wrong, fix the statement in the Intent step — don't answer scenarios built on a misreading. Regenerate if they miss the mark.
                </p>
              </div>
            )}
            {bankScenarios.map((s) => (
              <div key={s} style={{ marginBottom: 14, paddingBottom: 12, borderBottom: "1px solid var(--paper-dim)" }}>
                <p style={{ fontSize: 14, marginBottom: 6 }}>{s}</p>
                <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                  {["followed", "violated", "exempt"].map((opt) => (
                    <button
                      key={opt}
                      className={scenarioAnswers[s]?.answer === opt ? "btn-primary" : "btn-outline"}
                      style={{ padding: "4px 10px", fontSize: 12, background: scenarioAnswers[s]?.answer === opt ? "var(--sindoor)" : undefined }}
                      onClick={() => setScenarioAnswer(s, { answer: opt })}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {scenarioAnswers[s]?.answer === "exempt" && (
                  <input className="input" placeholder="Why is this exempt?" value={scenarioAnswers[s]?.reasoning || ""} onChange={(e) => setScenarioAnswer(s, { reasoning: e.target.value })} />
                )}
              </div>
            ))}
            <p className="label" style={{ marginBottom: 8 }}>Your own scenario</p>
            <input className="input" style={{ marginBottom: 8 }} placeholder="Describe a scenario that could test this dharma" value={customScenario} onChange={(e) => setCustomScenario(e.target.value)} />
            <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
              {["followed", "violated", "exempt"].map((opt) => (
                <button
                  key={opt}
                  className={customAnswer.answer === opt ? "btn-primary" : "btn-outline"}
                  style={{ padding: "4px 10px", fontSize: 12, background: customAnswer.answer === opt ? "var(--sindoor)" : undefined }}
                  onClick={() => setCustomAnswer((prev) => ({ ...prev, answer: opt }))}
                >
                  {opt}
                </button>
              ))}
            </div>
            {customAnswer.answer === "exempt" && (
              <input className="input" placeholder="Why is this exempt?" value={customAnswer.reasoning} onChange={(e) => setCustomAnswer((prev) => ({ ...prev, reasoning: e.target.value }))} />
            )}
          </div>
        )}

        {phase === "exceptions" && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>Exceptions</p>
            <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, fontSize: 14 }}>
              <input type="checkbox" checked={graceIncluded} onChange={(e) => setGraceIncluded(e.target.checked)} />
              Include Grace — one pre-approved pass per rolling 30-day window
            </label>
            {exceptions.map((ex, i) => (
              <div key={i} style={{ marginBottom: 10, display: "flex", gap: 6, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <input className="input" style={{ marginBottom: 4 }} value={ex.label} onChange={(e) => setExceptions((prev) => prev.map((p, j) => (j === i ? { ...p, label: e.target.value } : p)))} placeholder="Exception label" />
                  <input className="input" value={ex.description} onChange={(e) => setExceptions((prev) => prev.map((p, j) => (j === i ? { ...p, description: e.target.value } : p)))} placeholder="Description" />
                </div>
                <button className="btn-outline" style={{ padding: "6px 10px" }} onClick={() => setExceptions((prev) => prev.filter((_, j) => j !== i))}>Remove</button>
              </div>
            ))}
            <button className="btn-outline" style={{ width: "100%" }} onClick={() => setExceptions((prev) => [...prev, { label: "", description: "", source: "custom" }])}>
              Add exception
            </button>
            {exemptCount >= 2 && (
              <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 10 }}>
                {exemptCount} scenario(s) were marked exempt — make sure they're covered by exceptions above.
              </p>
            )}
          </div>
        )}

        {phase === "severity" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <p className="label" style={{ margin: 0 }}>Severity & consequence</p>
              <button
                className="btn-outline btn-sm"
                onClick={() => setSeverityTiers([
                  { tier: "Minor", trigger: { count: "1" }, consequence: { type: "reflect" } },
                  { tier: "Moderate", trigger: { count: "2" }, consequence: { type: "cooldown" } },
                  { tier: "Major", trigger: { count: "3" }, consequence: { type: "review_trigger" } },
                  { tier: "Critical", trigger: { count: "5" }, consequence: { type: "household_escalation" } },
                ])}
              >
                Use sensible defaults
              </button>
            </div>
            <p style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 10 }}>
              How many slips in a rolling 30 days trigger each tier, and what happens then.
            </p>
            {severityTiers.map((t, i) => (
              <div key={t.tier} style={{ marginBottom: 14, paddingBottom: 12, borderBottom: "1px solid var(--paper-dim)" }}>
                <p style={{ fontWeight: 600, marginBottom: 6 }}>{t.tier}</p>
                <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                  <input className="input" type="number" placeholder="Lapses in 30 days to trigger" value={t.trigger.count} onChange={(e) => updateTier(i, { trigger: { count: e.target.value } })} />
                  <select className="input" value={t.consequence.type} onChange={(e) => updateTier(i, { consequence: { ...t.consequence, type: e.target.value } })}>
                    <option value="">-- consequence --</option>
                    {CONSEQUENCE_TYPES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}

        {phase === "cadence" && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>Review cadence</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 10 }}>Every dharma must eventually be revisited — "never" isn't an option.</p>
            <select className="input" value={reviewIntervalDays} onChange={(e) => setReviewIntervalDays(e.target.value)}>
              <option value="">-- choose --</option>
              {REVIEW_INTERVALS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        )}

        {phase === "impact" && (
          <div>
            <p className="label" style={{ marginBottom: 8 }}>Household impact assessment</p>
            {loadingConflicts ? (
              <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Checking for conflicts…</p>
            ) : conflicts.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>No conflicting active shared dharmas found in the same category.</p>
            ) : (
              <>
                <p style={{ fontSize: 13, color: "var(--sindoor)", marginBottom: 10 }}>
                  Potential overlap with {conflicts.length} existing active shared dharma(s) in "{category}":
                </p>
                {conflicts.map((c) => (
                  <div key={c.id} style={{ padding: 10, border: "1px solid var(--sindoor)", marginBottom: 8 }}>
                    <p style={{ fontWeight: 600 }}>{c.title}</p>
                  </div>
                ))}
                <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 14 }}>
                  <input type="checkbox" checked={impactAcknowledged} onChange={(e) => setImpactAcknowledged(e.target.checked)} />
                  I've reviewed this overlap and want to proceed anyway
                </label>
              </>
            )}
          </div>
        )}

        {phase === "final" && (
          <div>
            <p className="label" style={{ marginBottom: 10 }}>Final declaration</p>
            {declarationItems().map((it) => (
              <label key={it.key} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10, fontSize: 14 }}>
                <input type="checkbox" checked={!!checklist[it.key]} onChange={(e) => setChecklist((prev) => ({ ...prev, [it.key]: e.target.checked }))} style={{ marginTop: 3 }} />
                <span>{it.text}</span>
              </label>
            ))}
          </div>
        )}

        {error && <Alert style={{ marginTop: 14 }}>{error}</Alert>}

        <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
          <button className="btn-outline" style={{ flex: 1 }} disabled={phaseIndex === 0 || busy} onClick={() => setPhaseIndex((i) => Math.max(0, i - 1))}>
            Back
          </button>
          {phase !== "final" ? (
            <button className="btn-primary" style={{ flex: 1, background: "var(--sindoor)", borderColor: "var(--sindoor)" }} disabled={busy} onClick={goNext}>
              {busy ? "Saving…" : "Next"}
            </button>
          ) : (
            <button className="btn-primary" style={{ flex: 1, background: "var(--sindoor)", borderColor: "var(--sindoor)" }} disabled={busy} onClick={submit}>
              {busy ? "Submitting…" : isShared ? "Propose to household" : "Inscribe"}
            </button>
          )}
        </div>
    </Modal>
  );
}
