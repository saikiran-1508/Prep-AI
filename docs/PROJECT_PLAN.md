# Project understanding and implementation plan

Planning baseline: local commit `bd6d136`, reviewed on 2026-11-16.
Reference: https://github.com/ngoanpv/DeepInterview

This document records the intended changes and the initial implementation scope.
The original README is intentionally left for a later phase. See
[PRACTICE.md](PRACTICE.md) for the implemented text practice path and setup.

## Product goal

Build an AI interview preparation application that behaves like a thoughtful
interviewer. It should listen to the candidate, identify meaningful points in
their answer, ask relevant follow-up questions, and adjust the conversation to
what the candidate actually demonstrates.

A résumé and job description are useful optional context. They must not be the
only way to start an interview or the only source of questions.

Example of the intended experience:

1. Interviewer: "Tell me about a project you worked on."
2. Candidate: "I built an API and used Redis to make it faster."
3. Interviewer: "Which part of the API was slow, and how did you identify it?"
4. Candidate: "The product lookup was making repeated database queries."
5. Interviewer: "Why did you choose caching, and how did you handle stale data?"
6. Candidate explains the implementation.
7. Interviewer asks for a measurement, explores a trade-off, or moves to another
   competency depending on the answer and remaining time.

Follow-ups should respond to evidence in the conversation, one question at a
time. A short, correct answer should not be treated as weak merely for being
short. A long, incorrect answer should not be treated as strong for being long.

## Repository map

| Location | Responsibility |
| --- | --- |
| `apps/web/app/` | Next.js routes: landing, setup, preparation, interview, report, study coach, authentication, and API proxies. |
| `apps/web/components/` | UI for setup, voice interviews, transcripts, reports, study tools, avatars, and the landing page. |
| `apps/web/lib/` | API clients, environment configuration, session parsing/polling, translations, provider helpers, and sample data. |
| `apps/agent/src/deepinterview_agent/prep/` | Reads the résumé and job description, researches the company, identifies gaps, and creates the initial question plan using LangGraph. |
| `apps/agent/src/deepinterview_agent/live/` | Interviewer tools, conversation state, specialist round prompts, difficulty hints, transcript checkpointing, and duration guards. |
| `apps/agent/src/deepinterview_agent/worker.py` | Connects the live voice agent to LiveKit, speech recognition, an LLM, speech synthesis, persistence, and scoring. |
| `apps/agent/src/deepinterview_agent/post/` | Evaluates answers, produces communication feedback and model answers, and assembles the report. |
| `apps/agent/src/deepinterview_agent/coach/` | Study coach prompts and logic, with API routes and a separate voice worker. |
| `apps/agent/src/deepinterview_agent/core/` | Provider adapters, settings, persistence, validation, logging, and tracing. |
| `packages/shared/` | TypeScript/Zod data contracts and generated JSON Schemas, mirrored by Python/Pydantic models. |
| `services/lightrag/` | Knowledge retrieval service. The default backend is in-memory token matching; an optional LightRAG backend is also present. |
| `skills/` | Role and seniority playbooks, question guidance, and rubrics. These are interview content packs. |
| `supabase/migrations/` | Database schema, row policies, and session storage changes. |
| `cli/` | Developer setup and commands for content packs, avatars, and traces. |
| `docs/`, `tests/`, `.github/`, root configuration | Documentation, testing guidance, CI, workspace orchestration, and deployment configuration. |

The web app uses Next.js 16, React 19, TypeScript, and Tailwind CSS 4. The agent
uses Python, FastAPI, LangGraph, and optional LiveKit voice dependencies. pnpm and
Turborepo coordinate the JavaScript workspace; uv manages Python dependencies.

## Current application flow

1. `/setup` collects résumé text or a document, a job description, optional
   company information, language, and a visual persona.
2. A server action requests `POST /api/prep` from the Python API.
3. The API creates a session and runs preparation in a background task.
4. `/session/[id]` polls progress and displays the prepared context.
5. `/interview/[id]` connects to a LiveKit room when configured. The worker runs
   speech-to-text → LLM → text-to-speech. Typed answers also travel through the
   connected room.
6. The worker checkpoints the transcript and saves interview results. On
   shutdown, it requests scoring through `POST /api/score`.
7. `/report/[id]` displays the scorecard and feedback.
8. `/prep?session=...` uses that session's scorecard to request a study plan.

`InterviewContext` is the shared record connecting preparation, the interview,
and scoring. Preserve this boundary while extending the conversation model.

## Reference baseline: what existed and needed work

These findings describe the reference baseline before the new practice path.
They come from source inspection, not live-provider verification. The completed
first implementation and remaining limitations are tracked in `PRACTICE.md`.

| Area | Current implementation | Change needed |
| --- | --- | --- |
| Starting an interview | The UI requires résumé content and a job description. The API contract is also shaped around those fields, although backend quality validation is more permissive. | Add explicit role/topic and experience-based entry paths with optional résumé/JD/company context. |
| Interview conversation | The model has conversational context, but `live/interviewer.py` instructs it to ask the planned question, allow at most one light follow-up, save, and advance. | Make answer-driven probing a first-class part of the interview, while retaining topic coverage and time limits. |
| Follow-up data | Planned questions contain `followups`; answers contain `followups_asked`. The live tool implementation does not explicitly use the planned probes or populate the asked-follow-up field. | Record the questions actually asked, their parent question/topic, and the candidate's verbatim responses. |
| Adaptive difficulty | `live/state.py` uses average saved-answer word counts for its advisory difficulty hint. The setting defaults off. | Use demonstrated understanding, correctness, specificity, and unresolved evidence; avoid length as a quality proxy. |
| Director | The background director observes coverage and can log a difficulty recommendation. It does not control topic selection. | Add a bounded next-action policy for clarify, probe, deepen, change topic, or finish. |
| Assessment | The evaluator uses planned questions and their saved answer records; repeated records for the same question use the last record. | Score the complete relevant exchange, including follow-ups, without overwriting earlier evidence. |
| Interview modes | Technical, coding, and behavioral round prompts exist. The coding round is currently a spoken persona rather than a full code editor/execution workspace. | Offer clear practice modes; scope an editor separately if interactive coding is wanted later. |
| Voice and offline use | Offline mocks support pipeline development. The browser's no-LiveKit interview is a static preview; its text input is disabled. | Clearly distinguish preview from practice. Consider a real text interview API using the same conversation policy before adding voice complexity. |
| History and progress | No main practice dashboard or user session-list endpoint is present. Session reads are by ID. Default persistence is process memory, with optional Supabase storage. | Add durable session history and genuine progress data, with access controls appropriate to the selected identity model. |
| Study coach | Real scorecards can drive study plans. Flashcards and mastery graph components still default to sample content. | Generate and persist exercises and mastery updates from actual interviews. Label sample and unavailable states. |
| Avatars | Rendering/fallback logic exists; catalog media URLs are placeholders. | Prefer a polished voice stage initially. Add real media only if it improves the experience. |
| Branding | UI links, demo domains, and metadata refer to the upstream project. | Replace visible template promotion and project identity after a new name is chosen; retain required source attribution. |

## Proposed architecture changes

Keep the existing web/API/provider separation. Extend it rather than rewriting
the entire project.

### Interview configuration

Introduce an explicit interview configuration containing:

- Practice mode: general, technical, behavioral/HR, project discussion, or
  résumé/job-targeted.
- Target role or topics, experience level, language, and duration.
- Optional résumé, job description, company, and past-session context.

Use the selected mode to build the starting topic map and evaluation criteria.
Do not fabricate a candidate profile or a company when the user provides none.

### Conversation state and next-action policy

Retain the initial question plan as a coverage guide. Add a structured record of
the conversation, including:

- Actual interviewer and candidate turns, stable turn IDs, timestamps, and
  parent question/topic relationships.
- Candidate claims and supporting evidence tied to specific turns.
- Covered competencies, unresolved points, current probe depth, and remaining
  time.
- A validated next action: clarify, probe, deepen, advance, or finish.

Store concise decision labels and supporting evidence references. There is no
need to expose or store a model's private reasoning.

The controller should enforce one spoken question at a time, prevent repeated
probes, honor skip/end requests, distinguish clarification from an answer, and
move on when sufficient evidence or the topic's time/depth budget is reached.
Use a configurable follow-up budget; an initial default of up to three probes
per topic is a proposal to validate, not a final requirement.

Use semantic understanding to select follow-ups, with deterministic state and
budget validation around the model. Avoid adding several blocking model calls
for every spoken turn. Start with one bounded next-turn decision, measure its
latency, and share the policy between text and voice transports.

### Evidence-based reports

Persist verbatim answers separately from model-produced summaries. Evaluate the
whole question/follow-up exchange with the relevant rubric. Feedback should
reference what the candidate actually said and identify what remained
unanswered. Missing evidence should be reported as insufficient evidence, not
silently converted into a failed skill.

## Implementation phases and acceptance criteria

### Phase 1 — Working baseline and interview behavior specification

- Establish a reproducible offline setup and record build/test results.
- Walk through setup → preparation → interview preview → report → coach.
- Define example conversations for technical, behavioral, project-based,
  concise/correct, vague, incorrect, and "I don't know" answers.
- Agree on the first supported practice modes and the interviewer's expected
  behavior before changing the application.

Acceptance: there is a shared, reviewable description of the desired behavior,
and baseline failures are separated from changes we introduce.

### Phase 2 — Conversational interview core

- Extend shared TypeScript/Pydantic contracts with configuration and conversation
  records; regenerate schemas and preserve parity.
- Add a transport-independent controller and structured next-action policy.
- Implement a real text practice path to exercise the behavior without audio
  infrastructure, reusing the selected LLM adapter.
- Preserve existing targeted interview behavior while adding entry without a
  résumé/JD.

Acceptance: a candidate's Redis claim leads to a relevant probe; a different
answer leads to a different probe; strong concise answers are accepted; loops
are bounded; skip/end works; every asked question and answer is retained.

### Phase 3 — Product UI

- Build a coherent, responsive visual system and practice dashboard.
- Redesign setup around practice mode, role/topic, experience, and duration,
  with optional résumé/JD inputs.
- Add an interview workspace with clear listening/thinking/speaking states,
  transcript, elapsed time, skip/end controls, and connection recovery.
- Design report and history screens around actual session data, with readable
  evidence, strengths, gaps, and next actions.
- Keep keyboard navigation, focus states, readable contrast, and reduced-motion
  preferences part of implementation.

Acceptance: the complete practice path works on desktop and mobile, all visible
actions work, and sample data is clearly distinguished from user progress.

### Phase 4 — Voice integration

- Connect the shared conversation policy to the existing LiveKit worker.
- Preserve interruption handling, transcript checkpointing, and duration guards.
- Test silence, microphone denial, reconnection, partial transcripts, and speech
  overlapping a topic transition.
- Validate one real LLM/STT/TTS provider configuration before expanding provider
  combinations. Choose providers and check current model availability then.

Acceptance: the same answer-driven behavior works by voice, and interrupted or
failed sessions retain the evidence captured so far.

### Phase 5 — Reports, persistence, and personalized preparation

- Score the complete exchange and surface evidence in the report.
- Add durable history, ownership/access rules, and session-list support before
  offering multi-user history.
- Build progress views only from comparable, completed interviews; separate
  skill changes from changes in interview difficulty or coverage.
- Replace sample flashcards and mastery with generated, persisted practice
  material tied to actual gaps.

Acceptance: a saved session survives a service restart, its report reflects the
actual conversation, and the study coach targets demonstrated gaps.

### Phase 6 — Branding, documentation, and delivery

- Apply the chosen product name, logo, domains, metadata, and visible copy.
- Remove upstream promotional links and template-specific demo references from
  the product interface.
- Rewrite README/setup documentation for the actual supported application.
- Retain `LICENSE`, `NOTICE`, and relevant source attribution; mark modified
  upstream files as changed when implementing the fork.
- Run the appropriate build, contract, unit, integration, and browser checks.

Acceptance: the product has its own identity and accurate documentation, with
required license notices preserved in the source distribution.

## Validation strategy

Baseline checks completed on 2026-11-16:

- Locked JavaScript workspace dependencies installed successfully.
- Shared-contract and edition-stub package builds passed.
- Web tests: 12 passed across 4 files.
- Shared-contract tests: 6 passed.
- Web TypeScript check passed.

The Python suites, full Next.js production build, browser walkthrough, and real
voice/provider integrations have not been run during this planning pass.

Test behaviors rather than exact generated wording. Cover grounded follow-ups,
no invented candidate claims, correct handling of concise answers, repetition
limits, topic coverage, time budgets, and skipped/unanswered questions. Keep
deterministic tests for state transitions and contract parity. Use scenario
evaluations with a real model for conversational quality; mock tests alone
cannot establish that quality.

For the UI, verify the whole practice path, responsive layouts, keyboard use,
and loading/error/empty states. For voice, measure response latency and verify
the persisted transcript against the real exchange.

## Decisions still open

- Product name and visual identity. DeepInterview remains the working name.
- The first role/topic set; the architecture should support additional packs.
- Persistence/identity approach for the intended audience: single-user local
  use or a hosted multi-user application.
- Provider selection, operating cost, and acceptable voice latency.

These choices do not require throwing away the existing platform. The central
change is to make the interview respond to the candidate's answers, then build
the product experience and feedback around that conversation.
