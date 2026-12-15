# Frontend | Claims Express (Motor)

> Problem A · APAC Engineering Hack-a-thon · 15 Dec 2026
> Aligned with this planning pack: [README](../README.md), [HTTP contract](../api/openapi.yaml), [workflow](../backend/claim-workflow/README.md), [data rules](../backend/data-rules/README.md), [AI](../ai/README-AI.md), [QA](../qa/TEST-CASES.md).
> If this file and `openapi.yaml` disagree, **openapi.yaml wins**.
> Stack: **Next.js 16.5.1 (App Router, root `app/`) + React 19 + TypeScript + Tailwind 4** (already in the repo). Before coding, read `node_modules/next/dist/docs/`.

---

## Tickets

| Ticket | Route | Done when |
|---|---|---|
| FE0 | `/register`, `/login` | Each role lands on its page; a taken username shows an inline error |
| FE1 | `/`, `/policies` | Chat home with manual-report, Policies and My claims links; owned cars shown |
| FE2 | `/report/[draftId]` | Blank and prefilled drafts, corrections, photo or skip, review, explicit submit. Demo Father can file without a photo and fix a wrong driver before submitting |
| FE3 | `/claims`, `/claims/[claimId]` | Status, question and reply, estimate, decision reason, history. Another customer gets Not found by changing the URL |
| FE4 | `/officer`, `/officer/[claimId]` | Urgency order, take, request info, assign garage, decide with reason |
| FE5 | `/garage` | Assigned job and one estimate. Estimate never blocks reply or decision; G2, a closed claim and a second estimate are all refused |

---

## 0. Ground rules

| Rule | What it means for the frontend |
|---|---|
| **Code freeze 12:00** | Stop adding features at 11:30. Make small commits from your own account. |
| **No public hosting** | Run with `npm run dev -- --hostname 127.0.0.1` and open http://127.0.0.1:3000. |
| **No Chubb material** | No Chubb name, logo, colours or wording. The app is called **Claims Express**. |
| **Fake data only** | Only the seeded fictional actors (Demo Father, Officer Blue…). Vehicles are `DEMO-CAR-*`. |
| **No secrets** | `OPENAI_API_KEY` only in server-side `.env.local`. It never appears in client code. |
| **AI never decides** | Chat only proposes fields and answers questions. It cannot submit, assign, request info or decide. |

---

## 1. Users and landing pages

| Role | Demo username / password | Lands on |
|---|---|---|
| Customer: Demo Father (C1, owns P1 and P2) | `father` / `FatherDemo1!` | `/` (chat home) |
| Customer: Demo Neighbour (C2, owns P3) | `neighbour` / `NeighbourDemo2!` | `/` |
| Officer Blue (O1) | `officer.blue` / `BlueDemo1!` | `/officer` |
| Officer Green (O2) | `officer.green` / `GreenDemo2!` | `/officer` |
| Garage: Demo Glass & Body (G1) | `garage.glass` / `GlassDemo1!` | `/garage` |
| Garage: Demo Repairs (G2) | `garage.repair` / `RepairDemo2!` | `/garage` |
| Live sign-up | Demo River / `river.demo` / `RiverDemo3!` (spare: Demo Lake / `lake.demo` / `LakeDemo4!`) | `/` |

**Story:** Demo Father's son (Demo Son) borrows Car A and has an accident. The father reports it. Officer Blue works the claim. The garage adds an estimate. The father follows the whole timeline.

The header in every role layout shows the app name, the signed-in actor's label and a **Sign out** button. It also shows role navigation:
- Customer: Chat · Policies · My claims · Report incident
- Officer: Queue
- Garage: Jobs

---

## 2. Status flow (the server enforces it; the UI only reflects it)

```
submitted → in_review → info_requested → approved / rejected
                              ↺ customer reply (status stays info_requested)
```

| Current | Command / who | Condition | Next |
|---|---|---|---|
| draft | Submit / owner | Complete fields, explicit review, current version | `submitted` |
| `submitted` | Take / any officer | Unassigned | `in_review`, assigned to that officer |
| `in_review` | Request info / assigned officer | Question not blank | `info_requested` |
| `info_requested` | Reply / owning customer | Open request matches | stays `info_requested`, plus a "Customer replied" activity |
| `info_requested` (answered) | Approve or Reject / assigned officer | Reason not blank | `approved` / `rejected` (final) |

The demo supports **one** round of clarification. Deciding straight from `in_review` returns **409**.

**Frontend rules:**
- There is no `allowedNext` in the API. Work out which buttons to show from `status`, the assigned officer (`summary.officerId` compared with `me.id`), and whether the latest request has an `answer`. The server still checks every action.
- Send the latest `version` with every write. On **409 `STALE_VERSION`**, show "This claim changed. Refresh to see the latest update." with a **Refresh** button. Never retry silently.
- On any other 409 or 422, show the server's `message`. If it includes `fields`, show them next to the matching inputs.
- After a successful write, display the data and `version` returned by that response.
- Show status as **text plus colour**, never colour alone.

| Status | Label | Colour |
|---|---|---|
| `submitted` | Submitted | grey |
| `in_review` | In review | blue |
| `info_requested` | Info requested (add a "Customer replied" badge once answered) | amber |
| `approved` | Approved | green |
| `rejected` | Rejected | red |

---

## 2A. Sign-in and role-based access

The backend owns the logic. The frontend builds the screens and handles redirects.

- **Endpoints:** `POST /api/auth/login {username, password}`, `POST /api/auth/register {displayName, username, password}`, `GET /api/auth/me` (returns `Actor {id, role, label}`), `POST /api/auth/logout`.
- **Cookie:** `claims_session`. The server reads it and the browser code never touches it. Nothing goes in `localStorage`.
- **`/login`:** username and password. For any failure show one message: **"Username or password is incorrect."** Show the demo accounts table on the page; they're fictional and local only.
- **`/register` (FE0):** display name (1–80 characters), username (3–40, letters, digits, `.`, `_`, `-`), password (8–128). On **409**, show an inline "That username is taken". On **201**, go straight to `/`; `/policies` then shows one `DEMO-CAR-<id>`.
- **On reload:** call `/api/auth/me`. On **401**, go to `/login`.
- **Responses to handle on every page:** **401** goes to `/login`. **403** shows the "You don't have access to this page" screen. **404** shows "Not found". Never say whether another user's claim exists.
- Never send `role`, an owner, the claimant, `priority` or `status` in a request body. The server rejects extra fields with 400.

---

## 3. Customer screens

### 3.0 Chat home `/` (FE1, see the [AI doc](../ai/README-AI.md))
- "Tell us what happened" text box, with visible links to **Report incident** (manual), **Policies** and **My claims**.
- `POST /api/chat {message, mode: "guide"|"prepare", draftId?, history (max 12 turns)}` returns `{reply, action, proposedFields, hint}`.
- Buttons come only from `action`:
  - `open_report`: open a blank draft
  - `offer_draft`: **Prepare my report**, which switches to `prepare` mode and creates or reuses a draft
  - `review_report`: **Review report**, which opens `/report/[draftId]`
  - `ask`: no button
- In prepare mode, the UI `PATCH`es the draft with the validated `proposedFields` (only fields that changed).
- **Fallback:** on `AI_UNAVAILABLE`, a timeout or no key, show "Chat is unavailable. Use the report form." with a link. The manual flow must work completely without AI.
- Label AI messages: *"AI assistant · An officer makes every decision."*

### 3.1 Policies `/policies` (FE1)
- `GET /api/policies` returns a list of cards showing vehicle, the period (`validFrom`–`validThrough`), Collision ✓/✗, Windscreen ✓/✗, and the driver rule ("Holder or permitted driver" or "Holder only").

### 3.2 Report `/report/[draftId]` (FE2)
- **Report incident** runs `POST /api/drafts` (blank) and then navigates here. Chat prefill uses the same page.
- **Reporter** (read-only) comes from the session: "Reporting as Demo Father".
- **Fields** (`Fields` schema):
  - **Car / policy:** pick from your own policies
  - **Incident type:** `collision` | `windscreen`
  - **When:** local date and time, converted to an ISO timestamp with offset (`+08:00`), not in the future
  - **Where:** location
  - **Description:** 1–2000 characters
  - **Who was driving:** `holder` (prefill the holder's name, editable) or `other` (driver name required, plus permission `yes`/`no`/`unknown`)
  - **Can the car be driven?** `yes`/`no`/`unknown`
  - For a windscreen case on a parked car, label the driver field "Who last used the car".
- Whitespace-only input counts as empty. Show `draft.missing` beside the matching inputs.
- **Save:** `PATCH /api/drafts/{id} {version, fields}`. Always use the returned `version`.
- **Photos (optional):** `POST /api/drafts/{id}/photos` (multipart, `version`, `file`). One at a time, JPEG or PNG only, up to 5 MiB. Show a thumbnail. On **413** or **415**, show the error and keep the form intact. Include a **Skip** option.
- **Coverage hint** (`draft.hint`): `possible` / `unlisted` / `review`, with the explanation and rule IDs. It is a hint, not a decision, and it never blocks submission.
- **Review panel:** reporter, actual driver, incident, car, photos and hint. It updates after every edit.
- **Submit:** a "I've checked this report" checkbox, then `POST /api/claims {draftId, version, reviewConfirmed: true}`. Disable the button while sending. **201** means a new claim and **200** means the same claim from a retry; both open `/claims/[claimId]`.

### 3.3 My claims `/claims` (FE3)
- `GET /api/claims`: own claims with ID, vehicle, type, status badge and submitted time.
- Alert at the top for any claim in `info_requested` with an unanswered request: "CL12 needs your reply".
- Empty state: "You have no claims yet", with a **Report incident** button.

### 3.4 Claim tracker `/claims/[claimId]` (FE3)
- **Header:** ← My claims, claim reference, status badge.
- **Tracker bar:** Submitted → In review → Info requested → Decision.
- **Plain-language status line**, for example "We need a little more information from you."
- **Open question:** show the officer's exact question, a reply box and **Send**. That posts `POST /api/claims/{id}/requests/{requestId}/reply {version, answer}`, then shows "Reply sent". The status stays *Info requested*.
- **Estimate**, when present: "Garage estimate: RM 450.00 · Replace damaged door trim". To display: `amountSen / 100`, formatted as `RM x.xx`.
- **Decision reason** when the claim is approved or rejected.
- **History:** `history[]` in **chronological order by `seq`**, showing `detail`, `actorLabel` and the local time (Asia/Kuala_Lumpur).
- A **Refresh** button, plus a refresh on navigation. No 5-second polling needed.

---

## 4. Officer screens (FE4)

### 4.1 Queue `/officer`
- `GET /api/claims` (open claims by default, plus a status filter). The **server sets the order**: high priority first, then the oldest submission, then the ID. **Don't re-sort it in the browser.** On a fresh seed, CL11 must appear above CL10.
- **Columns:** priority badge with its reason ("Car can't be driven"), claim ID, vehicle, incident type, status, assignee, age.
- **Filters:** Open (default) · Submitted · In review · Info requested · Approved · Rejected.
- At narrow widths the table turns into stacked cards.

### 4.2 Claim detail `/officer/[claimId]`
- **Header:** ID, status, priority with its reason, assigned officer, claimant (reporter) and **actual driver** shown separately.
- **Report:** all `report` fields, photos (`GET /api/photos/{id}`), coverage context and estimate.
- **Requests and answers**, then **History**.
- **Actions** (send `version` each time):

| State | Shown |
|---|---|
| `submitted`, unassigned | **Take claim** → `POST /claims/{id}/take` |
| Assigned to someone else | Read-only: "Assigned to Officer Green" |
| `in_review`, mine | Question box (not blank) → **Request info** → `POST /claims/{id}/requests` |
| `info_requested`, not answered yet | "Waiting for the customer to reply" |
| `info_requested`, answered, mine | Reason box (not blank) → **Approve** / **Reject** → `POST /claims/{id}/decision {outcome, reason}` |
| Open, mine, no garage yet | **Assign garage** (a select filled from `GET /api/garages`) → `POST /claims/{id}/garage {garageId}`. Allowed once. |
| `approved` / `rejected` | "This claim is closed. No further changes are allowed." |

---

## 5. Garage screen `/garage` (FE5)
- `GET /api/garage/jobs` lists the assigned jobs: claim ID, vehicle, incident type, damage description and the estimate if there is one.
- **Estimate form:** amount in RM (decimal input) and a note. Convert to integer sen (`Math.round(rm * 100)`, which must be positive), then `POST /api/garage/jobs/{claimId}/estimate {version, amountSen, note}`. Allowed once per job.
- Empty state: "No jobs assigned to you." G2 sees this for the father's claim.

---

## 6. AI extras (only after sections 3–5 work)
1. **Already part of the core:** chat home with prepare mode (section 3.0).
2. **Bonus A:** a floating "Claim helper" on `/claims/[claimId]`. It needs a new backend route; agree it with the backend first, because it isn't in `openapi.yaml`. "Reply to the officer" only focuses the reply box.
3. **Bonus C:** an officer copilot summary or a drafted question. "Use as question" only fills the textarea.

Panel layout: 380×600 in the bottom-right corner at 900 px and wider; a full-width bottom sheet below 700 px.

---

## 7. What we can and cannot display

**Customer:** may see their own policies, drafts and claims, plus the status, question, estimate and decision reason. Show the officer as "Claims team". **Never show** the priority reasoning used internally, other customers' data, AI "you're covered" promises, or raw errors.
**Officer:** may see the full claim, claimant and driver, priority, history with actor labels, photos and estimate. AI output is labelled "Suggestion only".
**Garage:** sees only the restricted job projection (vehicle, type, damage description, estimate). No claimant details and no history.
**Everywhere:**
- ❌ Chubb branding, real data, keys in client code, `dangerouslySetInnerHTML`, or tokens or passwords in URLs, `localStorage` or logs.
- ✅ The note "Demo app. All data is fictional."

---

## 8. Error-code to UI map

| Code | HTTP | UI |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Go to `/login` |
| `ROLE_FORBIDDEN` | 403 | "You don't have access to this page" |
| `NOT_FOUND` | 404 | "Not found" |
| `BAD_INPUT` | 400 | Generic message; a sign of a frontend bug, so log it during dev |
| `INCOMPLETE_REPORT` | 422 | Highlight `fields`, move focus to the first one |
| `STALE_VERSION` | 409 | Refresh prompt |
| `INVALID_TRANSITION` / `CONFLICT` | 409 | Show `message` (for example "That username is taken") |
| `FILE_TOO_LARGE` / `UNSUPPORTED_FILE` | 413 / 415 | Message under the photo input |
| `AI_UNAVAILABLE` | — | Show the manual-report fallback |

---

## 9. Responsive and accessibility
- Check at **375 px, 768 px and 1280 px** (QA test E03), and with the keyboard only.
- Stack fields at narrow widths and turn the queue into cards. The Submit and decision buttons must never be clipped.
- Every input has a label, including the photo input. Move focus to the first field with an error.
- Every list or detail view has loading, empty, validation and stale states.

---

## 10. Suggested file layout
```
lib/types.ts          // types copied from openapi.yaml components
lib/api.ts            // fetch wrapper: JSON, error→ApiError, 401 redirect
lib/format.ts         // money (sen→RM), KL time, status labels
components/           // StatusBadge, PriorityBadge, Timeline, TrackerBar, RoleHeader, ErrorBanner
app/login, app/register, app/page.tsx (chat), app/policies, app/report/[draftId],
app/claims, app/claims/[claimId], app/officer, app/officer/[claimId], app/garage
```
Build against mock responses that follow `openapi.yaml` first, then switch to the local API.

---

## 11. Demo click path (see [qa/DEMO.md](../qa/DEMO.md))
1. **0:00–0:35:** the borrowed-car problem.
2. **0:35–1:35:** `father` uses chat to pick Car A, prepares a draft, corrects "left door" to "right door" on the report page, and submits.
3. **1:35–2:20:** `officer.blue` shows the queue with CL11 above routine claims, takes the father's claim and asks about the point of impact.
4. **2:20–3:15:** the father replies. The officer assigns `garage.glass`, which enters RM 450. The officer refreshes and approves with a reason.
5. **3:15–4:15:** architecture, one failed-transition test, phone layout.
6. **4:15–5:00:** who did what, commits, the journal and one AI override.

Use three browser profiles (customer, officer, garage).

---

## 12. Frontend checklist before 12:00
- [ ] Login lands each role on the right page. Sign out works. Reload keeps the session.
- [ ] Register Demo River → chat → `/policies` shows one car.
- [ ] Manual report: blank draft → fields → submit. Double-clicking creates one claim.
- [ ] Tracker shows the question, reply, estimate, decision reason and history in order.
- [ ] Queue shows CL11 above CL10. Take → request → (reply) → decide works.
- [ ] Garage estimate shows as RM 450.00 to the officer and the customer.
- [ ] 409 stale and invalid-transition messages appear on screen.
- [ ] Customer opening `/officer` sees the no-access screen; a foreign claim ID shows Not found.
- [ ] The manual flow works with no OpenAI key.
- [ ] Checked at 375, 768 and 1280 px and with the keyboard.
- [ ] No Chubb material, real data or keys. AI journal entry added. Final push done.
