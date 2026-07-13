import React, { useEffect, useState } from "react";
import { Copy, Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getHouseholdMembers, getSharedDharmas, createHousehold, joinHousehold } from "../lib/api";
import { formatDate } from "./Shared.jsx";
import RatificationPanel from "./RatificationPanel.jsx";
import { Skeleton, SectionLabel } from "./ui.jsx";

export default function HouseholdScreen({ userId, household, initialCode, onHouseholdReady }) {
  if (!household) return <NoHousehold userId={userId} initialCode={initialCode} onReady={onHouseholdReady} />;
  return <HouseholdDetail userId={userId} household={household} />;
}

function NoHousehold({ userId, initialCode, onReady }) {
  const [mode, setMode] = useState(initialCode ? "join" : "choose");
  const [name, setName] = useState("");
  const [code, setCode] = useState(initialCode || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(null);

  async function handleCreate() {
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      onReady(await createHousehold(userId, name.trim()));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    if (!code.trim()) return;
    setBusy(true);
    setError("");
    try {
      setJoined(await joinHousehold(userId, code.trim()));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (joined) {
    return (
      <div className="reveal">
        <h2 className="display" style={{ fontSize: 24, fontWeight: 500, marginBottom: 10 }}>
          You've joined <em style={{ color: "var(--sindoor)" }}>{joined.name}</em>
        </h2>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>
          Its shared Dharma is now visible to you.
        </p>
        <button className="btn-primary" style={{ width: "100%" }} onClick={() => onReady(joined)}>Continue</button>
      </div>
    );
  }

  if (mode === "create") {
    return (
      <div>
        <h2 className="display" style={{ fontSize: 24, fontWeight: 500, marginBottom: 16 }}>Name your household</h2>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Sharma Household" style={{ marginBottom: 12 }} />
        {error && <p style={{ color: "var(--sindoor)", fontSize: 13, marginBottom: 8 }}>{error}</p>}
        <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={handleCreate}>Create household</button>
        <BackLink onClick={() => setMode("choose")} />
      </div>
    );
  }

  if (mode === "join") {
    return (
      <div>
        <h2 className="display" style={{ fontSize: 24, fontWeight: 500, marginBottom: 16 }}>Enter the invite code</h2>
        <input className="input mono" style={{ textTransform: "uppercase", marginBottom: 12 }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC123" />
        {error && <p style={{ color: "var(--sindoor)", fontSize: 13, marginBottom: 8 }}>{error}</p>}
        <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={handleJoin}>Join</button>
        <BackLink onClick={() => setMode("choose")} />
      </div>
    );
  }

  return (
    <div>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 500, marginBottom: 8 }}>No household yet</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>
        Your personal Dharma works fine without one. Create or join a household when you're ready to share.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <button className="btn-primary" onClick={() => setMode("create")}>Create a household</button>
        <button className="btn-outline" onClick={() => setMode("join")}>Join with a code</button>
      </div>
    </div>
  );
}

function BackLink({ onClick }) {
  return (
    <button className="mono" style={{ background: "none", border: "none", color: "var(--ink-soft)", marginTop: 14, textDecoration: "underline", width: "100%" }} onClick={onClick}>
      Back
    </button>
  );
}

function HouseholdDetail({ userId, household }) {
  const [members, setMembers] = useState([]);
  const [pending, setPending] = useState([]);
  const [reviewing, setReviewing] = useState(null);
  const [copied, setCopied] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    const [m, dharmas] = await Promise.all([getHouseholdMembers(household.id), getSharedDharmas(household.id)]);
    setMembers(m);
    setPending(dharmas.filter((d) => d.status === "PROPOSED"));
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [household.id]);

  const link = `${window.location.origin}/?code=${household.invite_code}`;

  async function copy(text, which) {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(""), 1500);
  }

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
        <Skeleton height={24} width="45%" />
        <Skeleton height={40} />
        <Skeleton height={40} width="80%" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>{household.name}</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "4px 0 20px" }}>
        {members.length} member{members.length !== 1 ? "s" : ""}
      </p>

      {pending.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <SectionLabel accent>In ratification</SectionLabel>
          {pending.map((d) => (
            <div key={d.id} style={{ border: "1px solid var(--sindoor)", background: "#8c3b2e0d", padding: 12, marginBottom: 8 }}>
              <p className="display" style={{ fontWeight: 500, margin: 0 }}>{d.title}</p>
              {d.description && <p style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 4 }}>{d.description}</p>}
              <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 4 }}>
                Proposed by {d.creatorName || "a member"}
              </p>
              <button className="btn-primary" style={{ marginTop: 8, padding: "6px 14px", fontSize: 11, background: "var(--sindoor)" }} onClick={() => setReviewing(d)}>
                Review
              </button>
            </div>
          ))}
        </div>
      )}

      {reviewing && (
        <RatificationPanel
          userId={userId}
          household={household}
          dharma={reviewing}
          onClose={() => setReviewing(null)}
          onChanged={load}
        />
      )}

      <p className="label" style={{ marginBottom: 10 }}>Members</p>
      <div style={{ marginBottom: 24 }}>
        {members.map((m) => (
          <div key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--paper-dim)" }}>
            <span className="display">{m.name || "Unnamed"}</span>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>Joined {formatDate(m.joined_at)}</span>
          </div>
        ))}
      </div>

      <p className="label" style={{ marginBottom: 10 }}>Invite</p>
      <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>
        Share this with whoever should join. They'll need their own account first — if they don't
        have one, they can sign up, then come back and enter this code.
      </p>
      <p className="mono" style={{ fontSize: 30, letterSpacing: "0.15em", textAlign: "center", margin: "0 0 16px" }}>
        {household.invite_code}
      </p>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
        <div style={{ background: "white", padding: 14, border: "1px solid var(--line)" }}>
          <QRCodeSVG value={link} size={140} fgColor="#201f1d" bgColor="#ffffff" />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <button className="btn-outline" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }} onClick={() => copy(household.invite_code, "code")}>
          {copied === "code" ? <Check size={15} /> : <Copy size={15} />} {copied === "code" ? "Copied" : "Copy code"}
        </button>
        <button className="btn-primary" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }} onClick={() => copy(link, "link")}>
          {copied === "link" ? <Check size={15} /> : <Copy size={15} />} {copied === "link" ? "Copied" : "Copy invite link"}
        </button>
      </div>
    </div>
  );
}
