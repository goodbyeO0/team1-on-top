# Backend | Local claims service

**First milestone:** make the full customer–officer round trip work through the HTTP contract. Use app/api/.../route.ts for Next.js App Router handlers. Keep SQLite and domain rules in server-only modules, e.g. lib/server/db.ts, policies.ts and claims.ts. Use the Node.js runtime. The route handlers derive actors from the session before calling domain functions.

| Ticket | Deliverable | Acceptance |
|---|---|---|
| BE1. Sessions and data | [Seed and coverage rules](data-rules/README.md), GET /policies, POST /auth/register, POST /auth/login, GET /auth/me, POST /auth/logout | C1 sees two cars, C2 sees one. A supplied owner or role field is rejected. |
| BE2. Report intake | Create/read/patch draft, upload and retrieve photos, submit with explicit confirmation | Partial draft persists. Submission freezes it. Retrying returns the original claim. |
| BE3. Queue and tracking | List scoped claims, load claim, timeline and question/answer data | Priority and tie order stable. A fresh session can reload the same history. |
| BE4. Officer and customer commands | [Guarded workflow](claim-workflow/README.md) plus request/reply and reason | Invalid jumps, stale writes and wrong assignees fail before persisting. |
| BE5. Repair evidence | Officer assigns G1, G1 submits one estimate, timeline reflects it | G2 has no access. Estimate appears in MYR to officer and customer. |

All paths above are relative to /api. The [OpenAPI contract](../api/openapi.yaml) defines the JSON shapes, errors and role for each operation. Share the same rules module with the AI route. No client-supplied role, claimant or priority overrides a server-derived value.

**Transaction pattern:** begin a write transaction, load the scoped record, test guards and expected version, perform the update, append its event, then commit. Roll back all changes on failure. For submit, check for an existing claim on that owned draft before checking the draft version; a confirmed retry returns 200 even after the original success. For new submissions, return 201. Assign a server-generated ID and UTC timestamp.

**Registration:** accept displayName (trimmed, 1–80 characters), username (3–40 letters, digits, periods, underscores or hyphens) and password (8–128 characters). Lowercase the username. Generate fresh server IDs and a random 16-byte salt per account. Use the scrypt settings below. In a transaction insert the customer actor, credentials, one policy copied from signup_product.START-MOTOR and a session; commit before setting the cookie. The policy belongs to that actor and its synthetic vehicle label is DEMO-CAR-<new policy ID>. Duplicate usernames, including case variants, yield 409 CONFLICT with no partial actor or policy. Reject extra role or owner fields. The fixture's public product is a demo convenience. Existing officer and garage accounts authenticate through login.

**Session scope:** look up credentials by normalized lowercase username and verify the password with Node crypto.scrypt (N=32768, r=8, p=3, maxmem=64 MiB, key length 64, decode stored salt from hex). Compare equal-length buffers with timingSafeEqual. On success issue a fresh random 32-byte token. Store only its SHA-256 hex digest, actor ID and two-hour UTC expiry in SQLite. Set claims_session with HttpOnly, SameSite=Strict and Path=/ on loopback HTTP. Each protected request resolves the actor server-side and checks expiry. On logout delete the row and clear the cookie. Use one generic 401 for an unknown username or bad password. Verify write Origin matches the loopback app. A copied foreign ID returns 404; a role with no permission for an endpoint returns 403. A peer officer may inspect a submitted claim but cannot change someone else's assignment. Where frontend shows history, order by the monotonically increasing event sequence.

**Cache and display:** return private, no-store for user-specific reads. Customer list defaults to all their claims; officer list defaults to open claims. An explicit status filters the selected view. Garage job detail is a restricted projection from the garage listing. Use separate session profiles on stage.

**Example submission** (existing reviewed draft, C1 cookie). New response contains summary.id, summary.status=submitted, report, claimant, history, requests and photoIds.

~~~http
POST /api/claims
Content-Type: application/json

{"draftId":"D-demo","version":4,"reviewConfirmed":true}
~~~

**Example stale-write response** (HTTP 409):

~~~json
{"code":"STALE_VERSION","message":"This claim changed. Refresh to see the latest update."}
~~~
