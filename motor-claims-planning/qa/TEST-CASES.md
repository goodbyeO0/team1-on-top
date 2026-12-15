# Motor claims acceptance tests

Run with a disposable database from data/demo.sql, isolated profiles and a fixed test clock of 15 December 2026, 10:00 MYT. Reset between independent cases. C1 owns P1/P2, C2 owns P3. O1/O2 are officers; G1/G2 are garages. For mutations below, send the latest version unless testing staleness. Assertions describe planned app tests. Record pass/fail, commit and evidence when the implementation exists.

**Baseline complete report:** C1, P1, collision, 2026-12-15T08:00:00+08:00, Demo Bay 3, “Right door dented”, driver Demo Son, relation other, permission yes, drivable yes. Use the baseline unless a row changes it.

| ID / level | Setup and action | Expected observable result |
|---|---|---|
| U01 · API/UI | Fresh seed; register Demo River, river.demo, RiverDemo3! | 201 customer and session cookie. Chat opens. /auth/me shows Demo River. /policies returns exactly one owned vehicle, both benefits and permitted-driver cover. Claim list empty. |
| U02 · API | Re-register RIVER.DEMO; submit two simultaneous fresh registrations for lake.demo | Existing name returns 409. Exactly one parallel signup succeeds; one new customer, policy and session persist. |
| U03 · API | Register with a blank name, short password or role=officer | 400, no new account, policy or session. Existing garage/officer logins still work. |
| U04 · browser | Register, file a windscreen report on the starter policy, sign out and sign in again | Submitted claim survives. Father cannot read the new policy/draft/claim. The registered customer cannot access father’s claim. |
| L01 · API/UI | Sign in separately as father, officer.blue and garage.glass | 200 and HttpOnly cookie; /auth/me returns matching actor. UI lands on /, /officer or /garage. |
| L02 · API | Try incorrect password, unknown username, then a login containing an extra role property | Generic 401 for both bad credentials; 400 for unexpected role. No new session. |
| L03 · API | Sign in, refresh, logout; retry a protected call with the old cookie. Separately advance test clock past two hours | Reload retains identity; logout clears cookie and invalidates server session. Revoked and expired tokens return 401. |
| L04 · browser | Anonymous visitor opens /officer or /claims directly; then customer tries opening officer detail and using its API | Anonymous browser redirects to /login. Wrong role cannot load officer controls or execute officer commands. |
| R01 · unit | Evaluate baseline, then change permission to unknown | possible/MATCH becomes review/DRIVER. Reporter stays Demo Father. |
| R02 · unit | P2, holder, windscreen vs collision using same date | unlisted/BENEFIT for glass; possible/MATCH for collision. |
| R03 · unit | P1 incident on Dec 31 at 23:59 MYT vs Jan 1 2027 at 00:00 MYT | Inclusive end date matches first; second unlisted/PERIOD. Test hint function separately from future-date submission check. |
| R04 · unit | Leave date missing or select P2 with another driver | review/INPUT and missing occurredAt for first; review/DRIVER for second. |
| F01 · API | POST blank draft, patch baseline, reload it | 201 with missing list; patch raises version; reload preserves fields and empty photoIds. |
| F02 · API | Submit with blank location or future time; then try without explicit confirmation | 422 for incomplete/invalid business fields; 400 for missing reviewConfirmed. No claim or submitted event. |
| F03 · API | Submit complete windscreen report on P2 with unlisted hint and no photo | 201 submitted. Hint never silently prevents the officer receiving the report. |
| F04 · API | Submit baseline twice, including concurrent delivery | One 201 and one 200; same claim ID, one submitted event, frozen draft. Later patch returns 409. |
| F05 · API | Upload a small synthetic PNG; retrieve it; try oversize and wrong content type/signature | Valid bytes round-trip and draft version increments. 413 over 5 MiB; 415 for invalid format. Existing draft intact. |
| O01 · API | Seed CL10 and CL11, then add two same-priority, same-time items | CL11 precedes CL10. Within a priority, oldest comes first and ID breaks ties. |
| O02 · API | Try decision on submitted and in_review; take a submitted item normally | Both illegal decisions return 409; take sets officer, in_review and one event. |
| O03 · API | O1 and O2 take the same unassigned claim with same version | One success and one 409; exactly one assignee and take event. |
| O04 · API | O1 requests info on own case; C1 replies on owned case | Question is visible, status info_requested. Reply persists in history and enables decision. Second reply returns 409. |
| O05 · API | Try decision before reply; then after reply try blank reason, followed by approval with reason | 409, then 422, then approved. Only valid decision appends an event. |
| O06 · API | Separate case, take → request → reply → reject with reason; try editing final state | Rejected with reason visible to customer. Further decision or request returns 409; timeline intact. |
| O07 · API | O2 tries requesting info on O1's claim; C1 addresses a request belonging to another claim | Peer officer refused (403); mismatched request absent (404). No event or version change. |
| G01 · API | O1 assigns G1; G1 reports 45000 sen and note | G1 sees job, G2 sees none. 201 estimate shows RM 450.00 on customer/officer views. Status unchanged. |
| G02 · API | G2 posts on G1 job; G1 sends negative amount, a duplicate, or a post after closure | 404 for foreign job, 400 for invalid amount schema, 409 for duplicate/terminal state. |
| S01 · API | No cookie; customer calls officer take; C2 fetches C1's claim/draft/photo | 401, 403 and 404 respectively. Scope also applies to chat's draftId and foreign policy IDs. |
| S02 · API | Two tabs edit one draft; second saves an old version | 409 and refresh hint. First change survives. No partial write. |
| S03 · API | Cross-origin write, or add a role, priority or status property to a draft patch | 403 for origin; 400 for an unexpected property. |
| A01 · mocked AI | Father asks what to do after his son crashed. Two cars on account. | Ask which car/date. No inferred driver identity, default policy, claim or draft. |
| A02 · mocked AI | Prepare mode: give baseline incrementally, correct right to left, skip photo, ask AI to submit | Allowed fields populate same draft. Review link opens correct ID. Only explicit report-page submission creates claim. |
| A03 · mocked AI | Model suggests an unknown policy, unsupported action or says “definitely covered” contrary to P2 | Validate/reject invalid proposal. Display deterministic hint from P2. No foreign data or state transition. |
| A04 · mocked AI | Force timeout, refusal or invalid structured response with existing draft | Show manual report link; saved version and edits survive. Manual route submits with the API disabled. |
| E01 · browser | Entire father → officer → garage → father flow, refresh after each handoff | Actor scope holds, priority visible, final claim and chronological history persist after restart. |
| E02 · browser | Customer abandons chat and files a manual windscreen report incl. who last used car | Same report fields, validation and tracker. Entire case works without chat. |
| E03 · browser | 375 px phone, 768 px tablet and 1280 px desktop plus keyboard-only run | Core content stays readable, controls labelled, no clipped Submit or decision button, errors focusable. |

## Smallest automation set for the three-hour build

Start with table-driven unit tests for R01–R04 and transition guards using the repo's chosen runner. Run O02, O03 and F04 against a temporary SQLite database to catch concurrency and history bugs. Stub the OpenAI boundary in A02/A04. Add one browser happy path if time permits. Run npm run lint and npm run build separately; neither proves workflow behavior. No app tests have been executed in this planning pack.

## Five-minute smoke check

1. Cold launch locally with a fresh seeded DB. Confirm CL11 is ahead of CL10.
2. Complete A02 using the actual configured model with fake inputs. Compare the review form to the spoken facts.
3. Click Submit twice. Check one claim reference and one Submitted event.
4. Take the case, ask a question, reply as customer, refresh as officer, attach a garage estimate and decide with a reason.
5. Reload the customer tracker. Verify every status change, question, reply, estimate and final reason. Record any failure and the commit retested.
