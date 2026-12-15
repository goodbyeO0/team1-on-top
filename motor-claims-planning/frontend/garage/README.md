# 5. Give the repairer one meaningful job

**Screens:** officer detail includes Assign garage; /garage lists assigned jobs with a small estimate form. The customer reports damage. The garage supplies repair evidence. The officer owns the claim decision.

1. O1 takes the father's claim, selects G1 from GET /api/garages and assigns it. Assignment is allowed once on an open claim under that officer. Record who assigned it and when.
2. Switch to G1. Show claim reference, vehicle, incident type and damage description. Enter “Replace damaged door trim” and RM 450.00. Convert the decimal input to 45000 sen and validate a positive integer on the server.
3. Save one estimate against the assigned claim version. The officer and customer see the amount and note in the tracker. Claim status stays the same. G2 sees an empty list for this job and cannot access it by ID.

**Done when:** refreshing preserves the estimate and timeline. Do not make the estimate a prerequisite for a customer reply or officer decision. The second repairer, a terminal claim and a duplicate estimate must all be refused.
