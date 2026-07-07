import React, { useState } from "react";
import { signIn, signUp, signInWithGoogle, signInWithMagicLink } from "../lib/api";

export default function AuthScreen() {
  const [mode, setMode] = useState("signin"); // signin | signup
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [magicSent, setMagicSent] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "signup") {
        await signUp(email, password, name);
        setCheckEmail(true);
      } else {
        await signIn(email, password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitMagicLink() {
    if (!email.trim()) {
      setError("Enter your email first.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await signInWithMagicLink(email.trim());
      setMagicSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (checkEmail) {
    return (
      <Centered>
        <p className="label" style={{ marginBottom: 12 }}>Almost there</p>
        <h1 className="display" style={{ fontSize: 28, fontWeight: 500 }}>Check your email</h1>
        <p style={{ color: "var(--ink-soft)", fontSize: 15, marginTop: 10 }}>
          We sent a confirmation link to <strong>{email}</strong>. Open it, then come back and sign in.
        </p>
        <button className="btn-outline" style={{ marginTop: 24, width: "100%" }} onClick={() => setCheckEmail(false)}>
          Back to sign in
        </button>
      </Centered>
    );
  }

  if (magicSent) {
    return (
      <Centered>
        <p className="label" style={{ marginBottom: 12 }}>Almost there</p>
        <h1 className="display" style={{ fontSize: 28, fontWeight: 500 }}>Check your email</h1>
        <p style={{ color: "var(--ink-soft)", fontSize: 15, marginTop: 10 }}>
          We sent a sign-in link to <strong>{email}</strong>. Open it on this device to continue.
        </p>
        <button className="btn-outline" style={{ marginTop: 24, width: "100%" }} onClick={() => setMagicSent(false)}>
          Back to sign in
        </button>
      </Centered>
    );
  }

  return (
    <Centered>
      <p className="label" style={{ marginBottom: 12 }}>{mode === "signup" ? "Begin" : "Welcome back"}</p>
      <h1 className="display" style={{ fontSize: 34, fontWeight: 500, lineHeight: 1 }}>
        Dharma <em style={{ color: "var(--sindoor)" }}>Charter</em>
      </h1>
      <p style={{ color: "var(--ink-soft)", fontSize: 15, fontStyle: "italic", margin: "12px 0 28px" }}>
        Vows you write once. Practices you keep daily.
      </p>

      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {mode === "signup" && (
          <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required />
        )}
        <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        {error && <p style={{ color: "var(--sindoor)", fontSize: 13 }}>{error}</p>}
        <button className="btn-primary" disabled={busy} type="submit">
          {mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>

      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "20px 0" }}>
        <div style={{ flex: 1, height: 1, background: "var(--line)" }} />
        <span className="mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>OR</span>
        <div style={{ flex: 1, height: 1, background: "var(--line)" }} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <button className="btn-outline" onClick={signInWithGoogle}>
          Continue with Google
        </button>
        <button className="btn-outline" disabled={busy} onClick={submitMagicLink}>
          Email me a sign-in link
        </button>
      </div>

      <p style={{ textAlign: "center", marginTop: 24, fontSize: 14, color: "var(--ink-soft)" }}>
        {mode === "signup" ? "Already have an account?" : "New here?"}{" "}
        <button
          className="mono"
          style={{ background: "none", border: "none", color: "var(--sindoor)", textDecoration: "underline", padding: 0 }}
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
        >
          {mode === "signup" ? "Sign in" : "Create one"}
        </button>
      </p>
    </Centered>
  );
}

function Centered({ children }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
      <div className="reveal" style={{ maxWidth: 380, width: "100%" }}>{children}</div>
    </div>
  );
}
