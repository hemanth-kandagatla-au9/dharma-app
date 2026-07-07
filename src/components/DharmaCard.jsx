import React from "react";
import { TagPills, formatDate } from "./Shared.jsx";

export default function DharmaCard({ dharma, className = "" }) {
  return (
    <div className={`inscription ${className}`}>
      <h3 className="display inscription-title">{dharma.title}</h3>
      <div className="inscription-rule" />
      {dharma.description && <p className="inscription-desc">{dharma.description}</p>}
      <TagPills tags={dharma.tags} />
      {dharma.space === "shared" && (
        <p className="mono" style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Proposed by {dharma.creatorName || "a member"} · {formatDate(dharma.created_at)}
        </p>
      )}
    </div>
  );
}
