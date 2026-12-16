# PrepKit

[![CI](https://github.com/haybraham360/Prepkit/actions/workflows/ci.yml/badge.svg)](https://github.com/haybraham360/Prepkit/actions/workflows/ci.yml)

Turn your notes into a study kit for an interview or exam. Upload PDFs, Word docs, text or Markdown (or paste notes), and PrepKit builds topic breakdowns, flashcards with spaced repetition (FSRS), quizzes, and a mock interviewer or examiner that grades your answers.

## Running it

```bash
npm install
npm run dev
```

Open http://localhost:3000. There is no sign-up: each browser automatically gets its own private space, and nobody else can see what it uploads. Data lives in an embedded Postgres (PGlite) under `.data/`.

## Private spaces and optional Google sign-in

On the first visit the browser gets a random key in an httpOnly cookie, and everything it creates belongs to that key. Clearing cookies or switching browsers starts a new, empty space.

To let people open their spaces on more than one device, turn on Google sign-in. It is optional: signing in moves the browser's spaces into the Google account. No passwords are stored.

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type **Web application**.
2. Add the redirect URI `http://localhost:3000/api/auth/google/callback` (and `https://<your-domain>/api/auth/google/callback` for production).
3. Put the client ID and secret in `.env.local` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then restart.

Locally, `/login` also offers a development sign-in that takes any email; it is switched off in production builds.

On Vercel, uploads are stored in a private Blob store (set `BLOB_READ_WRITE_TOKEN` by connecting one) and the database is `DATABASE_URL`. Vercel caps a request at 4.5 MB, so set `MAX_UPLOAD_MB=4` and `NEXT_PUBLIC_UPLOAD_LIMIT_MB=4` there.

## Configuration

Everything is optional. Put values in `.env.local`.

| Variable | Default | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | (none) | Turns on Claude for generation and grading. Without it, PrepKit uses its built-in offline engine. |
| `AI_MODE` | `auto` | Set to `offline` to force the offline engine even when a key is set. |
| `AI_MODEL_FAST` | `claude-haiku-5-5` | Model for quick tasks (grading, flashcards). |
| `AI_MODEL_SMART` | `claude-opus-5-5` | Model for topic breakdowns and the interviewer. |
| `AI_DAILY_TOKEN_LIMIT` | `2000000` | Per-workspace daily token cap. |
| `DATABASE_URL` | (none) | Use a hosted Postgres (Neon, Supabase, …) instead of PGlite. Migrations run on startup. |
| `DATA_DIR` | `.data` | Where PGlite and uploaded files are stored. |
| `MAX_UPLOAD_MB` | `15` | Per-file upload limit. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | (none) | Google sign-in credentials (see above). |
| `APP_URL` | request origin | Public URL used for the Google redirect, e.g. behind a proxy. |
| `AUTH_TEST_LOGIN` | `0` | `1` enables the email-only sign-in in a production build. For automated tests only. |

## Testing

```bash
npm test            # unit + database tests (Vitest)
npm run test:e2e    # browser tests (Playwright); builds the app and runs it on port 3210
npm run typecheck
```

- Unit tests sit next to the code (`src/**/*.test.ts`). They cover text processing, chunking, file checks, FSRS scheduling, the study plan, input validation and the offline engine.
- `src/lib/mock/session.db.test.ts` runs the mock interview against a throwaway embedded Postgres.
- `e2e/` drives the real UI with the offline engine and a separate `.data-e2e` database. First time only: `npx playwright install chromium`.

## Layout

- `src/app/(app)`: pages (dashboard, prep spaces, learn, flashcards, quiz, mock, schedule, review)
- `src/app/api`: route handlers
- `src/lib/kit/pipeline.ts`: background job that parses material and builds the kit
- `src/lib/ai`: Claude generator and prompts; `src/lib/offline`: the no-key fallback engine
- `src/lib/db`: Drizzle schema; migrations live in `drizzle/`

After changing the schema, generate a migration with `npx drizzle-kit generate`.
