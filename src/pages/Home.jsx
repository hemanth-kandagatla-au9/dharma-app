import React, { useState } from "react";
import { Flame, ScrollText, Users, NotebookPen, LogOut } from "lucide-react";
import { signOut } from "../lib/api";
import PracticeTab from "../components/PracticeTab.jsx";
import DharmaTab from "../components/DharmaTab.jsx";
import HouseholdScreen from "../components/HouseholdScreen.jsx";
import JournalTab from "../components/JournalTab.jsx";

export default function Home({ userId, profile, household, inviteCode, onHouseholdReady }) {
  const [tab, setTab] = useState("practice");

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 88 }}>
      <div style={{ borderBottom: "1px solid var(--line)", padding: "18px 16px", textAlign: "center", position: "relative" }}>
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.3em", textTransform: "uppercase", color: "var(--ink-soft)" }}>
          {household ? household.name : profile.name}
        </p>
        <h1 className="display" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0" }}>Dharma Charter</h1>
        <button onClick={signOut} style={{ position: "absolute", right: 14, top: 18, background: "none", border: "none", color: "var(--ink-soft)" }}>
          <LogOut size={18} />
        </button>
      </div>

      <main key={tab} className="reveal" style={{ maxWidth: 480, margin: "0 auto", padding: "20px 16px" }}>
        {tab === "practice" && <PracticeTab userId={userId} household={household} />}
        {tab === "dharma" && <DharmaTab userId={userId} household={household} />}
        {tab === "household" && (
          <HouseholdScreen userId={userId} household={household} initialCode={inviteCode} onHouseholdReady={onHouseholdReady} />
        )}
        {tab === "journal" && <JournalTab userId={userId} />}
      </main>

      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "var(--ink)", borderTop: "1px solid #3a3835" }}>
        <div style={{ maxWidth: 480, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4,1fr)" }}>
          {[
            { id: "practice", label: "Practice", icon: Flame },
            { id: "dharma", label: "Dharma", icon: ScrollText },
            { id: "household", label: "Household", icon: Users },
            { id: "journal", label: "Journal", icon: NotebookPen },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className="nav-btn"
              onClick={() => setTab(id)}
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
