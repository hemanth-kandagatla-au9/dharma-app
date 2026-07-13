import React, { useEffect, useState } from "react";
import { ScrollText, Users, NotebookPen, LogOut, LayoutDashboard, CircleHelp, Bell, BellRing } from "lucide-react";
import { signOut, checkDueReviews, getPersonalDharmas, getSharedDharmas } from "../lib/api";
import { isPushSupported, isPushEnabled, enablePush, disablePush } from "../lib/push";
import { IconButton, Toast } from "../components/ui.jsx";
import DharmaTab from "../components/DharmaTab.jsx";
import HouseholdScreen from "../components/HouseholdScreen.jsx";
import JournalTab from "../components/JournalTab.jsx";
import Dashboard from "./Dashboard.jsx";
import UserManual from "./UserManual.jsx";

export default function Home({ userId, profile, household, inviteCode, onHouseholdReady }) {
  const [tab, setTab] = useState("dharma");
  const [showManual, setShowManual] = useState(false);
  const [pushOn, setPushOn] = useState(isPushEnabled());
  const [pushBusy, setPushBusy] = useState(false);
  const [badges, setBadges] = useState({ dharma: 0, household: 0 });
  const [toast, setToast] = useState(null); // { message, tone }

  // On app open: fire any due review-cadences, then compute attention badges
  // (vows under review → Dharma tab; proposals awaiting you → Household tab).
  useEffect(() => {
    (async () => {
      try {
        await checkDueReviews(userId).catch(() => {});
        const [personal, shared] = await Promise.all([
          getPersonalDharmas(userId),
          household ? getSharedDharmas(household.id) : Promise.resolve([]),
        ]);
        const underReview = [...personal, ...shared].filter((d) => d.status === "UNDER_REVIEW").length;
        const awaitingYou = shared.filter((d) => d.status === "PROPOSED" && d.created_by !== userId).length;
        setBadges({ dharma: underReview, household: awaitingYou });
      } catch {
        /* badges are best-effort */
      }
    })();
  }, [userId, household?.id, tab]);

  async function togglePush() {
    setPushBusy(true);
    try {
      if (pushOn) {
        await disablePush(userId);
        setPushOn(false);
        setToast({ message: "Reminders turned off on this device." });
      } else {
        await enablePush(userId);
        setPushOn(true);
        setToast({ message: "Reminders enabled — you'll get a daily digest here." });
      }
    } catch (e) {
      setToast({ message: e.message || String(e), tone: "danger" });
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 88 }}>
      <div style={{ borderBottom: "1px solid var(--line)", padding: "18px 16px", textAlign: "center", position: "relative" }}>
        <p className="mono" style={{ fontSize: 10, letterSpacing: "0.3em", textTransform: "uppercase", color: "var(--ink-soft)" }}>
          {household ? household.name : profile.name}
        </p>
        <h1 className="display" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0" }}>Dharma Charter</h1>
        <div style={{ position: "absolute", left: 10, top: 12, display: "flex", gap: 2 }}>
          <IconButton label="How this app works" onClick={() => setShowManual(true)}>
            <CircleHelp size={18} />
          </IconButton>
          {isPushSupported() && (
            <IconButton
              label={pushOn ? "Reminders on — tap to turn off" : "Enable reminders on this device"}
              disabled={pushBusy}
              active={pushOn}
              onClick={togglePush}
            >
              {pushOn ? <BellRing size={18} /> : <Bell size={18} />}
            </IconButton>
          )}
        </div>
        <div style={{ position: "absolute", right: 10, top: 12 }}>
          <IconButton label="Sign out" onClick={signOut}>
            <LogOut size={18} />
          </IconButton>
        </div>
      </div>

      {showManual && <UserManual onClose={() => setShowManual(false)} />}

      <main key={tab} className="reveal" style={{ maxWidth: 480, margin: "0 auto", padding: "20px 16px" }}>
        {tab === "dharma" && <DharmaTab userId={userId} household={household} onOpenManual={() => setShowManual(true)} />}
        {tab === "household" && (
          <HouseholdScreen userId={userId} household={household} initialCode={inviteCode} onHouseholdReady={onHouseholdReady} />
        )}
        {tab === "journal" && <JournalTab userId={userId} />}
        {tab === "dashboard" && <Dashboard userId={userId} household={household} />}
      </main>

      {toast && <Toast message={toast.message} tone={toast.tone} onDone={() => setToast(null)} />}

      <nav className="bottom-nav" aria-label="Primary">
        <div style={{ maxWidth: 480, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4,1fr)" }}>
          {[
            { id: "dharma", label: "Dharma", icon: ScrollText, badge: badges.dharma },
            { id: "household", label: "Household", icon: Users, badge: badges.household },
            { id: "journal", label: "Journal", icon: NotebookPen, badge: 0 },
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, badge: 0 },
          ].map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              className="nav-btn"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              aria-label={badge > 0 ? `${label}, ${badge} needing attention` : label}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 0",
                background: "none", border: "none", color: tab === id ? "var(--turmeric)" : "#8a8783",
                position: "relative",
              }}
            >
              <span style={{ position: "relative" }}>
                <Icon size={18} strokeWidth={tab === id ? 2.2 : 1.6} />
                {badge > 0 && <span className="count-badge" aria-hidden="true">{badge}</span>}
              </span>
              <span className="mono" style={{ fontSize: 10 }}>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
