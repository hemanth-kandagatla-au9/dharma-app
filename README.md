# Dharma Charter

A small React + Vite web app for managing personal and shared "dharmas" (write-once vows) and tracking recurring spiritual practices within individuals and households.

**What it does**

- Personal and shared spaces: create private dharmas/practices or propose shared ones for a household.
- Authentication and profiles (email/password, Google OAuth, magic link).
- Create/join households via invite codes and manage household members.
- Dharmas: propose, ratify (shared dharmas require ratification), and view creator/ratifications.
- Practices: add personal or shared practices, set goals (weekly targets, mala length), mark check-ins, report lapses, and invoke a 30-day "grace" once per practice.
- Journal: add reflections tied to practice check-ins.

**Tech stack**

- Framework: React 18
- Bundler / dev server: Vite
- Backend / Auth / DB: Supabase (via `@supabase/supabase-js`)
- UI/Icon: `lucide-react`
- QR code support: `qrcode.react`
- PWA support: `vite-plugin-pwa`

Key dependencies are listed in [package.json](package.json#L1).

**Project structure (high level)**n+- [src/App.jsx](src/App.jsx#L1) — app entry and session/profile flow

- [src/supabaseClient.js](src/supabaseClient.js#L1) — Supabase client + env var hints
- [src/lib/api.js](src/lib/api.js#L1) — high-level API wrappers for auth, profiles, households, dharmas, practices, checkins, and reflections
- [src/pages](src/pages) — app pages (AuthScreen, Home, ProfileSetup, PracticeDebug)
- [src/components](src/components) — UI components (cards, tabs, modals, tag manager, mala, etc.)
- [schema.sql](schema.sql#L1) — database schema used by the app

**Environment / setup**

1. Copy the example env (if present) and set these variables in a `.env` file at project root:
   - `VITE_SUPABASE_URL` — your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — anon/public key for client access

2. Install and run locally:

```bash
npm install
npm run dev
```

3. Open the app in your browser at the address shown by Vite (typically `http://localhost:5173`).

**Database notes**

- The SQL schema is in [schema.sql](schema.sql#L1). The app expects tables such as `profiles`, `households`, `dharmas`, `practices`, `practice_checkins`, `practice_reflections`, `tags`, and join tables (e.g. `household_members`, `dharma_ratifications`).

**Usage notes / concepts**

- "Dharma": a write-once vow; personal dharmas are owned by a user, shared dharmas are proposed to the household and require ratification.
- "Practice": an ongoing, trackable activity with optional weekly targets or mala-length goals.
- "Grace": a limited one-per-30-day forgiveness action per practice.

**Next steps / tips**

- Ensure your Supabase project has the tables and RLS (if used) matching [schema.sql](schema.sql#L1).
- Add `.env` to `.gitignore` and never commit secret keys.
- Run `npm run build` to produce a production build for deployment.

If you want, I can also:

- add a `.env.example` file stub,
- create a short CONTRIBUTING section, or
- generate a brief deployment guide for Netlify / Vercel.
