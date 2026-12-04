# Prep AI: conversational practice

Prep AI extends the reference platform with a personal practice workspace and a
working text interview. The new interviewer follows a candidate's answers, with
bounded follow-ups and a saved conversation. The original résumé/LiveKit path
remains available at `/setup`.

## Implemented

- Responsive dashboard with actual session counts, assessed-score summaries,
  searchable history, and filters.
- A `/progress` portfolio with previous interviews, their practice steps,
  score history, and earlier/later answer evidence. Comparisons require the same
  role, mode, experience, duration, and topics. Demo sessions are ungraded.
  A separate fictional sample portfolio demonstrates the layout without adding
  records to personal history. Restore missing browser history by pasting a
  saved practice-session link from the same server.
- General, technical, behavioral, project, and résumé-based practice modes.
  Résumé/JD input is optional except in the explicit résumé mode.
- Role, experience, topics, and duration settings.
- Structured next-turn decisions using the configured LLM adapter, grounded in
  candidate turn IDs. The controller limits probes to three per topic and
  prevents identical questions from repeating.
- Verbatim question/answer history, topic skips, explicit end requests, retry
  handling, revision conflict checks, and transcript export.
- Persistent SQLite sessions, including the original inputs, full conversation,
  and feedback. A Docker volume preserves the database across container recreation.
- Feedback based on the complete conversation, with candidate-answer references
  and targeted practice prompts. Findings with invalid turn references are removed.
- Clearly labeled rule-based demo mode with no technical grade or fabricated
  performance findings. Demo prompts demonstrate the flow, not semantic assessment.

## Local development

Requirements: Node 20+, pnpm, Python 3.11+, and uv. Use separate terminals.

From the repository root:

```powershell
pnpm install --frozen-lockfile
pnpm --filter @deepinterview/shared build
pnpm --filter @deepinterview/ee build
uv --directory apps/agent sync --frozen
```

Start the API from `apps/agent`:

```powershell
uv run uvicorn deepinterview_agent.app:app --host 127.0.0.1 --port 8000
```

Start the web application from the repository root:

```powershell
pnpm --filter @deepinterview/web dev
```

Open http://localhost:3000. With the default mock provider, practice runs in demo
mode. For a real model, select an existing provider and install its optional SDK
(for example `uv --directory apps/agent sync --extra openai`), then configure the
provider, key/base URL, and model in `apps/agent/.env`. Model IDs must be available
to your account/server; do not assume the reference defaults remain available.

To use another API port, pass that port to uvicorn and set `AGENT_API_URL` for the
web process (for example `http://127.0.0.1:8100`). This is server configuration;
credentials are never sent to the browser.

## Storage and access

`PRACTICE_DB_PATH` defaults to `.deepinterview/practice.sqlite3`, relative to the
API's working directory. Keep that directory when restarting the service. Back up
the database if the conversations matter. Docker Compose uses a named volume and
sets the path to `/data/practice.sqlite3`.

The browser keeps a small index of up to 30 session IDs, roles, timestamps, and
summary status. It does not put résumé or answer text in localStorage. Clearing
browser storage removes the index, not the server conversations. A bookmarked
session URL can reopen and reindex a session on the same server.

This first version uses opaque session URLs as capabilities. Anyone with the URL
and access to your server can read that session, including its supplied context.
There is no public session-list endpoint. The API honors `INTERNAL_API_SECRET`
when configured, and the web gateway forwards it server-side. User-owned,
cross-device history and multi-user authorization remain future work; keep the
local service bound to loopback until that deployment is deliberately configured.

## Validation

- Backend regression suite: 237 passed, 1 optional integration module skipped.
- New practice behavior and schema parity checks: 62 passed.
- Web unit tests: 18 passed; shared TypeScript contract tests: 9 passed.
- TypeScript checks and the workspace production build passed.
- Browser checks exercised setup, Redis-related follow-ups, topic skipping,
  finishing, transcript export, and reopening the saved review after an API restart.
  The mobile interview page was checked at
  390 × 844 without horizontal overflow.

Commands:

```powershell
uv --directory apps/agent run pytest -q
pnpm --filter @deepinterview/web test
pnpm --filter @deepinterview/shared test
pnpm --filter @deepinterview/web typecheck
pnpm build
```

## Current limits

Real-model conversation quality and provider latency require a configured model
and scenario evaluation. They have not been verified with a paid provider in this
implementation pass. The new text controller is not yet connected to the original
LiveKit worker. Voice sessions continue through the reference flow. The legacy
study coach's sample flashcards/mastery view are separate from the new session's
persisted practice prompts. UI copy for the new workspace is currently English.

The original `LICENSE` and `NOTICE` remain in the distribution. Product branding
is separate from the required upstream source attribution.
