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
- **13 question types** — picture riddles, **4 Pics 1 Word** 🧩, pattern/sequence, logic & numbers, word scrambles,
  odd-one-out and spot-the-difference, plus school-subject rounds: **Maths Fun** ➕,
  **Quantitative Reasoning** 🧮 and English — **Synonyms** 🔁, **Antonyms** ↔️, **Figures of Speech** 🎭 and
  **Fill in the Blank** ✍️ — each followed by a short explanation.
- **Fresh content every day** — a daily generator writes a brand-new paper for each level instead of
  only reshuffling the bank. Number/pattern/word questions are generated for free from templates;
  optional AI drafts new picture riddles & "4 Pics 1 Word" questions. Today's approved set is dealt
  first, with the curated bank as a safety net.
- **Friendly owl mascot** that reacts to right/wrong answers, bright playful UI, light/dark mode, large tap targets.
- **Server-side answer validation** — the correct answer is *never* sent to the browser before you submit.
- **PWA** — installable, works offline for the app shell. Mutable sound effects (Howler.js).
- **Admin page** — add/edit questions and upload illustrations to Supabase Storage.

---

## 🧱 Tech stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, TypeScript, React 19) |
| Styling / motion | Tailwind CSS v3, Framer Motion |
| Backend | Next.js Server Actions + Route Handlers (no separate server) |
| Database | Supabase Postgres |
| ORM | Drizzle ORM + drizzle-kit migrations |
| Auth | Auth.js v5 username/password sign-in, with optional Google sign-in and a private student profile |
| Images | Supabase Storage |
| Leaderboard & help counters | Upstash Redis |
| Hosting | Netlify (Next.js runtime) |
| Scheduled jobs | Netlify Scheduled Functions calling `/api/cron/*` |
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

**Prerequisites:** Node ≥ 20, a Supabase project, and an Upstash Redis database.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
#    -> fill in Supabase, Auth.js, and Upstash values (see the table below)

# 3. Create the database tables
npm run db:migrate           # applies src/server/db/migrations

# 4. Seed 6 levels + the curated question bank
npm run seed
#    optional: generate + upload illustrations to Supabase Storage
npm run seed -- --images

# 5. Run it
npm run dev                  # http://localhost:3000
```

> `next build` succeeds without any secrets — the database/Redis clients are only
> connected when a request actually needs them.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Supabase Postgres transaction-pooler URL for app requests. |
| `MIGRATION_DATABASE_URL` | ✅ | Supabase session-pooler URL for schema migrations. |
| `SUPABASE_URL` | ⬜* | Supabase project URL, used for image uploads. |
| `SUPABASE_SERVICE_ROLE_KEY` | ⬜* | Server-only key for Storage uploads; never expose to the browser. |
| `SUPABASE_STORAGE_BUCKET` | ⬜* | Public image bucket name (default `question-images`). |
| `AUTH_SECRET` | ✅ | Auth.js session encryption. `openssl rand -base64 32`. |
| `UPSTASH_REDIS_REST_URL` | ✅ | Upstash Redis REST URL (leaderboard + help counters + rate limit). |
| `UPSTASH_REDIS_REST_TOKEN` | ✅ | Upstash Redis REST token. |
| `CRON_SECRET` | ✅ | Protects the `/api/cron/*` endpoints (sent as `?secret=` by your scheduler). |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | ⬜ | Optional Google sign-in. Username/password sign-in needs no email configuration. |
| `AUTH_URL` | ⬜ | Your primary Netlify URL (e.g. `https://brainquest.netlify.app`). |
| `ADMIN_EMAILS` | ⬜ | Comma-separated emails allowed into `/admin`. |
| `AI_API_KEY` | ⬜ | OpenAI-compatible key — enables AI-generated picture questions. |
| `AI_BASE_URL` | ⬜ | Any OpenAI-compatible endpoint (default `https://api.openai.com/v1`). |
| `AI_MODEL` | ⬜ | Chat model for AI questions (default `gpt-4o-mini`). |
| `AI_QUESTIONS_PER_LEVEL` | ⬜ | AI picture questions per level per day (default `2`, `0` disables). |
| `GENERATE_REVIEW_AI` | ⬜ | Set to `1` to route AI questions to the `/admin` review queue instead of auto-publishing. |

\* Supabase Storage variables are only required if you upload or generate images.
Username/password sign-in is always available. Google sign-in is optional.
There is no email-based or self-service password reset; forgotten passwords require manual help from the site administrator.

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
| `npm run seed` | Upsert levels + questions. `-- --images` to also upload art. |
| `npm run images:upload` | Backfill illustrations for questions missing `image_url`. |
| `npm run assets:migrate` | Copy legacy Vercel Blob images to the Supabase public bucket and update their URLs. |
| `node scripts/gen-icons.mjs` | Regenerate PWA icons (zero-dependency). |
| `node scripts/gen-sounds.mjs` | Regenerate the WAV sound effects. |

---

## ☁️ Deploy to Netlify + Supabase

The repository includes `netlify.toml`. Netlify's Next.js adapter handles App
Router pages, route handlers, and Server Actions. The configured build runs
pending Drizzle migrations before building the app.

### 1. Create Supabase resources

1. Create a Supabase project and keep its database password private.
2. In **Project Settings → Database → Connect**, copy a **Transaction pooler**
   connection string for `DATABASE_URL` and a **Session pooler** string for
   `MIGRATION_DATABASE_URL`.
3. In **Storage**, create a **public** bucket named `question-images`.
4. Copy the project URL and service-role key for the server-only storage settings.

`DATABASE_URL` is for serverless app queries. `MIGRATION_DATABASE_URL` is for
Drizzle schema changes during builds. Never expose the service-role key with a
`NEXT_PUBLIC_` prefix.

### 2. Import the repository into Netlify

1. In Netlify, choose **Add new site → Import an existing project** and select
   the BrainQuest GitHub repository.
2. Keep the repository's `netlify.toml` build settings. The build command is
   `npm run db:migrate && npm run build`; do not deploy until environment
   variables are added.
3. Set the site’s production domain. Use that same domain for `AUTH_URL`.

### 3. Add Netlify environment variables

Add these in **Site configuration → Environment variables**, scoped to
**Production** (and Preview if you use deploy previews):

| Key | Purpose |
| --- | --- |
| `DATABASE_URL` | Supabase Transaction pooler connection string. |
| `MIGRATION_DATABASE_URL` | Supabase Session pooler connection string. |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Storage upload key. |
| `SUPABASE_STORAGE_BUCKET` | `question-images` (optional; this is the default). |
| `AUTH_SECRET` | Auth.js session encryption secret. |
| `AUTH_URL` | The primary Netlify site URL, including `https://`. |
| `AUTH_TRUST_HOST` | `true`. |
| `CRON_SECRET` | Long random secret for scheduled routes. |
| `UPSTASH_REDIS_REST_URL` | Existing Upstash Redis REST URL. |
| `UPSTASH_REDIS_REST_TOKEN` | Existing Upstash Redis REST token. |
| `ADMIN_EMAILS` | Optional comma-separated admin emails. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Optional Google sign-in credentials. |
| `AI_API_KEY` and related AI settings | Optional generated picture questions. |

The scheduled functions use `AUTH_URL` (or Netlify's `URL`) and `CRON_SECRET`
to call the existing protected `/api/cron/*` routes.

### 4. Deploy and verify

After the first successful deploy, Netlify applies pending schema migrations.
Seed an empty Supabase database with levels and questions using `npm run seed`.
For an existing BrainQuest database, copy its data before switching the live
domain; do not point the new app at an empty database if student progress must
be preserved.

Once the old database rows are imported, `npm run assets:migrate` copies any
remaining Vercel Blob images into the `question-images` bucket and rewrites their
URLs. Keep the old Blob store available until this finishes.

Netlify schedules `generate-daily` daily at midnight UTC and `daily-reset`
hourly. These are regular Netlify Scheduled Functions in
`netlify/functions/`, separate from the Next.js API routes.

If Google sign-in is enabled, update the Google OAuth client with:

- Authorized JavaScript origin: `https://<your-netlify-domain>`
- Authorized redirect URI: `https://<your-netlify-domain>/api/auth/callback/google`

After smoke-testing registration, login, gameplay, uploads, and scheduled jobs
on the Netlify URL, point your public domain to Netlify. Keep the old deployment
and database available until the cutover is verified.

### 11. Make yourself an admin

If Google sign-in is enabled, sign in with the Google account listed in
`ADMIN_EMAILS`, then visit `/admin` to add questions, upload illustrations and
edit answers. Username registrations are students by default.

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
   and "4 Pics 1 Word" questions and stores their images in Supabase Storage. Every AI path is
   best-effort: a failure never breaks the day, it just skips that batch.
4. Generated rows are tagged `source = "generated"` with a `day_key` and a `status`. By default
   they publish immediately; set `GENERATE_REVIEW_AI=1` to hold AI questions in a **`/admin`
   review queue** (filter *Needs review* → ✅ Approve) before they go live.
5. When a student starts a level, `dealQuestions()` deals **today's approved generated set
   first** and tops up from the evergreen curated bank only if today's set is short — so a
   level is never under-filled even if the generator hasn't run yet.

The job is **idempotent and resumable**: it upserts on the question `slug`, only creates what's
missing, and stops at a wall-clock deadline, so scheduled retries are safe.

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
