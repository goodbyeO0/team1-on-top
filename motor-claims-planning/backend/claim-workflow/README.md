# 3. Work claims in urgency order

**Screens:** /officer for the open queue and /officer/[claimId] for details. Show the urgency reason, incident type, age, status and assignee. Make Take claim available for a submitted unassigned item. Server guards run for every route, including direct API calls.

| Current state | Command / actor | Required condition | Next state and history |
|---|---|---|---|
| Editable report | Submit / owner | Current version, complete fields, explicit review | submitted, customer and timestamp |
| submitted | Take / officer | Unassigned | in_review, assign current officer |
| in_review | Request info / assigned officer | Nonblank question | info_requested, display question |
| info_requested | Reply / customer owner | Matching unanswered request | info_requested, display answer as an activity |
| info_requested | Approve or reject / assigned officer | Request answered, nonblank reason | approved or rejected, display reason |

**Demo interpretation:** follow the sequence printed in the brief. Keep the status at Info Requested after the answer and show a “Customer replied” activity and badge, so the officer knows it is their turn. The demo supports one clarification round. Direct decisions from In Review and changes after a terminal decision return 409.

Each successful mutation increments claim.version and appends a timestamped event with actor. Status events record from/to; for creation omit fromStatus. Activity events omit both status fields. Never emit a history entry for a rejected command. Check identity and role, then ownership, state and version in the same write transaction. When two officers take the same claim, exactly one transaction wins. Return 409 on a stale view and offer refresh.

**Acceptance:** run the seeded queue, take CL11, ask one question, answer as C2, then decide with a visible reason. Repeat with the other decision on a separate claim.
