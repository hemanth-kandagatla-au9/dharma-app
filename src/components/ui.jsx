import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/* ============================================================
   UI PRIMITIVES — every screen composes these instead of
   hand-rolling markup. Styles come from the token layer in
   styles.css; components here add behavior and accessibility.
   ============================================================ */

/** Accessible modal: Escape closes, backdrop click closes, Tab is trapped
 *  inside the dialog, body scroll locks, focus moves in. `accent` colors
 *  the top rule. */
export function Modal({ title, subtitle, onClose, accent = "var(--sindoor)", wide = false, children }) {
  const sheetRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        onClose?.();
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === sheetRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  // Rendered in a portal on <body> so the fixed overlay is positioned against
  // the viewport — never trapped inside an animated/transformed ancestor
  // (e.g. the .reveal <main>), which would clip it and break scrolling.
  return createPortal(
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div
        ref={sheetRef}
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        tabIndex={-1}
        style={{ borderTopColor: accent, ...(wide ? { maxWidth: 560 } : {}) }}
      >
        <div className="modal-head">
          <h3 className="display" style={{ fontSize: 20, fontWeight: 500, margin: 0 }}>{title}</h3>
          <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
        </div>
        {subtitle && <div style={{ marginBottom: 18 }}>{subtitle}</div>}
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Icon-only button with a real hover target and mandatory aria-label. */
export function IconButton({ label, onClick, disabled, active, style, children }) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      style={{ color: active ? "var(--turmeric)" : undefined, ...style }}
    >
      {children}
    </button>
  );
}

const STATUS_TONES = {
  ACTIVE: { tone: "ok", label: "Active" },
  DRAFT: { tone: "muted", label: "Draft" },
  PROPOSED: { tone: "warn", label: "Proposed" },
  UNDER_REVIEW: { tone: "danger", label: "Under review" },
  APPROVED_PENDING: { tone: "warn", label: "Approved" },
  SUSPENDED: { tone: "muted", label: "Suspended" },
  RETIRED: { tone: "muted", label: "Retired" },
  ARCHIVED: { tone: "muted", label: "Archived" },
};

export function Badge({ tone = "muted", children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

/** Dharma lifecycle status → consistent colored badge. */
export function StatusBadge({ status, hideActive = false }) {
  if (!status || (hideActive && status === "ACTIVE")) return null;
  const { tone, label } = STATUS_TONES[status] || { tone: "muted", label: status };
  return <Badge tone={tone}>{label}</Badge>;
}

/** The mono uppercase section heading used across every screen. */
export function SectionLabel({ accent = false, children, style }) {
  return <p className={`section-label${accent ? " section-label-accent" : ""}`} style={style}>{children}</p>;
}

export function Skeleton({ height = 16, width = "100%", style }) {
  return <div className="skeleton" aria-hidden="true" style={{ height, width, ...style }} />;
}

/** Placeholder for a card-shaped region while its data loads. */
export function SkeletonCard({ lines = 2 }) {
  return (
    <div className="inscription" aria-hidden="true" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Skeleton height={18} width="60%" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} height={12} width={i === lines - 1 ? "40%" : "90%"} />
      ))}
    </div>
  );
}

export function EmptyState({ title, body }) {
  return (
    <div style={{ textAlign: "center", padding: "36px 20px", maxWidth: 460, margin: "0 auto" }}>
      <p className="display" style={{ fontSize: 20, fontWeight: 600, fontStyle: "italic", color: "var(--sindoor)", marginBottom: 8 }}>{title}</p>
      <p style={{ fontSize: 14, color: "var(--ink)", margin: 0, lineHeight: 1.6 }}>{body}</p>
    </div>
  );
}

export function Alert({ tone = "danger", children, style }) {
  return <div className={`alert alert-${tone}`} role={tone === "danger" ? "alert" : "status"} style={style}>{children}</div>;
}

/** Styled destructive-action confirmation — replaces window.confirm. */
export function ConfirmDialog({ title = "Are you sure?", body, confirmLabel = "Delete", onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel}>
      {body && <p style={{ fontSize: 14, color: "var(--ink-soft)", marginBottom: 20 }}>{body}</p>}
      <div style={{ display: "flex", gap: 10 }}>
        <button className="btn-outline" style={{ flex: 1 }} onClick={onCancel}>Cancel</button>
        <button
          className="btn-primary"
          style={{ flex: 1, background: "var(--sindoor)", borderColor: "var(--sindoor)" }}
          onClick={onConfirm}
          autoFocus
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/** Transient bottom toast. Render conditionally; auto-dismiss is the caller's
 *  choice (pass onDone with a timeout, or keep it until replaced). */
export function Toast({ message, tone = "default", onDone, duration = 3500 }) {
  useEffect(() => {
    if (!onDone) return;
    const t = setTimeout(onDone, duration);
    return () => clearTimeout(t);
  }, [message, onDone, duration]);
  if (!message) return null;
  return (
    <div className={`toast${tone === "danger" ? " toast-danger" : ""}`} role="status">
      {message}
    </div>
  );
}
