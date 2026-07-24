# CLAUDE.md — Dharma

## What this app is

**Dharma** is a simple vow tracker for one person or a small household (e.g. a
couple). One core idea:

- **Vow** — a commitment you keep day by day. It has a title, an optional note,
  an optional category (free text), and a **cadence** (daily, or N times per
  week). Vows are **freely editable and deletable** — no immutability, no
  versioning. A vow is either `ACTIVE` (tracked) or `ARCHIVED` (kept for the
  record, not tracked).
- **Tracking** — one check-in per day (`status: "done"`). Streaks are computed
  client-side; a missed day just resets the current streak. A 108-bead *mala*
  visualizes the streak. "Undo" deletes today's check-in.
- **Personal vs shared** — personal vows belong to one user; shared vows belong
  to a household and every member keeps their own streak. Shared vows activate
  immediately — **there is no ratification/approval workflow**.

Supporting concepts: **households** (invite-code + QR join) and a **journal**
(free-text reflections, optionally linked to a vow).

> This app was deliberately simplified from an earlier, far more complex version
> (a 10-step creation wizard, a 5-stage shared-vow ratification workflow, an
> immutable/amend/retire lifecycle, scenario stress-tests with AI, a tiered
> violation-consequence engine, review-cadence auto-flips, mala celebrations, and
> push digests). **Do not reintroduce any of that.** Keep it simple.

## Stack

```
Framework:  React 18 (JSX, no TypeScript)
Bundler:    Vite 5 (env vars need VITE_ prefix; .env has VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
Backend/DB: Supabase (Postgres + Auth + RLS), via @supabase/supabase-js v2
UI:         lucide-react icons, custom components, styles.css design tokens
PWA:        vite-plugin-pwa (installable shell)
QR:         qrcode.react (household invites)
Tests:      none yet
```

## File map

- `schema.sql` — full schema for a **fresh** install (still contains the old
  lifecycle machinery; harmless but unused by the app).
- `migration_simplify.sql` — **the current migration.** Idempotent; relaxes the
  DB so vows are created directly as ACTIVE, editable, and deletable, drops the
  violation trigger, and adds `dharmas.cadence` + `dharma_reflections.dharma_id`.
  Older `migration_*.sql` files are historical.
- `src/lib/api.js` — ALL Supabase access. Vows CRUD is direct table access
  (no RPCs); check-ins upsert/delete; reflections CRUD.
- `src/pages/Home.jsx` — 3-tab bottom nav: **Vows / Journal / Household**.
- `src/components/VowsTab.jsx` — vow list, grouped by category; "New vow" button.
- `src/components/VowCard.jsx` — streak + mala + "Kept today" / "Undo".
- `src/components/VowForm.jsx` — single-screen create/edit form (no wizard).
- `src/components/VowDetail.jsx` — view; edit / archive / delete; recent check-ins.
- `src/components/JournalTab.jsx` — reflections list + composer.
- `src/components/HouseholdScreen.jsx` — create/join household, members, invite QR.
- `src/components/Mala.jsx`, `Shared.jsx` (streak math + date helpers), `ui.jsx`
  (Modal, IconButton, Alert, Toast, EmptyState, Skeleton, ConfirmDialog …).
- `src/pages/AuthScreen.jsx`, `ProfileSetup.jsx`, `src/App.jsx` (session/profile/
  household bootstrap with visible error states).

## Conventions

- All DB access via `src/lib/api.js`; components never call `supabase` directly.
- Vow `status` is `ACTIVE` or `ARCHIVED` only. Check-in `status` is `"done"`.
- Cadence: `{ type: "daily" }` or `{ type: "weekly", target: <int> }`.
- Every screen has a loading (skeleton) state, an error state (`Alert`), and an
  `EmptyState`; no `alert()` — use `Toast`.
- Keep the design system in `styles.css` (warm-paper "inscription" identity,
  status colors via tokens). Don't hardcode a value a token already covers.

## RLS (after `migration_simplify.sql`)

- `dharmas`: owners fully CRUD their personal vows; household members create/edit
  shared vows and their creator deletes them.
- `dharma_checkins`: users insert/update/delete their own check-ins on ACTIVE vows.
- `dharma_reflections`: users fully CRUD their own reflections.
