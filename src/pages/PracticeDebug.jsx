import React from "react";
import PracticeTab from "../components/PracticeTab.jsx";

const debugList = {
  personal: [
    {
      id: "practice-1",
      title: "Morning sitting",
      goal_type: "daily",
      mala_length: 21,
      status: "active",
      created_at: "2026-07-01T00:00:00.000Z",
      tags: [{ id: "t1", name: "Meditation" }],
    },
    {
      id: "practice-2",
      title: "Evening gratitude",
      goal_type: "daily",
      mala_length: 21,
      status: "active",
      created_at: "2026-07-03T00:00:00.000Z",
      tags: [{ id: "t2", name: "Reflection" }],
    },
    {
      id: "practice-3",
      title: "Read a passage",
      goal_type: "weekly_target",
      weekly_target_count: 3,
      mala_length: 21,
      status: "paused",
      created_at: "2026-06-15T00:00:00.000Z",
      tags: [{ id: "t3", name: "Study" }],
    },
    {
      id: "practice-4",
      title: "Walk outside",
      goal_type: "daily",
      mala_length: 21,
      status: "retired",
      created_at: "2026-05-20T00:00:00.000Z",
      tags: [{ id: "t4", name: "Movement" }],
    },
    {
      id: "practice-5",
      title: "Practice silence",
      goal_type: "daily",
      mala_length: 21,
      status: "active",
      created_at: "2026-07-05T00:00:00.000Z",
      tags: [{ id: "t5", name: "Presence" }],
    },
  ],
  shared: [],
};

const debugQuote = {
  text: "Reason and reflection are the true nourishment for the spirit.",
  source: "— Seneca",
  reference: "Letters from a Stoic",
};

export default function PracticeDebug() {
  return (
    <div style={{ minHeight: "100vh", padding: "20px 16px", maxWidth: 480, margin: "0 auto" }}>
      <PracticeTab userId="debug" household={null} debugList={debugList} debugQuote={debugQuote} />
    </div>
  );
}
