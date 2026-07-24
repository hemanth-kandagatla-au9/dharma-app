# Dharma

A small, calm app for keeping personal and shared **vows** — commitments you
check off day by day and watch build into a streak.

## What it does

- **Make a vow** in one short form: what you're committing to, an optional note,
  an optional category, and how often (every day, or N times a week).
- **Keep it** — tap "Kept today" to fill a bead. Beads build a *mala* (a 108-bead
  streak visual); a missed day simply resets the current streak.
- **Personal or shared** — keep vows just for yourself, or share them with a
  household so everyone sees the vow and keeps their own streak.
- **Edit or delete** any vow, any time. Archive one to stop tracking it without
  losing the record.
- **Journal** — jot short reflections, optionally tied to a vow.

That's the whole app. No wizards, no approval workflows, no penalties.

## Tech stack

- React 18 + Vite 5
- Supabase (Postgres + Auth + Row-Level Security) via `@supabase/supabase-js`
- `lucide-react` icons, `qrcode.react` for household invite codes
- `vite-plugin-pwa` (installable, offline shell)

## Setup

1. Copy the env template and fill it in:

   ```bash
   cp .env.example .env
   # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
   ```

2. Apply the database migration in the Supabase SQL editor:

   - **Fresh project:** run [`schema.sql`](schema.sql).
   - **Existing project (upgrading from the old lifecycle app):** run
     [`migration_simplify.sql`](migration_simplify.sql). It only relaxes rules and
     adds two small columns — no tables are dropped, so your data is preserved.

3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

   Open the address Vite prints (usually `http://localhost:5173`).

## Data model (short version)

- **`dharmas`** — one row per vow: `title`, `description`, `category`,
  `cadence` (`{type:"daily"}` or `{type:"weekly",target:N}`), `space`
  (`personal`/`shared`), `status` (`ACTIVE`/`ARCHIVED`).
- **`dharma_checkins`** — one row per day you keep a vow (`status: "done"`).
- **`dharma_reflections`** — journal notes, optionally linked to a vow.
- **`households`** / **`household_members`** — shared spaces, joined by invite code.

All database access goes through [`src/lib/api.js`](src/lib/api.js#L1); components
never call Supabase directly.
