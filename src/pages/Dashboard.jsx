import React, { useEffect, useState } from "react";
import {
  getPersonalDharmas,
  getSharedDharmas,
  getDharmaCheckinsSince,
  getConsequenceEvents,
  checkDueReviews,
} from "../lib/api";
import { computeDailyStreak, computeWeeklyBuckets, computeWeeklyStreak, formatDate } from "../components/Shared.jsx";
import { EmptyState, SectionLabel, Skeleton, Alert, StatusBadge } from "../components/ui.jsx";

const ATTENTION_STATUSES = ["UNDER_REVIEW", "SUSPENDED"];

function weeklyTarget(dharma) {
  const p = dharma.violation_condition?.measurability_params;
  if (dharma.measurability_type === "FREQUENCY" && p?.per === "week" && Number(p?.times) > 0) {
    return Number(p.times);
  }
  return null;
}

export default function Dashboard({ userId, household }) {
  const [scope, setScope] = useState("mine");
  const [personalDharmas, setPersonalDharmas] = useState([]);
  const [sharedDharmas, setSharedDharmas] = useState([]);
  const [streaks, setStreaks] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    await checkDueReviews(userId).catch(() => {});
    const tasks = [getPersonalDharmas(userId)];
    if (household) tasks.push(getSharedDharmas(household.id));
    const [pd, sd] = await Promise.all(tasks);
    setPersonalDharmas(pd);
    setSharedDharmas(sd || []);

    const dharmas = scope === "mine" ? pd : sd || [];
    const active = dharmas.filter((d) => d.status === "ACTIVE");

    const streakData = await Promise.all(
      active.map(async (d) => {
        const checkins = await getDharmaCheckinsSince(userId, d.id, d.created_at.slice(0, 10));
        const target = weeklyTarget(d);
        const streak = target
          ? computeWeeklyStreak(computeWeeklyBuckets(d.created_at, checkins, target))
          : computeDailyStreak(checkins, d.created_at);
        return { dharma: d, streak, unit: target ? "weeks" : "days" };
      })
    );
    setStreaks(streakData);

    const eventIds = dharmas.filter((d) => ["ACTIVE", "UNDER_REVIEW", "SUSPENDED"].includes(d.status)).map((d) => d.id);
    const ev = (await Promise.all(eventIds.map((id) => getConsequenceEvents(id)))).flat();
    setEvents(ev.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    setLoading(false);
  }

  useEffect(() => {
    setLoading(true);
    setError("");
    load().catch((e) => {
      setError(e.message || String(e));
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, household?.id, scope]);

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }} aria-busy="true">
        <Skeleton height={24} width="40%" />
        <Skeleton height={80} />
        <Skeleton height={80} />
        <Skeleton height={80} />
      </div>
    );
  }
  if (error) return <Alert>Couldn't load the dashboard: {error}</Alert>;

  const dharmas = scope === "mine" ? personalDharmas : sharedDharmas;
  const needsAttention = dharmas.filter((d) => ATTENTION_STATUSES.includes(d.status));
  const pendingRatifications = sharedDharmas.filter((d) => d.status === "PROPOSED");

  return (
    <div>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Dashboard</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "4px 0 20px" }}>
        Where things stand.
      </p>

      {household && (
        <div className="segmented" style={{ marginBottom: 20 }}>
          <button className={scope === "mine" ? "segmented-active" : ""} onClick={() => setScope("mine")}>Mine</button>
          <button className={scope === "ours" ? "segmented-active" : ""} onClick={() => setScope("ours")}>Ours</button>
        </div>
      )}

      <Section title="Adherence streaks">
        {streaks.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>No active dharmas yet.</p>
        ) : (
          streaks.map(({ dharma, streak, unit }) => (
            <div key={dharma.id} className="list-row">
              <span>{dharma.title}</span>
              <span className="mono" style={{ color: "var(--turmeric)" }}>{streak} {unit}</span>
            </div>
          ))
        )}
      </Section>

      <Section title="Violation trend">
        {events.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>No consequence events recorded.</p>
        ) : (
          <>
            <div style={{ display: "flex", gap: 14, marginBottom: 10 }}>
              {["Minor", "Moderate", "Major", "Critical"].map((tier) => (
                <div key={tier} style={{ textAlign: "center" }}>
                  <p className="mono" style={{ fontSize: 20 }}>{events.filter((e) => e.tier === tier).length}</p>
                  <p className="mono" style={{ fontSize: 9, textTransform: "uppercase", color: "var(--ink-soft)" }}>{tier}</p>
                </div>
              ))}
            </div>
            {events.slice(0, 5).map((e) => (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 12, color: "var(--ink-soft)" }}>
                <span>{e.tier} → {e.consequence_type}</span>
                <span className="mono">{formatDate(e.created_at)}</span>
              </div>
            ))}
          </>
        )}
      </Section>

      <Section title="Needs attention">
        {needsAttention.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Nothing under review or suspended.</p>
        ) : (
          needsAttention.map((d) => (
            <div key={d.id} className="list-row">
              <span>{d.title}</span>
              <StatusBadge status={d.status} />
            </div>
          ))
        )}
      </Section>

      {household && (
        <Section title="Pending ratifications">
          {pendingRatifications.length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Nothing awaiting ratification.</p>
          ) : (
            pendingRatifications.map((d) => (
              <div key={d.id} className="list-row">
                <span>{d.title}</span>
                <span className="mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>Proposed by {d.creatorName || "a member"}</span>
              </div>
            ))
          )}
        </Section>
      )}

      {dharmas.length === 0 && (
        <EmptyState title="Nothing to show yet" body="As you inscribe dharmas and check in against them, this view will fill in." />
      )}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 22 }}>
      <SectionLabel>{title}</SectionLabel>
      {children}
    </div>
  );
}
