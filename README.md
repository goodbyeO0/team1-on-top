# Claims Express — Motor Insurance Claims

**Problem chosen:** Problem A — Claims Express

Claims Express is a local-only web application for motor insurance incident reporting, claim tracking, and urgency-based claims handling. A policyholder can report an accident (with AI chat guidance or via a manual form) and follow its progress like a parcel tracker, a claims officer can triage urgent cases through a guarded workflow, and an assigned repair garage can submit a repair estimate.

All accounts, vehicles, policies, coverage rules, and claims in this repository are **fictional demo data**.

---

## Main Features

### Customer (`/login`, `/register`, `/`, `/policies`, `/report/[draftId]`, `/claims`, `/claims/[claimId]`)
- **Account registration & login:** New customers can self-register at `/register` (automatically receiving one starter fictional motor policy, `START-MOTOR`) or sign in at `/login`.
- **AI chat front door (`/`):** Ask what might be covered (`guide` mode) or ask the assistant to prepare a draft report (`prepare` mode). The AI only proposes fields; it never submits claims or changes claim status.
- **Unified editable report (`/report/[draftId]`):** Both AI-prepared drafts and manual reports (`/report/new`) use the same form, validation, and deterministic coverage hint engine (`INPUT`, `PERIOD`, `BENEFIT`, `DRIVER`, `MATCH`). Policyholder and actual driver are kept as separate fields (supporting borrowed-car scenarios).
- **Optional photo evidence:** Upload synthetic JPEG or PNG photos (up to 5 MiB each, validated by file signature) stored privately in SQLite. Photos are never sent to the AI model.
- **Explicit review & idempotent submit:** Customers review a summary and confirm before submission; double-clicks or retries return the original claim without creating duplicates.
- **Parcel-style claim tracker (`/claims`, `/claims/[claimId]`):** View current status, chronological history, officer questions with an inline reply box, repair garage estimates in MYR, and the final approval/rejection reason.
- **Status-change notifications:** In-app toast notifications alert customers and officers when another actor updates a claim.

### Claims Officer (`/officer`, `/officer/[claimId]`)
- **Urgency-ordered queue:** Open claims are sorted on the server with `high` priority first (vehicle not drivable), then oldest submission first, then claim ID.
- **Guarded status workflow:** Server-side state machine enforces `Submitted -> In Review -> Info Requested -> Approved / Rejected`. Impossible jumps, wrong assignees, blank reasons, and stale writes return `403`, `409`, or `422` without modifying data.
- **Case actions:** Take an unassigned claim, ask the customer for more information, assign a repair garage, and approve or reject with a mandatory reason after the customer replies.

### Repair Garage (`/garage`)
- **Scoped job list:** Each garage only sees claims explicitly assigned to it, showing claim reference, vehicle, incident type, and damage description.
- **Repair estimate submission:** Submit one estimate (MYR amount converted to positive integer `amountSen` and validated server-side) plus a note. The estimate appears in both officer and customer views without changing claim status.

### Architecture & Security
- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, SQLite (`better-sqlite3` in WAL mode), Zod, and OpenAI Responses API (`store: false`, structured outputs).
- **Access control:** `scrypt`-salted passwords, opaque `HttpOnly` + `SameSite=Strict` session cookies (stored as SHA-256 hashes with 2-hour expiry), server-derived actor roles, same-origin checks on write requests, and strict input schemas that reject unexpected fields.

---

## Demo Accounts

All demo credentials below belong to the local fictional dataset in `motor-claims-planning/data/demo.sql`. For a live stage demo, open three separate browser profiles and sign in as the primary accounts (`father`, `officer.blue`, and `garage.glass`).

| Role | Actor | Username | Password | Seeded scope |
|---|---|---|---|---|
| Customer (primary) | Demo Father (`C1`) | `father` | `FatherDemo1!` | Owns `P1` (`DEMO-CAR-A`: collision + windscreen, permitted drivers) and `P2` (`DEMO-CAR-B`: collision only, holder only); claim `CL10` (normal priority) |
| Customer (scope test) | Demo Neighbour (`C2`) | `neighbour` | `NeighbourDemo2!` | Owns `P3` (`DEMO-CAR-C`: collision + windscreen, permitted drivers); claim `CL11` (high priority, not drivable) |
| Claims Officer (primary) | Officer Blue (`O1`) | `officer.blue` | `BlueDemo1!` | Open claims queue (`/officer`) |
| Claims Officer (scope test) | Officer Green (`O2`) | `officer.green` | `GreenDemo2!` | Open claims queue (`/officer`), used to verify assignment/ownership boundaries |
| Repair Garage (primary) | Demo Glass & Body (`G1`) | `garage.glass` | `GlassDemo1!` | Assigned repair jobs (`/garage`) |
| Repair Garage (scope test) | Demo Repairs (`G2`) | `garage.repair` | `RepairDemo2!` | Assigned repair jobs (`/garage`), isolated from `G1` jobs |

### Live Self-Registration Examples
On a fresh database, these fictional customer accounts are intentionally unassigned so you can demonstrate `/register` live:
- **Display name:** `Demo River` | **Username:** `river.demo` | **Password:** `RiverDemo3!`
- **Display name:** `Demo Lake` | **Username:** `lake.demo` | **Password:** `LakeDemo4!`

Registering creates a customer session and one starter policy (`START-MOTOR`) with collision and windscreen cover and permitted-driver eligibility. Staff accounts (officers and garages) use `/login` only.

---

## How to Run Locally

### Prerequisites
- Node.js 20+ and npm

### 1. Install dependencies
```sh
npm install
```

### 2. Configure environment variables (optional for offline manual mode)
Copy `.env.example` to `.env` (`.env` is git-ignored; never commit API keys):
```sh
cp .env.example .env
```
Edit `.env`:
```dotenv
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-6.2-sol
CLAIMS_DB_PATH=.local/claims.sqlite
```
If `OPENAI_API_KEY` is omitted, AI chat returns a graceful fallback with a direct link to manual reporting, and every other workflow continues to work offline.

### 3. Start the local server
```sh
npm run dev -- --hostname 127.0.0.1
```
Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The SQLite database at `.local/claims.sqlite` is automatically created and seeded from `motor-claims-planning/data/demo.sql` on first request.

### 4. Reset the demo database
To wipe local changes and restore the clean initial seed at any time:
```sh
npm run db:reset
```

### 5. Run checks and automated tests
- **Unit tests (coverage rules & priority):**
  ```sh
  npm test
  ```
- **API acceptance suite (auth, drafts, photos, transitions, concurrency, garage, security):**
  ```sh
  npm run build
  CLAIMS_DB_PATH=/tmp/claims-test.sqlite CLAIMS_NOW=2026-12-15T02:00:00Z npx next start -H 127.0.0.1 -p 3010
  # In a second terminal:
  npm run test:api
  ```
- **Lint:**
  ```sh
  npm run lint
  ```

---

## Known Limitations

- **Local-only demo:** Designed to run on `127.0.0.1` with a single local SQLite file (`.local/claims.sqlite`), not for public hosting or multi-node deployment.
- **AI chat connectivity:** Conversational drafting calls the OpenAI Responses API from the server and requires `OPENAI_API_KEY` plus internet access. Manual intake, tracking, officer triage, and garage estimates work completely offline.
- **Single clarification & estimate round:** The workflow supports one information request/reply round per claim (`In Review -> Info Requested -> Approved / Rejected`) and one repair estimate per assigned garage, matching the scoped demo flow.
- **Polling notifications:** Status-change toasts poll `/api/claims` every 15 seconds while a tab is active; email, SMS, and push notifications are not implemented.
- **Synthetic domain rules:** Policy schedules, coverage hints, and repair estimates are simplified demo models. Payout settlement, repair appointment booking, email password reset, OAuth, and real KYC/identity verification are out of scope.

---

## Planning & Supporting Documents

- Planning overview: [`motor-claims-planning/README.md`](motor-claims-planning/README.md)
- HTTP API contract: [`motor-claims-planning/api/openapi.yaml`](motor-claims-planning/api/openapi.yaml)
- Acceptance test matrix: [`motor-claims-planning/qa/TEST-CASES.md`](motor-claims-planning/qa/TEST-CASES.md)
- Demo runbook: [`motor-claims-planning/qa/DEMO.md`](motor-claims-planning/qa/DEMO.md)
