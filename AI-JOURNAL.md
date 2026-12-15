# AI Working Journal — Claims Express

> **Note:** `AI-JOURNAL.md` was added to `.gitignore` in commit `78745da` as a local file and was not committed before hand-in. This journal was compiled from the repository's Git commit history (`main`, `backend-dev`, and `muna`), planning docs, and recorded verification notes on 15 December 2026. Only verifiable actions, commit messages, and recorded decisions are listed below.

---

## Summary of Notable Overrides & Decisions

- **Deferred AI photo-to-model form check (`motor-claims-planning/ai/FORM-CHECK.md`):** AI drafted a detailed proposal to send uploaded claim photos to OpenAI for mismatch warnings. The team kept it as a proposal and did not implement it because it would reverse the agreed privacy/safety boundary ("uploads never go to the model") and needed team sign-off plus vision model verification first.
- **Removed demo accounts panel from `/login` (`dd22d1d`):** The initial AI-built login page included a visible demo accounts panel; Munaafifah overrode that choice and stripped the panel (-37 lines) so the login page stays clean while demo credentials live in `README.md`.
- **Fixed Next.js server wrapper and SQLite path tracing (`9539e29`):** During backend integration, caught and fixed two framework-specific issues: rethrowing Next.js internal errors inside `lib/server/http.ts` and marking `process.cwd()` with `/* turbopackIgnore: true */` in `lib/server/db.ts` to prevent whole-project tracing.
- **Un-ignored `AI-JOURNAL.md`:** Commit `78745da` added `AI-JOURNAL.md` to `.gitignore`; removed that ignore rule so the journal is tracked in the public repository as required for hand-in.

---

## Planning & Architecture Decisions (Requested by: izhan)

| What izhan asked or decided | Outcome and reason |
|---|---|
| Chose Problem A and asked for a motor claims app with chat as the customer’s first screen. | Specified collision and windscreen reporting. In the main scenario, the father owns the policy and his son drove the car. The report needs to capture both people correctly. |
| Asked for AI to prepare the report and guide the customer to the right page. | Kept submission as an explicit customer action. The father can correct details on the report page before submitting. The officer makes the claim decision. |
| The AI asked about a guided chat or local model; izhan directed it to use the OpenAI API. | The design uses a server-side OpenAI call with synthetic facts. The app and database run locally. Whether the organizers permit external inference remains an open question for the advisor. |
| Shared the existing Next.js repo and requested separate frontend, backend, and AI READMEs. | The AI checked the starter and tailored the tasks to its npm setup and root `app/` directory. Requested downloadable files so the team can upload them directly. |
| Asked whether dummy data should be stored in READMEs or SQLite. | The AI recommended SQLite for accounts, policies, claims, estimates, and history because all three roles update or read the same case. It supplied a runnable seed. |
| Added simple authentication, then requested registration with dummy data. | The AI specified login, logout, customer registration, a fictional sign-up identity, and a starter policy. This lets the team demonstrate a new customer who can immediately try the claims flow. |

---

## Chronological Entries

### 1. Project bootstrap, planning pack & journal format (`c43300a`, `ae01d64`, `3b91a43` — 09:49–10:16)
**Requested by:** izhan
**Request:** Set up the Next.js 16.5.1 starter project, add the Claims Express planning pack (`motor-claims-planning/`), and configure `AGENTS.md` with AI working rules.
**AI contribution:** Created the starter repository, OpenAPI contract (`openapi.yaml`), synthetic SQLite seed (`demo.sql`), role specs, QA test cases (`TEST-CASES.md`), and `AGENTS.md`.
**Decision:** Accepted by izhan; additionally updated `AGENTS.md` (`3b91a43`) to require `Requested by` attribution and separate `Decision` credit so all team members' interactions are tracked cleanly.
**Verification:** Repository structure and planning docs verified in Git; no application code run yet at this stage.

---

### 2. OpenAI SDK and server-side env setup (`194fbcd`, `4b84463` — 10:23)
**Requested by:** Luckden (with Claude Sonnet 5.5)
**Request:** Set up the OpenAI SDK and environment configuration for the backend.
**AI contribution:** Added the `openai` package, created server-only helper `lib/openai.ts`, added `.env.example`, and allowed `.env.example` in `.gitignore`.
**Decision:** Accepted by Luckden; kept `OPENAI_API_KEY` server-only and ensured `getOpenAI()` returns `null` when unset so manual reporting stays functional without an API key.
**Verification:** Not explicitly recorded in commit `194fbcd`.

---

### 3. Consolidate frontend specifications (`e5a5771` — 10:51)
**Requested by:** Munaafifah (with Claude Opus 5.5)
**Request:** Align frontend docs with `openapi.yaml` and merge separate customer and garage walkthroughs into one reference.
**AI contribution:** Merged `frontend/customer/README.md` and `frontend/garage/README.md` into `motor-claims-planning/frontend/README-FRONTEND.md` and aligned payload details with the OpenAPI contract.
**Decision:** Accepted by Munaafifah to keep a single authoritative frontend spec.
**Verification:** Spec alignment checked against `openapi.yaml` and backend docs.

---

### 4. Frontend API client, mock layer, and all role screens (`47262d6`, `a362b50`, `e054721` — 10:51–10:52)
**Requested by:** Munaafifah (with Claude Opus 5.5)
**Request:** Build the TypeScript contract types, API client with mock fallback, shared mobile-first UI components, and all customer, officer, and garage pages.
**AI contribution:** Added `lib/types.ts`, `lib/api.ts`, `lib/mock.ts` (`NEXT_PUBLIC_USE_MOCKS=1`), `lib/session.tsx`, `lib/format.ts`, `components/AppHeader.tsx`, `components/ui.tsx`, and screens for `/login`, `/register`, `/` (chat home), `/policies`, `/report/new`, `/report/[draftId]`, `/claims`, `/claims/[claimId]`, `/officer`, `/officer/[claimId]`, and `/garage`.
**Decision:** Accepted by Munaafifah; building against an in-browser mock matching `openapi.yaml` allowed the frontend and backend tracks to progress in parallel without blocking.
**Verification:** Verified with the in-browser mock API; full live-backend verification deferred until backend merge.

---

### 5. Claim status-change toast notifications (`70fdff1`, `e92abc9` — 10:59–11:14)
**Requested by:** Munaafifah (with Claude Opus 5.5)
**Request:** Add in-app notifications when another actor updates a claim.
**AI contribution:** Added `components/Notifications.tsx` and `lib/notify.ts`, polling `GET /api/claims` every 15 seconds while the tab is visible and comparing claim versions to surface toast alerts.
**Decision:** Accepted by Munaafifah; chose lightweight polling over WebSockets to stay within the three-hour scope.
**Verification:** Integrated cleanly into `app/layout.tsx` and merged to `main`.

---

### 6. SQLite database, auth routes, policies API & AI form-check proposal (`da0993e`, `72e71dc` — 11:04–11:12)
**Requested by:** Luckden (with Claude Opus 5.5)
**Request:** Implement SQLite persistence, session-based authentication, policies endpoint, DB reset script, and draft a design for an AI report consistency check.
**AI contribution:** Built `lib/server/db.ts` (auto-seeding WAL-mode SQLite), `scripts/db-reset.mjs`, `lib/server/auth.ts` (`scrypt` + SHA-256 2-hour sessions), `lib/server/http.ts` (Zod validation + same-origin write checks), `lib/server/policies.ts`, `/api/auth/*`, `/api/policies`, and proposed `motor-claims-planning/ai/FORM-CHECK.md`.
**Decision:** Accepted by Luckden for SQLite, auth, and policies. **Challenged / Deferred:** `FORM-CHECK.md` was kept strictly as a proposal and not implemented because sending uploaded photos to OpenAI reverses the team's rule that uploads never go to the model.
**Verification:** Recorded in commit `72e71dc`: `tsc`, `lint`, `build`, and API checks `U01–U03`, `L01–L03`, `BE1`, `S01` (401/403) passed on a fresh database.

---

### 7. Drafts, photos, claims workflow, garage APIs & automated tests (`9539e29` — 11:26)
**Requested by:** Luckden (with Claude Opus 5.5)
**Request:** Implement remaining backend routes (drafts, photo uploads, idempotent submission, guarded officer/customer transitions, garage assignment and estimates), pure coverage/priority rules, and automated tests.
**AI contribution:** Implemented `lib/server/drafts.ts`, `lib/server/claims.ts`, `lib/server/rules.ts`, `lib/server/schemas.ts`, all remaining `app/api/**` handlers, unit tests (`tests/rules.test.mjs`), and 38 API acceptance checks (`tests/api.acceptance.mjs`).
**Decision:** Accepted by Luckden, with targeted fixes to rethrow Next.js internal errors in `lib/server/http.ts` and add `/* turbopackIgnore: true */` in `lib/server/db.ts` to prevent whole-project file tracing.
**Verification:** Recorded in commit `9539e29`: 7/7 unit tests (`npm test`), 38/38 API acceptance checks (`npm run test:api`) on a fresh DB, `tsc`, `lint`, and `build` all clean (browser and chat cases not run in that commit).

---

### 8. Login page cleanup (`dd22d1d`, `a919cec` — 11:33)
**Requested by:** Munaafifah (with Claude Opus 5.5)
**Request:** Remove the demo accounts panel from `/login` so only the sign-in form is displayed.
**AI contribution:** Removed the 37-line demo accounts panel from `app/login/page.tsx`.
**Decision:** Overridden by Munaafifah (replacing the earlier AI-generated demo accounts panel on the login screen); demo credentials remain documented in `README.md` instead.
**Verification:** Checked diff and merged to `main` (`a919cec`).

---

### 9. AI chat draft-assist endpoint (`78745da` — 11:34)
**Requested by:** QadqadK
**Request:** Implement the server-side `/api/chat` endpoint for conversational guidance and draft field extraction.
**AI contribution:** Implemented `app/api/chat/route.ts` and `lib/server/chat.ts` using the OpenAI Responses API with structured outputs, deterministic coverage hints from `lib/server/rules.ts`, strict read-only/propose-only boundaries (no auto-submission or claim mutations), and graceful fallback when AI is unavailable. Also added `AI-JOURNAL.md` to `.gitignore`.
**Decision:** Accepted endpoint implementation (merged into `main` by Luckden in `22e2ebe`); `.gitignore` rule for `AI-JOURNAL.md` was later removed so the journal could be handed in via Git.
**Verification:** Live `/api/chat` endpoint later verified at 11:50 with `gpt-6.2-sol` returning HTTP 200 and deterministic `INPUT` hint.

---

### 10. Local integration, live verification & root `README.md` (`880a230` — 11:44–11:58)
**Requested by:** izhan (with OpenBot)
**Request:** Pull all latest branches without merging, install dependencies, configure local `.env`, verify the running app, write the main `README.md` (including required hand-in sections and demo accounts), and push to `main`.
**AI contribution:** Fast-forwarded `main`, tracked `backend-dev` and `muna`, installed packages (`npm i`), created git-ignored `.env`, verified live login/SQLite seeding and `/api/chat`, ran `npm test`, and authored and pushed `README.md` (`880a230`).
**Decision:** Accepted by izhan; committed only `README.md` to `main` (leaving a 1-line local `package-lock.json` diff uncommitted).
**Verification:** `npm test` passed 7/7 unit tests; live `http://127.0.0.1:3000/login`, `/api/auth/login`, SQLite auto-seed, and `/api/chat` (`gpt-6.2-sol`) verified returning `200 OK`; `README.md` checked free of secrets and restricted branding.

---

### 11. Compile and publish `AI-JOURNAL.md` (12:03)
**Requested by:** izhan (with OpenBot)
**Request:** Compile `AI-JOURNAL.md` from the Git commit history and push it to `main`.
**AI contribution:** Removed `AI-JOURNAL.md` from `.gitignore`, compiled this commit-backed journal covering all team contributors (`izhan`, `Luckden`, `Munaafifah`, `QadqadK`), and pushed to `main`.
**Decision:** Accepted by izhan (explicit request to compile from commits and push).
**Verification:** Checked `AI-JOURNAL.md` for accuracy against `git log --all` and confirmed zero secrets or restricted branding before pushing.
