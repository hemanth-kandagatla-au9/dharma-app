import React, { useState } from "react";
import { ScrollText, NotebookPen, Users, LogOut, Bell, BellRing } from "lucide-react";
import { signOut } from "../lib/api";
import { remindersSupported, remindersEnabled, enableReminders, disableReminders } from "../lib/reminders";
import { IconButton, Toast } from "../components/ui.jsx";
import VowsTab from "../components/VowsTab.jsx";
import JournalTab from "../components/JournalTab.jsx";
import HouseholdScreen from "../components/HouseholdScreen.jsx";

const TABS = [
  { id: "vows", label: "Vows", icon: ScrollText },
  { id: "journal", label: "Journal", icon: NotebookPen },
  { id: "household", label: "Household", icon: Users },
];

export default function Home({ userId, profile, household, inviteCode, onHouseholdReady }) {
  const [tab, setTab] = useState("vows");
  const [toast, setToast] = useState(null);
  const [unkept, setUnkept] = useState(0); // vows not yet kept today
  const [remOn, setRemOn] = useState(remindersEnabled());
  const [remBusy, setRemBusy] = useState(false);

  async function toggleReminders() {
    setRemBusy(true);
    try {
      if (remOn) {
        disableReminders();
        setRemOn(false);
        setToast({ message: "Daily reminders turned off." });
      } else {
        await enableReminders();
        setRemOn(true);
        setToast({ message: "Reminders on — you'll get a daily nudge for unkept vows." });
      }
    } catch (e) {
      setToast({ message: e.message || String(e), tone: "danger" });
    } finally {
      setRemBusy(false);
    }
  }

  const badge = { vows: unkept, journal: 0, household: 0 };

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 88 }}>
      <header style={{ borderBottom: "1px solid var(--line)", padding: "18px 16px", textAlign: "center", position: "relative" }}>
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.3em", textTransform: "uppercase", color: "var(--ink-soft)" }}>
          {household ? household.name : profile.name}
        </p>
        <h1 className="display" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0" }}>Dharma</h1>
        {remindersSupported() && (
          <div style={{ position: "absolute", left: 10, top: 12 }}>
            <IconButton
              label={remOn ? "Reminders on — tap to turn off" : "Enable daily reminders"}
              active={remOn}
              disabled={remBusy}
              onClick={toggleReminders}
            >
              {remOn ? <BellRing size={18} /> : <Bell size={18} />}
            </IconButton>
          </div>
        )}
        <div style={{ position: "absolute", right: 10, top: 12 }}>
          <IconButton label="Sign out" onClick={signOut}>
            <LogOut size={18} />
          </IconButton>
        </div>
      </header>

      <main key={tab} className="reveal" style={{ maxWidth: 480, margin: "0 auto", padding: "20px 16px" }}>
        {tab === "vows" && (
          <VowsTab userId={userId} household={household} onToast={setToast} onUnkeptChange={setUnkept} />
        )}
        {tab === "journal" && <JournalTab userId={userId} household={household} onToast={setToast} />}
        {tab === "household" && (
          <HouseholdScreen userId={userId} household={household} initialCode={inviteCode} onHouseholdReady={onHouseholdReady} />
        )}
      </main>

      {toast && <Toast message={toast.message} tone={toast.tone} onDone={() => setToast(null)} />}

      <nav className="bottom-nav" aria-label="Primary">
        <div style={{ maxWidth: 480, margin: "0 auto", display: "grid", gridTemplateColumns: `repeat(${TABS.length},1fr)` }}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className="nav-btn"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              aria-label={badge[id] > 0 ? `${label}, ${badge[id]} to keep today` : label}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 0",
                background: "none", border: "none", color: tab === id ? "var(--turmeric)" : "#8a8783",
              }}
            >
              <span style={{ position: "relative" }}>
                <Icon size={18} strokeWidth={tab === id ? 2.2 : 1.6} />
                {badge[id] > 0 && <span className="count-badge" aria-hidden="true">{badge[id]}</span>}
              </span>
              <span className="mono" style={{ fontSize: 10 }}>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
