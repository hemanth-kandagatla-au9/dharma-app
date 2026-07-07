import React, { useState } from "react";
import { upsertProfile } from "../lib/api";

export default function ProfileSetup({ userId, onDone }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    await upsertProfile(userId, name.trim());
    setBusy(false);
    onDone();
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div className="reveal" style={{ maxWidth: 380, width: "100%", textAlign: "center" }}>
        <p className="label" style={{ marginBottom: 12 }}>One more thing</p>
        <h1 className="display" style={{ fontSize: 30, fontWeight: 500 }}>What should we call you?</h1>
        <input
          className="input"
          style={{ marginTop: 20, textAlign: "center", fontFamily: "'Fraunces', serif", fontSize: 18 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder="Your name"
          autoFocus
        />
        <button className="btn-primary" style={{ width: "100%", marginTop: 16 }} disabled={busy} onClick={save}>
          Continue
        </button>
      </div>
    </div>
  );
}
