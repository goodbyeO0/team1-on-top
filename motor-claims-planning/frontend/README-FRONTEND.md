# Frontend | Three roles, one claim

Build in the existing root app/ tree. Keep role navigation visible. Redirect anonymous users to /login. Submit username and password to POST /api/auth/login, then route using the role in its response. Restore the session via GET /api/auth/me on reload. Sign out via POST /api/auth/logout and return to /login. A signed-in customer lands on chat. Officer and garage sessions go directly to their queues.

| Ticket | Route | What must work |
|---|---|---|
| FE0. Register and sign in | /register and /login | Register with display name, username and password. Show the duplicate-username error inline. On 201 go straight to chat; Policies shows one demo car. Existing garage/officer accounts use login. |
| FE1. Customer home and policies | / and /policies | Ask chat for help, open manual intake, see owned cars and fictional cover. [Chat contract and transcript](../ai/README-AI.md) |
| FE2. Report | /report/[draftId] | Render both empty and prefilled reports, allow corrections, photo or skip, confirmation and explicit submission. [Field and validation checklist](customer/README.md) |
| FE3. Tracking | /claims and /claims/[claimId] | Customer sees own list, status, question, reply control, timestamps, estimate and decision reason. |
| FE4. Officer | /officer and /officer/[claimId] | Show urgency first, take, request info, assign garage, decide with reason. [Valid actions](../backend/claim-workflow/README.md) |
| FE5. Garage | /garage | Show assigned vehicle, damage and one estimate form. [Garage walkthrough](garage/README.md) |

Use the shared Draft shape as the report form's initial value. The chat adapter returns proposed fields only. After a prepare request, save the draft, then make the Review report button open that exact draft ID. Show the policyholder as read-only and actual driver in a separate editable field.

Give loading, empty, validation and stale-state views explicit messages. After a successful write, use its returned version and data. When switching role tabs, refresh before taking the next action. Show status as text alongside color. At narrow widths, stack fields and switch the queue to cards. Keep submit reachable with keyboard, preserve focus on field errors and label photo input. Display the signed-in actor and a Sign out button in each role layout. Show one generic error for invalid credentials.

**Handoff:** test the whole route with mock responses from the [HTTP contract](../api/openapi.yaml). Then swap to the local API and run [acceptance cases](../qa/TEST-CASES.md).
