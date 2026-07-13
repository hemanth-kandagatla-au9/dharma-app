import React, { useEffect, useState } from "react";
import { getDharmaReflections } from "../lib/api";
import { formatDate } from "./Shared.jsx";
import { EmptyState, Skeleton, Alert } from "./ui.jsx";

export default function JournalTab({ userId }) {
  const [reflections, setReflections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    getDharmaReflections(userId)
      .then((r) => {
        setReflections(r);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message || String(e));
        setLoading(false);
      });
  }, [userId]);

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true">
        <Skeleton height={24} width="30%" />
        <Skeleton height={48} />
        <Skeleton height={48} />
        <Skeleton height={48} width="80%" />
      </div>
    );
  }
  if (error) return <Alert>Couldn't load the journal: {error}</Alert>;

  if (reflections.length === 0) {
    return <EmptyState title="No reflections yet" body="When a dharma lapses or Grace is used, you'll be invited to reflect here. This is a record of return, not of shame." />;
  }

  return (
    <div>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 500 }}>Journal</h2>
      <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", margin: "4px 0 20px" }}>
        A record of lapses and the return that followed.
      </p>
      {reflections.map((r) => (
        <div key={r.id} style={{ padding: "14px 0", borderBottom: "1px solid var(--paper-dim)" }}>
          <p className="mono" style={{ fontSize: 10, textTransform: "uppercase", color: "var(--sindoor)" }}>
            {r.dharma_checkins?.dharmas?.title} · {formatDate(r.dharma_checkins?.date)}
            {r.dharma_checkins?.status === "grace" ? " · Grace" : ""}
          </p>
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontStyle: "italic", marginTop: 4 }}>"{r.note}"</p>
        </div>
      ))}
    </div>
  );
}
