import React, { useState } from "react";
import { ScrollText, NotebookPen, Users, LogOut } from "lucide-react";
import { signOut } from "../lib/api";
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

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 88 }}>
      <header style={{ borderBottom: "1px solid var(--line)", padding: "18px 16px", textAlign: "center", position: "relative" }}>
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.3em", textTransform: "uppercase", color: "var(--ink-soft)" }}>
          {household ? household.name : profile.name}
        </p>
        <h1 className="display" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0" }}>Dharma</h1>
        <div style={{ position: "absolute", right: 10, top: 12 }}>
          <IconButton label="Sign out" onClick={signOut}>
            <LogOut size={18} />
          </IconButton>
        </div>
      </header>

      <main key={tab} className="reveal" style={{ maxWidth: 480, margin: "0 auto", padding: "20px 16px" }}>
        {tab === "vows" && <VowsTab userId={userId} household={household} onToast={setToast} />}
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
              aria-label={label}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 0",
                background: "none", border: "none", color: tab === id ? "var(--turmeric)" : "#8a8783",
              }}
            >
              <Icon size={18} strokeWidth={tab === id ? 2.2 : 1.6} />
              <span className="mono" style={{ fontSize: 10 }}>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
