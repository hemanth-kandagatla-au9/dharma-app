# Dharma Charter

A personal + shared dharma tracker: private rules only you see, shared household
rules that need everyone's ratification, daily check-ins, streaks, and a private
reflection journal for lapses.

This guide assumes zero prior experience with hosting. Follow it top to bottom.

---

## 1. Create your backend (Supabase) — 10 minutes

1. Go to https://supabase.com → **Start your project** → sign up (free tier is enough).
2. Click **New project**. Pick any name (e.g. "dharma-charter"), set a database
   password (save it somewhere), pick the region closest to you.
3. Wait ~2 minutes for it to provision.
4. In the left sidebar, click **SQL Editor** → **New query**.
5. Open `schema.sql` from this project, copy its entire contents, paste into the
   editor, and click **Run**. This creates all the tables and security rules.
6. In the left sidebar, click **Project Settings → API**.
   - Copy the **Project URL** — this is `VITE_SUPABASE_URL`
   - Copy the **anon public** key — this is `VITE_SUPABASE_ANON_KEY`

### Turn on Google sign-in (optional but you asked for it)
1. In Supabase: **Authentication → Providers → Google** → toggle it on.
2. You'll need a Google OAuth Client ID/Secret — Supabase's page links directly
   to the Google Cloud Console screen where you create one; follow its on-page
   instructions. Paste the Client ID/Secret back into Supabase and save.
3. Email/password sign-in works immediately with no extra setup.

---

## 2. Put the code on GitHub — 5 minutes

1. Go to https://github.com → sign up if you don't have an account.
2. Click **New repository**, name it `dharma-charter`, keep it Private, create it.
3. On your computer, inside this project folder, run:
   ```
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/dharma-charter.git
   git push -u origin main
   ```
   (GitHub will show you these exact commands on the empty repo page too.)

---

## 3. Deploy it (Vercel) — 5 minutes

1. Go to https://vercel.com → sign up using your GitHub account (one click).
2. Click **Add New → Project**, select your `dharma-charter` repo, click **Import**.
3. Before deploying, expand **Environment Variables** and add:
   - `VITE_SUPABASE_URL` = (the value you copied earlier)
   - `VITE_SUPABASE_ANON_KEY` = (the value you copied earlier)
4. Click **Deploy**. In ~1 minute you'll get a live URL like
   `https://dharma-charter.vercel.app` — this already works on your phone.

### Add your own domain (optional)
In the Vercel project → **Settings → Domains**, add a domain you own (or buy one
through any registrar like Namecheap/Google Domains) and follow Vercel's on-screen
DNS instructions. Takes effect within a few hours usually.

---

## 4. Install it like an app

Open your deployed URL on your phone → browser menu → **Add to Home Screen**.
It opens full-screen, no browser bar, like a native app.

---

## 5. First use

1. Sign up with email or Google.
2. Enter your name.
3. Create a household (you'll get an invite code) — or join one with a code
   your partner already created.
4. Add rules under "Mine" (private) and propose rules under "Ours" (shared).
5. Shared rules go live once **every** household member has tapped "Ratify."

---

## Local development (optional, if you want to edit code yourself)

```
npm install
cp .env.example .env      # then fill in your Supabase URL + anon key
npm run dev
```

## Project structure

```
src/
  App.jsx              — auth/profile/household routing
  supabaseClient.js     — Supabase connection
  lib/api.js            — every database call lives here
  pages/                — full-screen steps (auth, profile setup, household setup, home)
  components/           — the four tabs (Today, Mine, Ours, Journal) + modals
schema.sql              — run this once in Supabase's SQL editor
```
