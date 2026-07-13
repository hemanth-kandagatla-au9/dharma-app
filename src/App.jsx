import React, { useEffect, useState } from "react";
import { onAuthChange, getSession, getProfile, getMyHouseholds } from "./lib/api";
import AuthScreen from "./pages/AuthScreen.jsx";
import ProfileSetup from "./pages/ProfileSetup.jsx";
import Home from "./pages/Home.jsx";

function getInviteCodeFromUrl() {
  return new URLSearchParams(window.location.search).get("code");
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileChecked, setProfileChecked] = useState(false);
  const [fatalError, setFatalError] = useState("");
  const [inviteCode] = useState(getInviteCodeFromUrl);

  useEffect(() => {
    getSession()
      .then(async (s) => {
        setSession(s);
        if (s) await loadProfile(s.user.id);
        setLoading(false);
      })
      .catch((e) => {
        setFatalError(e.message || String(e));
        setLoading(false);
      });
    const { data: sub } = onAuthChange(async (s) => {
      setSession(s);
      if (s) await loadProfile(s.user.id).catch((e) => setFatalError(e.message || String(e)));
      else {
        setProfile(null);
        setProfileChecked(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function loadProfile(userId) {
    const p = await getProfile(userId);
    setProfile(p);
    setProfileChecked(true);
  }

  if (fatalError) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ maxWidth: 420 }}>
          <p className="display" style={{ fontSize: 18, color: "var(--sindoor)", marginBottom: 8 }}>Something went wrong</p>
          <p className="mono" style={{ fontSize: 12, color: "var(--ink-soft)", wordBreak: "break-word" }}>{fatalError}</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p className="display" style={{ fontStyle: "italic", color: "var(--sindoor)", fontSize: 20 }}>
          Opening the charter…
        </p>
      </div>
    );
  }

  if (!session) return <AuthScreen />;
  if (!profileChecked) return null;
  if (!profile || !profile.name) return <ProfileSetup userId={session.user.id} onDone={() => loadProfile(session.user.id)} />;

  return <HouseholdLoader userId={session.user.id} profile={profile} inviteCode={inviteCode} />;
}

// Household is optional: personal Dharma works regardless. This
// just loads whichever household (if any) the user already belongs to, so
// Home can render immediately without gating on it.
function HouseholdLoader({ userId, profile, inviteCode }) {
  const [household, setHousehold] = useState(undefined); // undefined = loading, null = none
  const [error, setError] = useState("");

  useEffect(() => {
    getMyHouseholds(userId)
      .then((hs) => setHousehold(hs[0] || null))
      .catch((e) => setError(e.message || String(e)));
  }, [userId]);

  if (error) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ maxWidth: 420 }}>
          <p className="display" style={{ fontSize: 18, color: "var(--sindoor)", marginBottom: 8 }}>Couldn't load your household</p>
          <p className="mono" style={{ fontSize: 12, color: "var(--ink-soft)", wordBreak: "break-word" }}>{error}</p>
        </div>
      </div>
    );
  }

  if (household === undefined) return null;

  return (
    <Home
      userId={userId}
      profile={profile}
      household={household}
      inviteCode={inviteCode}
      onHouseholdReady={(h) => setHousehold(h)}
    />
  );
}
