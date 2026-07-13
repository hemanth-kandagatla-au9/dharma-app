# CLAUDE.md — Dharma Charter

## What this app is

**Dharma Charter** is a personal/household vow app for a two-adult household (a couple). Its single core concept:

- **Dharma** — a written vow. Immutable once active: no edits, no deletes, ever. It can only be *reviewed*, *amended* (which creates a new version and archives the old one), or *retired* (with a mandatory reason). Personal dharmas belong to one person and **activate immediately — no approval needed**; shared dharmas belong to the household and require ratification by every member before they activate.
- **Tracking lives on the dharma itself** (the earlier separate "Practice" concept was removed): daily (or weekly-frequency) check-ins (`done` / `lapsed` / `grace`), mala-bead streak visuals (108-bead cycle), Grace (one pre-approved pass per rolling 30-day window, only if the dharma's exceptions include a grace entry), and automatic violation detection with tiered consequences.

Supporting concepts: **households** (invite-code + QR join), **tags** (grouping), **journal** (reflections written when a check-in is a lapse or grace), **dashboard** (streaks, violation trend, needs-attention, pending ratifications).

## Stack

```
Framework:     React 18 (JSX, no TypeScript)
Bundler:       Vite 5 (env vars need the VITE_ prefix — .env has VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
Backend/DB:    Supabase (Postgres + Auth + RLS), via @supabase/supabase-js v2
UI:            lucide-react icons, custom components, styles.css custom properties (--sindoor, --turmeric, --ink, --paper)
PWA:           vite-plugin-pwa
QR:            qrcode.react
Tests:         none yet (deliberately deferred)
```

## File map

- `schema.sql` — canonical full schema for a **fresh** install
- `migration_dharma_lifecycle.sql` — idempotent migration #1 (lifecycle, wizard fields, ratification workflow) — already applied to the live DB
- `migration_remove_practice.sql` — idempotent migration #2 (dharma_checkins/dharma_reflections, re-pointed violation trigger, **drops the old practice tables**) — run in Supabase SQL Editor
- `migration_drafts.sql` — idempotent migration #3: creators may DELETE their own DRAFT dharmas (powers the Discard action; inscribed dharmas still have no delete path)
- `migration_recommit.sql` — idempotent migration #4: `advance_dharma_status` bumps `next_review_at` one interval forward on UNDER_REVIEW → ACTIVE (the "Recommit — keep it as written" review outcome; without the bump the cadence check would immediately re-flag it)
- `migration_push.sql` — idempotent migration #5: `push_subscriptions` table (per-device Web Push subscriptions, RLS self-managed) + `check_all_due_reviews()` (service-role-only bulk review flip for the scheduled sender)
- `public/push-sw.js` — push + notificationclick handlers, merged into the generated service worker via `workbox.importScripts` in vite.config.js
- `src/lib/push.js` — enable/disable Web Push per device (VAPID public key in `VITE_VAPID_PUBLIC_KEY`; private key lives only in Supabase secrets)
- `supabase/functions/send-reminders/index.ts` — daily Edge Function: flips due reviews for all users, then sends one digest push per subscribed device (reviews due + proposals awaiting ratification); prunes dead subscriptions. Scheduled via pg_cron + pg_net (setup SQL in the file header)
- `src/App.jsx` — session/profile/household bootstrapping, with visible error screens (never render blank on a failed query)
- `src/supabaseClient.js` — Supabase client
- `src/lib/api.js` — ALL Supabase access goes through here; components never call `supabase` directly
- `src/lib/scenarioBank.js` — static stress-test scenarios per category + generic fallback for custom categories
- `src/lib/aiScenarios.js` — optional AI-tailored scenarios via Google Gemini free tier (`VITE_GEMINI_API_KEY`; raw fetch, not a Claude/Anthropic integration — chosen because the user required a free provider). Falls back to the static bank when unconfigured or on failure. Key is client-side by design (personal app); move behind a Supabase Edge Function if ever deployed publicly.
- `src/components/DharmaWizard/DharmaWizard.jsx` — gated multi-phase dharma creation wizard (see below)
- `src/components/DharmaCard.jsx` — vow inscription + tracking (mala, kept/lapsed buttons, gap resolution); title click opens history
- `src/components/ResolveDharmaDayModal.jsx` — resolve a missed day / report a lapse / use Grace
- `src/components/RatificationPanel.jsx` — 5-stage shared-dharma ratification UI
- `src/components/DharmaTab.jsx` — daily quote + dharma list (grouped by tag, status badges, archived section)
- `src/pages/DharmaHistory.jsx` — versions, scenario trail, ratification trail, consequence history + amend/retire actions
- `src/pages/Dashboard.jsx` — streaks, violation trend, needs-attention, pending ratifications; calls `checkDueReviews` on load (on-demand review-cadence firing — no pg_cron)
- `src/pages/Home.jsx` — 4-tab bottom nav: Dharma / Household / Journal / Dashboard (Dharma is default); help icon (top-left) opens the manual
- `src/pages/UserManual.jsx` — in-app user manual: every workflow explained with one worked example (the ₹5,000/24h finance vow) threaded through
- `src/components/JournalTab.jsx`, `HouseholdScreen.jsx`, `TagManager.jsx`, `TagPicker.jsx`, `Mala.jsx`, `Shared.jsx` (streak math, date helpers, shared UI bits)

## Dharma lifecycle (the core state machine)

Statuses: `DRAFT → PROPOSED → UNDER_REVIEW / APPROVED_PENDING → ACTIVE → SUSPENDED / RETIRED / ARCHIVED`

- **Personal dharma**: wizard completes → `DRAFT → ACTIVE` directly. **No approval from anyone else — ratification is only for shared dharmas.**
- **Shared dharma**: wizard completes → `DRAFT → PROPOSED` → 5-stage ratification (below) → `ACTIVE`.
- All transitions go through the security-definer RPC `advance_dharma_status` — never a raw `update`. It enforces the Final Declaration gates at the DB level: measurability_type, violation_condition, all 4 severity tiers, and a review cadence are required before activation.
- `RETIRED`/`ARCHIVED` only via `retire_dharma(reason)` (reason mandatory) and `amend_dharma` (new versioned DRAFT via `parent_dharma_id`, old row archived). No delete path anywhere.
- RLS: dharma rows are insertable only as `DRAFT`; updatable by their creator only *while* `DRAFT`. Once status leaves DRAFT the row freezes at the DB level (Proposal Lock).
- Drafts: unfinished drafts show in a "Unfinished drafts" section (own drafts only) with Resume (wizard rehydrates every phase, including saved scenario answers) and Discard (DRAFT-only delete). Amendment drops the new versioned draft straight back into the wizard.

## The wizard (DharmaWizard)

Hard-gated phases; Next is blocked until the current phase validates:

1. **Category** — health / finance / discipline / relationship / spiritual, or **Custom…** (free-text; custom categories get generic stress-test scenarios)
2. **Intent** — statement rejected if it contains vague verbs (try/should/maybe/hope/…)
3. **Measurability** — BOOLEAN / THRESHOLD / FREQUENCY / TIME_BOUND, each with sub-fields. FREQUENCY with per-week also determines tracking mode (weekly buckets instead of daily beads).
4. **Violation** — specific violation definition, stored as `violation_condition` jsonb (includes `measurability_params`)
5. **Scenario stress-test** — category scenarios + 1 custom, answered followed/violated/exempt; persisted to `dharma_scenario_responses` (source: `standard_bank` / `ai` / `custom`); exempt answers seed exceptions; ≥2 unresolved exempts block progression. With `VITE_GEMINI_API_KEY` set, a "Tailor scenarios to this vow (AI)" button generates 8 scenarios specific to the vow's actual wording/violation definition (regeneratable until answered)
6. **Exceptions** — editable list; **Grace is a pre-built exception entry (`source: 'grace'`), not a hardcoded feature** — the Grace button only appears on cards whose dharma has it
7. **Severity & consequence** — all four tiers (Minor/Moderate/Major/Critical) need a trigger count (lapses per rolling 30 days, strictly increasing) and a consequence: reflect / cooldown / review_trigger / household_escalation / restorative_action
8. **Review cadence** — weekly→yearly; "never" is not an option (also DB-enforced)
9. **Household impact** *(shared only)* — conflicts with ACTIVE shared dharmas in the same category must be acknowledged
10. **Final declaration** — all checklist items required, then submit

## Ratification (shared dharmas only)

State in `dharma_ratification_state`, permanent log in `dharma_ratifications`. All mutations via security-definer RPCs (client inserts are RLS-denied), which enforce stage order and minimum durations server-side:

1. **Proposal Lock** — row frozen once status leaves DRAFT
2. **Scenario Challenge** — non-proposer members pose scenarios, proposer answers ≥1; min 48h
3. **Objection Window** — objections must cite a wizard phase; min 24h
4. **Voting** — quorum per `households.quorum_type` (default `unanimous`) + `veto_enabled` (default true)
5. **Cooling-Off** — 24h, then `finalize_ratification` → ACTIVE

## Tracking & violation detection

- `dharma_checkins` (dharma_id, user_id, date, status done/lapsed/grace, note; unique per user+day). Insertable only for ACTIVE dharmas the user can see; each household member checks in individually on shared dharmas.
- `dharma_reflections` — journal entries, written automatically when a lapse or grace is recorded (reason is mandatory).
- Trigger `dharma_checkin_violation_check`: on a `lapsed` check-in, counts that user's lapses in the trailing 30 days, picks the highest matching severity tier, writes a `dharma_consequence_events` row; `review_trigger` consequences flip the dharma to UNDER_REVIEW automatically.
- Grace availability = dharma has a grace exception AND none used in the rolling 30-day window (checked in `invokeDharmaGrace`).

## Household model note (current scope: 2 adults, no children)

Quorum default `unanimous`; veto on. `household_members.role` exists for future child members — don't build child-specific UI/logic now.

## Design system

Identity: inscription plates on warm paper — serif display type (Fraunces), body serif (Source Serif 4), mono accents (Space Mono). **Sharp corners for content** (inscription plates), **soft corners for controls** (6px), 16px sheets. Do not replace this with a generic SaaS look; systematize within it.

- **Tokens** (all in `:root` in `styles.css`): spacing `--s-1..--s-10` (4px base), type scale `--text-2xs..--text-3xl`, radii `--radius-{plate,control,sheet,pill}`, elevation `--shadow-1..3`, motion `--dur-{fast,base,slow}` + `--ease`, status colors `--status-{ok,warn,danger}` (+ `-bg` tints) mapped onto the palette (tulsi/turmeric/sindoor). Never hardcode a value a token covers.
- **Primitives** (`src/components/ui.jsx`) — always compose these, never hand-roll: `Modal` (Escape/backdrop close, scroll lock, aria-modal, focus), `IconButton` (36px target, mandatory label), `Badge`/`StatusBadge` (lifecycle status → tone), `SectionLabel`, `Skeleton`/`SkeletonCard`, `EmptyState`, `Alert`, `Toast`.
- **CSS component classes**: `.btn-primary/.btn-outline` (+ `.btn-sm`, `.btn-block`), `.icon-btn`, `.input`, `.card`/`.card-interactive`, `.inscription`, `.badge-*`, `.section-label`, `.list-row`, `.skeleton`, `.toast`, `.alert-*`, `.segmented`, `.bottom-nav` (safe-area aware), `.count-badge`, `.manual-section`.
- **States are mandatory**: every screen has a skeleton loading state (never `return null` while fetching), an error state via `Alert`, and an `EmptyState`. No `alert()` — use `Toast`.
- Mobile: modal sheets become bottom sheets under 520px; nav and toast respect `env(safe-area-inset-bottom)`.

## Conventions / gotchas

- All DB access via `src/lib/api.js`; all status changes via RPCs, never raw updates.
- Dharma statuses are UPPERCASE in the DB (`ACTIVE`); check-in statuses are lowercase (`done`/`lapsed`/`grace`).
- Components must surface load errors visibly — never return null forever on a rejected promise (blank-page regression happened once).
- `schema.sql` cannot be run against the live DB (tables already exist); apply the numbered `migration_*.sql` files instead and keep them idempotent. Keep `schema.sql` in sync with any new migration so fresh installs match.
- Review-cadence firing is on-demand via `check_due_reviews` (Dashboard load), not cron.
- The "Practice" concept (separate tracked habits with editable goals, pause/resume, 21-bead option) was removed by design — do not reintroduce it; tracking belongs to the dharma.

## Mala celebrations

When a vow's streak crosses a full mala (108 kept days; also 216, 324…), `DharmaCard` springs `MalaCelebration` — a sealed "celebration decree" modal (confetti, break-the-seal reveal). Decrees live in `src/lib/celebrations.js` across categories (Pilgrimage/Offering/Experience/Indulgence/Together — the last is tasteful couple-intimacy by explicit user request; this is a private 2-adult household app). The pick is **deterministic** per `(dharma.id, malaNumber)` so both partners' devices reveal the same decree — no rerolls by design. Shown once per mala per device, guarded via localStorage key `mala-celebrated:<dharmaId>:<n>`.

## Notifications

Three layers:
1. **On app open** — `Home.jsx` runs `checkDueReviews` (fires due review-cadences) then computes badge counts: vows UNDER_REVIEW → red badge on the Dharma tab; shared PROPOSED dharmas not created by you → badge on the Household tab.
2. **Web Push (device notifications, app closed)** — bell icon in the header enables per device; subscription saved to `push_subscriptions`. Requires `VITE_VAPID_PUBLIC_KEY` in .env. On iOS, push only works after the PWA is installed to the home screen (Add to Home Screen), iOS 16.4+.
3. **Daily digest sender** — `send-reminders` Edge Function on a pg_cron schedule (02:30 UTC = 8 AM IST); flips due reviews server-side (so reviews fire even if nobody opens the app) and pushes "N vows due for review · N proposals awaiting your ratification".

## Known gaps / next up

- Consequence types `cooldown` and `restorative_action` are recorded in `dharma_consequence_events` but don't yet drive dedicated UI (cooldown timer, restorative follow-up); `reflect` is covered by the mandatory lapse reason → journal.
- `getDharmaHistory` doesn't include the check-in trail yet (scenario/ratification/consequence trails are there).
- Polish ideas: first-run auto-open of the manual; printable/exportable charter of active vows; daily check-in reminder; dev-only toggle to shrink ratification time gates for rehearsal.
- No tests yet (deferred); when added: Vitest + RTL for wizard gates, pgTAP/Supabase CLI for RLS + RPC transition rules, Playwright for the personal and shared end-to-end journeys.
