# PrepKit

[![CI](https://github.com/haybraham360/Prepkit/actions/workflows/ci.yml/badge.svg)](https://github.com/haybraham360/Prepkit/actions/workflows/ci.yml)

Turn your notes into a study kit for an interview or exam. Upload PDFs, Word docs, text or Markdown (or paste notes), and PrepKit builds topic breakdowns, flashcards with spaced repetition (FSRS), quizzes, and a mock interviewer or examiner that grades your answers.

## Running it

```bash
npm install
npm run dev
```

Open http://localhost:3000. No account or setup is needed: each browser gets its own private workspace through a cookie, and data lives in an embedded Postgres (PGlite) under `.data/`. To use the same workspace in another browser, go to Settings → “Open on another device” and enter the one-time code on the other browser.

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
