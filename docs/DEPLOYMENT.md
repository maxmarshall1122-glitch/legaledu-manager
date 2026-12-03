# Running locally and deploying securely

## Local development

```bash
npm install
npm run dev                 # demo mode (fictional data) unless Supabase vars are set
```

To develop against Supabase, create `.env.local` from `.env.example` and fill
`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (see
[SUPABASE.md](SUPABASE.md)). A local Supabase stack (`npx supabase start`,
requires Docker) works the same way with `npx supabase db reset` to apply the migrations.

Quality gate before committing: `npm run check` (typecheck, lint, tests) and
`npm run test:e2e`.

## Public demo (fictional data, no database)

Leave all `NEXT_PUBLIC_SUPABASE_*` variables unset and the app runs in demo
mode with the fictional seed and the published demo accounts. Never enter real
student data into a demo deployment.

- **Vercel (free):** import the repository, add no Supabase variables, deploy.
  Demo data lives in each serverless instance's temporary directory. All
  instances of a deployment build identical seed data and share a derived
  session key, so signing in and browsing work across instances; changes you
  make (new students, uploads) can be lost when Vercel starts a new instance,
  and resets on every redeploy. Optionally set `DEMO_SESSION_SECRET`.
- **Render (free, steadier):** *New → Blueprint* → pick the repository; it
  uses `render.yaml` (one instance, so changes persist until it restarts or
  sleeps after inactivity).

`/api/health` reports the active mode (`demo`, `supabase` or `misconfigured`)
and, on Vercel, the deployed commit (`commit`).

### If every page shows "Internal Server Error"

1. Open `https://<your-site>/api/health`. It loads only configuration, so it
   usually still answers when the rest of the app fails.
   - `mode: "misconfigured"`: fix the Supabase variable named in `problem`.
   - `commit` differs from the latest commit on GitHub: the domain is not
     serving the newest deployment. In Vercel, open **Deployments**, choose the
     newest one and use **Promote to Production** (or **Redeploy**).
2. If `/api/health` fails too, open the project in Vercel → **Logs** and read
   the error of a failed request. Then check **Settings → Environment
   Variables** for the *Production* environment:
   - remove values you did not mean to set;
   - make sure `NEXT_PUBLIC_*` values have no quotes or spaces;
   - redeploy, because `NEXT_PUBLIC_*` values are built into the app.
3. If two Vercel projects are connected to the same repository, each has its
   own domain and its own variables. Keep one, or check the right one.

## Production deployment

The app is a standard Next.js 16 server application (`npm run build && npm start`,
Node ≥ 20.9). It runs on Vercel, a container platform, or a VM behind a reverse proxy.

1. **Supabase**: apply migrations and create staff accounts ([SUPABASE.md](SUPABASE.md)).
2. **Environment** (host secret store, never in the repo):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — required for production.
   - `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` — optional.
   - `MAX_UPLOAD_MB`, `MAX_FILES_PER_SUBMISSION` — set **before `npm run build`**,
     because the server-action body limit is derived from them at build time.
   - `SUPABASE_SERVICE_ROLE_KEY`: needed **only for mini-tests**. It is used
     server-side inside the test engine after the student has been authorized.
     It must never be exposed: no `NEXT_PUBLIC_` prefix, never committed. Without
     it, everything else works and the Tests pages say that mini-tests are not configured.
   - Google sign-in: `AUTH_GOOGLE_ENABLED=true`, `SITE_URL`, optional
     `ALLOWED_EMAIL_DOMAINS` and `AUTH_PASSWORD_LOGIN=false` (see [GOOGLE-SIGN-IN.md](GOOGLE-SIGN-IN.md)).
3. **HTTPS only.** Session cookies are `Secure` in production.
4. **Never run production in demo mode.** Without Supabase variables the app
   uses local fictional data; the yellow banner makes this obvious. Demo data
   in `.data/` is not backed up, encrypted or shared between instances.
5. **Rate limiting** in the app is in-memory per instance (login, uploads,
   downloads, exports, AI). With several instances, add a shared limit at the
   edge (platform WAF/firewall rules) as well.
6. **Upload limits**: Supabase bucket limit is 50 MB/object; platform request
   limits (e.g. serverless body size caps) may be lower than
   `MAX_UPLOAD_MB × MAX_FILES_PER_SUBMISSION` — check your host's limits.
7. **Headers**: the app sets `X-Content-Type-Options`, `X-Frame-Options:
   SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`; downloads are served
   with a sandboxing CSP and `Content-Disposition: attachment` (PDF preview is
   the only inline type).
8. **Backups & monitoring**: enable Supabase backups / PITR; monitor auth
   logs; review the in-app audit log (Settings).

## Updating

`git pull && npm ci && npx supabase db push && npm run build && npm start`.
Add schema changes as new files in `supabase/migrations/` (never edit applied
migrations), keep `src/lib/types.ts` and `src/lib/db/schema-meta.ts` in sync,
and run `npm test` — the PostgreSQL test loads the seed into the real schema
and fails if the TypeScript model and SQL diverge.
