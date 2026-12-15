# 1. Seed the motor book and define the rules

**Build outcome:** both intake paths get the same answer for the same car, date and driver. Run data/demo.sql against a fresh SQLite file. Use the seeded usernames and passwords to sign in. The actor ID and role come from the authenticated session. The first customer screen after login is the chat home.

| Policy | Owner / vehicle | Synthetic terms |
|---|---|---|
| P1 | C1, Demo Father / DEMO-CAR-A | Collision and windscreen. Holder or another driver with permission. |
| P2 | C1, Demo Father / DEMO-CAR-B | Collision only. Holder driving. |
| P3 | C2, Demo Neighbour / DEMO-CAR-C | Collision and windscreen. Holder or another driver with permission. |

These terms exist solely for the demo. All three run 1 Jan–31 Dec 2026 inclusive. Convert occurredAt to the Asia/Kuala_Lumpur calendar date before comparison. Store timestamps in UTC and show local time on screen. For a parked windscreen case, ask who last used the car and label that field accordingly in this demo.

## Registration fixture

The seed includes an unowned product template START-MOTOR. On each successful customer registration copy its dates, collision/glass flags and permitted-driver rule into one new owned policy with a unique vehicle label. The established father and neighbour keep their original three policies. A fresh registration starts with zero claims. Usernames river.demo and lake.demo are examples reserved for the live registration flow and are absent from the initial credentials.

## Coverage hint, separate from claim status

Check in this order. Return the first conclusive result with the listed rule ID and a short plain-language explanation. Recompute whenever the user corrects a fact. Only consider a policy returned by the signed-in user's list.

| Rule ID | Condition | Result |
|---|---|---|
| INPUT | Policy, occurrence time or incident type missing | review, list the missing fields |
| PERIOD | Incident date outside validity | unlisted, show the policy period |
| BENEFIT | Selected benefit absent | unlisted, show the missing benefit |
| DRIVER | Driver relationship missing, other driver lacks confirmed permission, or holder-only rule and another driver drove | review, explain what needs checking |
| MATCH | Listed benefit, in period, and driver rule satisfied | possible, cite vehicle and benefit; officer reviews the report |

A negative or uncertain hint still allows a complete incident report to reach an officer. Never substitute a policyholder's name for an unknown driver. For other drivers the form accepts an explicit “unknown” for permission. A driver name is required for this scoped demo.

## Priority

If drivable is “no”, set high. All other answers get normal. Show the reason beside the badge. Run on the server at submission. Sort high first, then oldest submission, then claim ID. Demo seed CL11 must outrank older CL10. In SQLite use CASE priority WHEN 'high' THEN 0 ELSE 1 END, submitted_at, id.

## Persistence and acceptance

Map rows to the camelCase contract. drafts stores the editable report. A unique claims.draft_id links its immutable submitted snapshot. Photos remain linked to that draft. Use one transaction for each claim write, version check and event insert. Keep separate IDs for reporter (session), driver (incident), assigned officer and garage. Load the seed twice using two fresh databases and verify each yields the same two claims and ordering.
