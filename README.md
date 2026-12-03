# 🦉 BrainQuest

A mobile-first **brain teaser web game** for Nigerian secondary school students (JSS1–SS3).
Six levels, one daily checkpoint, three helps a day, real XP and a class/school leaderboard —
built to run fast on low-end phones and install as a PWA.

| Level | Title | Badge |
| ----- | ----- | ----- |
| JSS1 | Curious Cub | 🐣 |
| JSS2 | Puzzle Explorer | 🧭 |
| JSS3 | Logic Ranger | 🛡️ |
| SS1 | Mind Hunter | 🏹 |
| SS2 | Brain Titan | ⚡ |
| SS3 | Grand Genius | 👑 |

---

## ✨ Features

- **Daily checkpoint per level** — e.g. 8 of 10 correct in one session to pass.
- **Kind resets** — miss the checkpoint and progress resets to the start of the *current* level
  at **your own local midnight** (not one global midnight), with a gentle "Try again tomorrow" screen.
- **Level unlocks** — meeting the checkpoint unlocks the next level with confetti, sound and the new title/badge.
- **3 helps a day** (💡 Hint, ✂️ 50/50, ⏭️ Skip) from one shared pool, tracked in Redis and expiring automatically.
- **Daily streak, XP and leaderboards** — global, school and class (Redis sorted sets, snapshotted nightly to Postgres).
- **7 question types** with illustrations — picture riddles, **4 Pics 1 Word** 🧩, pattern/sequence, logic & numbers, word scrambles,
  odd-one-out, spot-the-difference — each followed by a short explanation.
- **Fresh content every day** — a daily generator writes a brand-new paper for each level instead of
  only reshuffling the bank. Number/pattern/word questions are generated for free from templates;
  optional AI drafts new picture riddles & "4 Pics 1 Word" questions. Today's approved set is dealt
  first, with the curated bank as a safety net.
- **Friendly owl mascot** that reacts to right/wrong answers, bright playful UI, light/dark mode, large tap targets.
- **Server-side answer validation** — the correct answer is *never* sent to the browser before you submit.
- **PWA** — installable, works offline for the app shell. Mutable sound effects (Howler.js).
- **Admin page** — add/edit questions and upload illustrations to Vercel Blob.

---

## 🧱 Tech stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, TypeScript, React 19) |
| Styling / motion | Tailwind CSS v3, Framer Motion |
| Backend | Next.js Server Actions + Route Handlers (no separate server) |
| Database | Neon Postgres (Vercel Marketplace) |
| ORM | Drizzle ORM + drizzle-kit migrations |
| Auth | Auth.js v5 (Google, or email magic link via Gmail API/Resend/SMTP) with a student **nickname** for privacy |
| Images | Vercel Blob |
| Leaderboard & help counters | Upstash Redis (Vercel Marketplace) |
| Scheduled jobs | External scheduler (e.g. UptimeRobot) pinging `/api/cron/*` |
| Extras | canvas-confetti, Howler.js, next-pwa, next-themes |

---

## 📁 Project structure

```
brainquest/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                     # landing
│  │  ├─ layout.tsx / providers.tsx   # fonts, theme, sound, session
│  │  ├─ globals.css                  # design tokens + component classes
│  │  ├─ map/page.tsx                 # level map (locked/current/unlocked path)
│  │  ├─ play/[slug]/                 # the game screen (server page + client)
│  │  ├─ leaderboard/page.tsx         # global / school / class, today / all-time
│  │  ├─ onboarding/                  # nickname + avatar + school/class
│  │  ├─ signin/                      # sign in + verify + error
│  │  ├─ help/page.tsx                # how to play
│  │  ├─ admin/                       # role-protected question manager
│  │  └─ api/
│  │     ├─ auth/[...nextauth]/route.ts
│  │     └─ cron/daily-reset/route.ts    # per-timezone reset, CRON_SECRET-protected
│  │        cron/generate-daily/route.ts # fresh-content job
│  ├─ components/                     # app-shell, owl mascot, level path, helps, …
│  ├─ lib/                            # day-key helpers, levels, types, confetti, utils
│  ├─ auth.ts                         # Auth.js config
│  └─ server/
│     ├─ db/                          # Drizzle client, schema, migrations, seed data
│     ├─ env.ts  redis.ts  rate-limit.ts  blob.ts  cron-auth.ts
│     ├─ generator/                   # daily content: templates, AI, illustration, orchestrator
│     ├─ data/profile.ts  game.ts  helps.ts  leaderboard.ts
│     └─ actions/                     # server actions: game, profile, admin
├─ scripts/                           # seed, image upload, icon + sound generators
├─ public/                            # icons, sounds, manifest, service worker
├─ drizzle.config.ts
├─ .env.example
└─ README.md
```

---

## 🚀 Local development

**Prerequisites:** Node ≥ 20, a Neon Postgres database, an Upstash Redis database.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
#    → fill in DATABASE_URL, AUTH_SECRET, UPSTASH_REDIS_REST_* (see the table below)

# 3. Create the database tables
npm run db:migrate           # applies src/server/db/migrations

# 4. Seed 6 levels + 60 questions (10 per level)
npm run seed
#    optional: generate + upload illustrations to Vercel Blob (needs BLOB_READ_WRITE_TOKEN)
npm run seed -- --images

# 5. Run it
npm run dev                  # http://localhost:3000
```

> `next build` succeeds without any secrets — the database/Redis clients are only
> connected when a request actually needs them.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Neon Postgres connection string (use the **pooled** one). |
| `AUTH_SECRET` | ✅ | Auth.js session encryption. `openssl rand -base64 32`. |
| `UPSTASH_REDIS_REST_URL` | ✅ | Upstash Redis REST URL (leaderboard + help counters + rate limit). |
| `UPSTASH_REDIS_REST_TOKEN` | ✅ | Upstash Redis REST token. |
| `CRON_SECRET` | ✅ | Protects the `/api/cron/*` endpoints (sent as `?secret=` by your scheduler). |
| `BLOB_READ_WRITE_TOKEN` | ⬜* | Vercel Blob — needed for image uploads / `seed --images`. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | ⬜ | Google sign-in. |
| `AUTH_RESEND_KEY` | ⬜ | Email magic link via Resend (needs a verified domain for real users). |
| `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` / `GMAIL_REFRESH_TOKEN` | ⬜ | Email magic link via the Gmail API (sends over HTTPS — works on Vercel, no domain needed). ID/secret default to the Google OAuth ones. |
| `EMAIL_SERVER_HOST` / `EMAIL_SERVER_PORT` / `EMAIL_SERVER_USER` / `EMAIL_SERVER_PASSWORD` | ⬜ | Email magic link via SMTP (Gmail: use a Google App Password). **Blocked on Vercel.** |
| `EMAIL_FROM` | ⬜ | "From" address for magic-link emails. Must be a verified sender. |
| `AUTH_URL` | ⬜ | Your deployed URL (e.g. `https://brainquest.vercel.app`). |
| `ADMIN_EMAILS` | ⬜ | Comma-separated emails allowed into `/admin`. |
| `AI_API_KEY` | ⬜ | OpenAI-compatible key — enables AI-generated picture questions. |
| `AI_BASE_URL` | ⬜ | Any OpenAI-compatible endpoint (default `https://api.openai.com/v1`). |
| `AI_MODEL` | ⬜ | Chat model for AI questions (default `gpt-4o-mini`). |
| `AI_QUESTIONS_PER_LEVEL` | ⬜ | AI picture questions per level per day (default `2`, `0` disables). |
| `GENERATE_REVIEW_AI` | ⬜ | Set to `1` to route AI questions to the `/admin` review queue instead of auto-publishing. |

\* Blob is only required if you upload images. The game runs without it.
At least one sign-in method (Google, Gmail API, Resend, or SMTP) must be configured for anyone to sign in.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Production build. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run db:generate` | Generate a new migration from `schema.ts`. |
| `npm run db:migrate` | Apply pending migrations. |
| `npm run db:push` | Push schema without a migration file (quick dev). |
| `npm run db:studio` | Open Drizzle Studio. |
| `npm run seed` | Upsert levels + 60 questions. `-- --images` to also upload art. |
| `npm run images:upload` | Backfill illustrations for questions missing `image_url`. |
| `node scripts/gen-icons.mjs` | Regenerate PWA icons (zero-dependency). |
| `node scripts/gen-sounds.mjs` | Regenerate the WAV sound effects. |

---

## ☁️ Deploy to Vercel — step by step

### 1. Push the code to GitHub

```bash
git init && git add -A && git commit -m "BrainQuest"
git branch -M main
git remote add origin https://github.com/<you>/brainquest.git
git push -u origin main
```

### 2. Import the project on Vercel

1. Go to **vercel.com → Add New → Project** and import the GitHub repo.
2. Framework preset is auto-detected as **Next.js**. Leave the build settings as-is
   (Build Command `next build`, Output `.next`). Don't deploy yet.

### 3. Add the Neon Postgres integration

1. In the project, open the **Storage** tab → **Create Database** → **Neon** (Marketplace).
2. Create the database and **Connect** it to this project.
3. Vercel injects `DATABASE_URL` automatically for all environments.

### 4. Add the Upstash Redis integration

1. **Storage → Create Database → Upstash (Redis)** → create and connect it.
2. This injects `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

### 5. Create a Vercel Blob store (for images)

1. **Storage → Create → Blob** → create and connect it.
2. This injects `BLOB_READ_WRITE_TOKEN`.

### 6. Add the remaining environment variables

**Project → Settings → Environment Variables** (apply to Production + Preview):

| Key | Value |
| --- | --- |
| `AUTH_SECRET` | output of `openssl rand -base64 32` |
| `CRON_SECRET` | a long random string |
| `AUTH_URL` | `https://<your-project>.vercel.app` |
| `ADMIN_EMAILS` | your email (so you can reach `/admin`) |
| **Email sign-in — pick one:** | |
| `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` / `GMAIL_REFRESH_TOKEN` / `EMAIL_FROM` | Gmail API — sends over HTTPS, works on Vercel, no domain needed (**recommended**) |
| `AUTH_RESEND_KEY` / `EMAIL_FROM` | Resend (needs a verified domain for real users) |
| `EMAIL_SERVER_HOST` / `EMAIL_SERVER_PORT` / `EMAIL_SERVER_USER` / `EMAIL_SERVER_PASSWORD` / `EMAIL_FROM` | SMTP relay, e.g. Gmail SMTP (local/non-Vercel hosts only) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google sign-in (optional) |

> **⚠️ SMTP is blocked on Vercel.** Vercel's serverless runtime blocks outbound
> SMTP (ports 25/465/587), so Gmail/SMTP magic links fail with
> `getaddrinfo EBUSY`. On Vercel, use the **Gmail API** (Option C below) or
> **Resend** instead, and do not set `EMAIL_SERVER_*`.

> **Gmail API (no domain needed):** enable the **Gmail API** in Google Cloud
> Console, add your Gmail address as a Test user on the OAuth consent screen,
> create an OAuth client, and obtain a refresh token with the
> `https://www.googleapis.com/auth/gmail.send` scope (e.g. via the
> [OAuth 2.0 Playground](https://developers.google.com/oauthplayground)). Set
> `GMAIL_REFRESH_TOKEN` (and `GMAIL_CLIENT_ID`/`GMAIL_CLIENT_SECRET`, which
> default to the Google OAuth credentials). Set `EMAIL_FROM` to that same Gmail
> address. Messages are sent from the authenticated Gmail account over HTTPS.

> **Gmail SMTP (local dev only):** Set `EMAIL_SERVER_HOST=smtp.gmail.com`,
> `EMAIL_SERVER_PORT=465`, and `EMAIL_SERVER_USER` to your Gmail address.
> Turn on 2-Step Verification in Google Account security, create an App Password,
> and set it as `EMAIL_SERVER_PASSWORD` (not your normal Google password).
> Set `EMAIL_FROM` to the same Gmail address. App Passwords may be unavailable
> for some managed/workspace accounts or accounts with Advanced Protection.

### 7. (Optional) Configure Google OAuth redirect URI

Skip this if you are using email sign-in. Otherwise, in **Google Cloud Console → APIs & Services → Credentials → OAuth client**, add:

- Authorised JavaScript origin: `https://<your-project>.vercel.app`
- Authorised redirect URI: `https://<your-project>.vercel.app/api/auth/callback/google`

(For magic links, set `AUTH_URL` to your deployed URL so the callback links are correct.)

### 8. Deploy

Click **Deploy**. The first deploy finishes the app, but the database is still empty.

### 9. Run migrations + seed against production

Run these once from your machine, pointing at the **production** `DATABASE_URL`
(copy it from the Vercel Neon integration):

```bash
# with the production DATABASE_URL exported in your shell
DATABASE_URL="postgres://…" npm run db:migrate
DATABASE_URL="postgres://…" npm run seed
# optional: also generate + upload question illustrations
DATABASE_URL="postgres://…" BLOB_READ_WRITE_TOKEN="…" npm run seed -- --images
```

> **Alternative:** set the Vercel **Build Command** to `npm run db:migrate && next build`
> so migrations run on every deploy. `drizzle-kit` is a devDependency and Vercel
> installs devDependencies during the build.

### 10. Schedule the jobs (UptimeRobot)

There is no `vercel.json`, so nothing runs on its own — ping the two endpoints
from an external monitor such as **[UptimeRobot](https://uptimerobot.com)** (free).
Both are `GET`-only and accept the secret as a query string, so no headers are
needed. Create two **HTTP(s)** monitors pointing at:

| Monitor | URL | Interval |
| --- | --- | --- |
| Daily reset | `https://<your-project>.vercel.app/api/cron/daily-reset?secret=<CRON_SECRET>` | every **60 min** |
| Fresh content | `https://<your-project>.vercel.app/api/cron/generate-daily?secret=<CRON_SECRET>` | once a **day** |

Each returns `{"ok":true,…}`. The reset endpoint only acts on timezones sitting
in their local 00:00–00:59 hour, so running it hourly keeps every student's reset
precise. (If your monitor can't do a full day, running the fresh-content job more
often is harmless — it's idempotent and only fills what's still missing.)

Test either by hand:

```bash
curl "https://<your-project>.vercel.app/api/cron/generate-daily?secret=$CRON_SECRET"
curl "https://<your-project>.vercel.app/api/cron/daily-reset?secret=$CRON_SECRET"
```

### 11. Make yourself an admin

Sign in with the email you put in `ADMIN_EMAILS`, then visit `/admin` to add
questions, upload illustrations and edit answers.

---

## 📊 Data model (Drizzle)

`users`, `levels`, `questions` (`type`, `difficulty`, `image_url`, `image_urls`, `options`, `answer`, `explanation`, `source`, `day_key`, `status`),
`sessions`, `attempts`, `daily_progress`, `help_usage`, `schools`, `classes`,
`leaderboard_snapshots` (+ Auth.js `accounts`, `auth_sessions`, `auth_verification_tokens`).
Indexes are added on `user_id`, `day_key`, `level_id`, `type` and the question `slug`. See [`src/server/db/schema.ts`](src/server/db/schema.ts).

---

## 🕹️ How the daily reset works

1. Every user has a stored IANA **timezone**. A "day key" (`YYYY-MM-DD`) is computed
   in *their* timezone for every session, help lookup and progress row.
2. An external scheduler calls `/api/cron/daily-reset` **hourly**; for each timezone
   currently sitting in its first hour of the day it finalises that user's yesterday,
   resets the streak if the checkpoint was missed, and snapshots the daily
   leaderboards into Postgres.
3. **Helps reset on their own** because the Redis keys are namespaced by day key and
   carry a TTL that outlives the user's local midnight.

---

## 🌱 How fresh daily content works

Students always play *today's* paper, so the game never feels like the same shuffled set.

1. A **scheduled job** (`/api/cron/generate-daily`) runs a generator per level for the current
   **content day** (the UTC date).
2. The **template generator** (free, deterministic, provably correct) fills the paper with
   number logic, pattern/sequence and word-scramble questions — no API key required.
3. If an **AI provider is configured** (`AI_API_KEY`), it also drafts fresh picture riddles
   and "4 Pics 1 Word" questions and renders their images to Vercel Blob. Every AI path is
   best-effort: a failure never breaks the day, it just skips that batch.
4. Generated rows are tagged `source = "generated"` with a `day_key` and a `status`. By default
   they publish immediately; set `GENERATE_REVIEW_AI=1` to hold AI questions in a **`/admin`
   review queue** (filter *Needs review* → ✅ Approve) before they go live.
5. When a student starts a level, `dealQuestions()` deals **today's approved generated set
   first** and tops up from the evergreen curated bank only if today's set is short — so a
   level is never under-filled even if the generator hasn't run yet.

The job is **idempotent and resumable**: it upserts on the question `slug`, only creates what's
missing, and stops at a wall-clock deadline, so re-running it (or Vercel retrying it) is safe.

---

## 🔒 Security & fairness notes

- Correct answers live only on the server. The client receives a question's options
  but never its `answer`/`explanation` until it submits.
- A session stores its ordered `question_ids`; only the *exact next* question may be
  answered, so replay/ordering hacks and double submissions are blocked
  (`unique(session_id, question_id)`).
- Help spending is atomic (Redis `INCR`), so two taps on a flaky connection can't
  spend two helps.
- Answer submission and help usage are rate-limited per user (Redis fixed window).

---

## 📄 License

Built as a starter/educational project for BrainQuest. Add your own license before publishing.
