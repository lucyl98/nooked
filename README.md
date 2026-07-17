# 📌 Nooked

A cozy, collaborative mood board app — tack up photos, sticky notes, and color
swatches on a shared canvas with your friends, with live cursors and realtime
sync. Built with Next.js (App Router), TypeScript, Tailwind CSS, and Supabase.

## What's inside

- **Frictionless anonymous start** — one tap creates a guest account tied to
  the browser session (no email needed), with an optional magic-link sign-in to
  sync boards across devices
- **Board list** with a scrollable board-picker rail, collaborator avatar
  stacks, and pixel-font stat pills
- **Infinite canvas** — pan (drag or scroll), zoom (⌘/Ctrl + scroll or the
  corner buttons), with the whimsical **frame system**: every photo, note, and
  swatch gets the same cream card, 3px ink border, 20px radius, and hard offset
  shadow
- **Photos** via drag & drop or the 📷 tool (Supabase Storage)
- **Sticky notes** (double-click to edit, 5 palette colors) and **color
  swatches**
- **Captions** (pill tab on the frame edge), **emoji stickers** on frame
  corners, **emoji reactions**, and **threaded comments** per item
- **Realtime collaboration** — live cursors with name tags, live item sync,
  and presence avatars (Supabase Realtime broadcast + presence)
- **Invite links** — share a link that adds anyone who opens it (logged in)
  as a collaborator

## Setup

### 1. Create a Supabase project

Go to [supabase.com/dashboard](https://supabase.com/dashboard) → **New
project** (free tier is fine).

### 2. Run the database migrations

In your project's **SQL Editor**, paste and run the entire contents of
[`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql),
then [`supabase/migrations/0002_anonymous_auth.sql`](supabase/migrations/0002_anonymous_auth.sql).

`0001` creates all tables, row-level security policies, the invite-link
function, the profile trigger, and the public `board-images` storage bucket.
`0002` updates the profile trigger so anonymous guests (who have no email) get
a cute generated name.

### 3. Add your keys

Copy your **Project URL** and **anon/public key** from **Project Settings →
API**, then edit `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-KEY
```

### 4. Enable anonymous sign-ins

In **Authentication → Sign In / Providers**, turn on **"Allow anonymous
sign-ins"**. This powers the one-tap "Start tacking up" button. Without it,
that button shows a "not enabled yet" message.

### 5. Configure auth redirects (for the optional email sign-in)

In **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:3000` (or your Vercel URL for production)
- **Redirect URLs**: add `http://localhost:3000/auth/callback` (and
  `https://YOUR-APP.vercel.app/auth/callback` for production)

> Tip: on the free tier, Supabase's built-in email sends a few magic links per
> hour. For real usage, plug in a custom SMTP provider under
> **Authentication → Emails → SMTP Settings**.

### 6. Run it

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), enter your email, click
the magic link, and start tacking things up.

## Testing on your phone (without deploying)

`localhost` only works on your computer, so to open the app on your phone you'd
normally use your computer's LAN address (e.g. `http://192.168.1.20:3000`). But
that's a **plain `http://` origin**, and browsers withhold the Web Crypto APIs
that Supabase sign-in needs outside a *secure context* — so sign-in silently
fails there. Your phone needs an **`https://`** URL. Two ways to get one
locally, easiest first:

**Option A — a tunnel (recommended, trusted HTTPS, no warnings)**

```bash
# in one terminal
npm run dev
# in another terminal (one-time install: brew install cloudflared)
cloudflared tunnel --url http://localhost:3000
```

Cloudflare prints a `https://<random>.trycloudflare.com` URL — open **that** on
your phone. It's a real trusted cert, so no browser warnings. The URL changes
each run.

**Option B — local HTTPS dev server (self-signed cert)**

```bash
npm run dev:https
```

Then open `https://<your-computer-LAN-IP>:3000` on your phone (your Mac's IP is
shown as the "Network" URL when the server starts, or in System Settings → Wi-Fi
→ Details). The cert is self-signed, so the phone will warn "Not Secure" — tap
**Advanced → Proceed**. Once loaded it's a secure context, so sign-in works.

> The anonymous "Start tacking up" button needs no extra config on either
> option. If you also want the **email** sign-in to work from the phone, add
> that HTTPS URL's `/auth/callback` to Supabase → Authentication → URL
> Configuration → Redirect URLs.

**Most reliable tunnel setup: serve a production build.** A cloudflared quick
tunnel proxies Next's hot-reload WebSocket unreliably (you'll see repeating
`webpack-hmr` errors in the cloudflared log — harmless, just live-reload). To
avoid it entirely, tunnel a production build, which has no HMR socket:

```bash
npm run build && npm start        # terminal 1
cloudflared tunnel --url http://localhost:3000   # terminal 2
```

Re-run `build` when you want the phone to see new changes. Use `npm run dev` +
tunnel only when you specifically want live-reload.

### Skip login while developing (offline demo board)

For testing touch gestures, uploads, editing, rotate, fonts, and undo/redo on a
phone **without** signing in, open **`/dev-board`** (e.g.
`https://<tunnel>/dev-board`). It renders the canvas fully offline — no auth, no
Supabase. Photos you add become local previews (they don't persist or sync), and
nothing is saved to the database. This route only exists in development; it
returns 404 in a production build.

## Deploying to Vercel

**Vercel** is a hosting platform for Next.js apps: you connect a GitHub repo and
it builds and serves your app at a public `https://` URL, automatically
rebuilding whenever you push. It's free for personal projects and is the easiest
way to give the app a permanent address you (and friends) can reach from any
device.

1. Push this repo to GitHub and import it in [Vercel](https://vercel.com).
2. Add the two `NEXT_PUBLIC_SUPABASE_*` env vars in the Vercel project
   settings.
3. Add your production URL to Supabase's redirect URLs (step 5 above).

**How to use it day to day:** you don't deploy manually for every change — you
just `git push`, and Vercel rebuilds automatically. Each push to your main
branch updates the live site; pushes to other branches get their own throwaway
"preview" URL, which is handy for trying something risky without touching the
live one.

**Do local work locally.** Keep using `npm run dev` (or the phone options above)
while you're building and iterating — it's instant, works offline, and doesn't
burn build minutes. Push to Vercel when you have a change worth sharing or want
to test on a device over real HTTPS. Think of Vercel as "publish," not "save."

## How sharing works

Every board has a permanent `invite_token`. The **Share** button copies
`https://your-app/invite/<token>`; when a logged-in user opens it, a
`security definer` Postgres function adds them as an editor and redirects
them to the board.

## Project layout

```
app/
  login/              magic-link sign-in
  auth/callback/      magic-link redirect handler
  boards/             board list (grid + picker rail)
  b/[boardId]/        the canvas
  invite/[token]/     invite-link join flow
components/
  boards/             board list UI
  board/              canvas, frames, toolbar, cursors, comments…
lib/
  supabase/           browser + server clients
  palette.ts          brand colors, sticker/reaction sets, helpers
  types.ts            shared types
supabase/migrations/  the whole database schema
proxy.ts              session refresh + auth-gate for every route
```
