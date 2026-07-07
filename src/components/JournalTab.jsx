import React, { useEffect, useState } from "react";
import { getPracticeReflections } from "../lib/api";
import { EmptyState, formatDate } from "./Shared.jsx";

export default function JournalTab({ userId }) {
  const [reflections, setReflections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPracticeReflections(userId).then((r) => {
      setReflections(r);
      setLoading(false);
    });
  }, [userId]);

  if (loading) return null;

  if (reflections.length === 0) {
    return <EmptyState title="No reflections yet" body="When a practice lapses, you'll be invited to reflect here. This is a record of return, not of shame." />;
  }

  return (
    <div>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Journal</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "4px 0 20px" }}>
        A record of lapses and the return that followed. Dharma keeps no journal — only Practice does.
      </p>
      {reflections.map((r) => (
        <div key={r.id} style={{ padding: "14px 0", borderBottom: "1px solid var(--paper-dim)" }}>
          <p className="mono" style={{ fontSize: 10, textTransform: "uppercase", color: "var(--sindoor)" }}>
            {r.practice_checkins?.practices?.title} · {formatDate(r.practice_checkins?.date)}
            {r.practice_checkins?.status === "grace" ? " · Grace" : ""}
          </p>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", marginTop: 4 }}>"{r.note}"</p>
        </div>
      ))}
    </div>
  );
}
