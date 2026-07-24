import React, { useEffect, useState } from "react";
import { Copy, Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { getHouseholdMembers, createHousehold, joinHousehold } from "../lib/api";
import { formatDate } from "./Shared.jsx";
import { Skeleton } from "./ui.jsx";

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

  async function handleCreate() {
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      onReady(await createHousehold(userId, name.trim()));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  async function handleJoin() {
    if (!code.trim()) return;
    setBusy(true);
    setError("");
    try {
      onReady(await joinHousehold(userId, code.trim()));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  if (mode === "create") {
    return (
      <div>
        <h2 className="display" style={{ fontSize: 24, fontWeight: 500, marginBottom: 16 }}>Name your household</h2>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Sharma Household" style={{ marginBottom: 12 }} autoFocus />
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
        <input className="input mono" style={{ textTransform: "uppercase", marginBottom: 12 }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC123" autoFocus />
        {error && <p style={{ color: "var(--sindoor)", fontSize: 13, marginBottom: 8 }}>{error}</p>}
        <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={handleJoin}>Join</button>
        <BackLink onClick={() => setMode("choose")} />
      </div>
    );
  }

  return (
    <div>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 500, marginBottom: 8 }}>Share your vows</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>
        Your own vows work fine without a household. Create or join one when you want to keep shared vows with someone.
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

function HouseholdDetail({ household }) {
  const [members, setMembers] = useState([]);
  const [copied, setCopied] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHouseholdMembers(household.id)
      .then((m) => { setMembers(m); setLoading(false); })
      .catch(() => setLoading(false));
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

      <p className="label" style={{ marginBottom: 10 }}>Members</p>
      <div style={{ marginBottom: 24 }}>
        {members.map((m) => (
          <div key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--paper-dim)" }}>
            <span className="display">{m.name || "Unnamed"}</span>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>Joined {formatDate(m.joined_at)}</span>
          </div>
        ))}
      </div>

      <p className="label" style={{ marginBottom: 10 }}>Invite someone</p>
      <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>
        They'll need their own account first, then they can enter this code or open the link.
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
