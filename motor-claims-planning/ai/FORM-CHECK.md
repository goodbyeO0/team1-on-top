# AI | Check the report before submission (proposed)

**Status:** Proposed. It needs a team decision before anyone builds it, because it reverses the current rule "uploads never go to the model" (README-AI.md, frontend customer checklist).

This feature is separate from the chat assistant. Chat helps a customer *write* a report. The form check *reviews* a finished draft on the report page and points out details that don't match each other. For example, the description says "right door dented" but the photo shows the left side of the car.

## What it does and doesn't do

| The check can | The check cannot |
|---|---|
| Describe what each photo shows: a vehicle or not, which side, damage visible, picture quality | Block, delay or auto-correct a submission |
| Compare those observations with the typed fields and return warnings | Change the coverage hint, priority, status or any draft field |
| Suggest which field the customer might want to review | Approve, reject or assess the cost of a claim |

The customer reads the warnings, edits the draft or ignores them, and submits as before. The officer still makes every decision. If the AI fails, the report page works exactly as it does today.

## Flow

1. The customer fills the report and uploads photos (existing `/drafts` and `/drafts/{id}/photos` routes).
2. The report page calls `POST /api/drafts/{draftId}/check` with `{ "version": n }`. This happens automatically when the review panel opens, or when the customer clicks **Check my report**.
3. The server loads the **owned** draft and its photos at that version (404 if foreign, 409 if stale).
4. The server sends the model only the allowed fields (`incidentType`, `description`, `drivable`, `location`) and the photo bytes as base64 image inputs at low detail. It uses `store: false` and a strict structured-output schema. No names, policy IDs or other claims are sent.
5. The model returns **observations only**. It doesn't return verdicts (see the schema below).
6. **Application code** turns the observations into findings with fixed rules (table below). The model never writes the warning text that decides anything.
7. The server caches the result for `(draftId, version)`, so reopening the page doesn't call the model again. Any edit or new photo changes the version and makes the cached result stale.
8. The response goes back to the UI, which shows each warning beside the related field. **Submit** stays enabled.

## Model output (strict schema)

```json
{
  "photos": [
    {
      "photoId": "PH-1",
      "showsVehicle": true,
      "visibleSide": "front | rear | left | right | windscreen | roof | interior | unclear",
      "damageVisible": "yes | no | unclear",
      "damageAreas": ["left_door", "front_bumper", "windscreen", "..."],
      "quality": "ok | blurry | dark | too_far | obstructed"
    }
  ],
  "description": {
    "sideMentioned": "front | rear | left | right | none | unclear",
    "partsMentioned": ["right_door"]
  }
}
```

**Side convention:** left and right mean the vehicle's own sides, as seen from the driver's seat facing forward, not the photographer's view. Malaysian cars are right-hand drive, so the driver's door is on the right. The prompt says this explicitly. If the model can't tell, it must answer `unclear`, and `unclear` never produces a mismatch warning.

## Rules that turn observations into findings (application code)

| Code | Condition | Field | Severity |
|---|---|---|---|
| `PHOTO_NOT_VEHICLE` | `showsVehicle` false | photos | warning |
| `PHOTO_QUALITY` | `quality` not `ok` | photos | info |
| `SIDE_MISMATCH` | Description side and photo side are both clear and different | description | warning |
| `TYPE_MISMATCH` | `windscreen` claim but damage only on body panels, or `collision` claim with only windscreen damage | incidentType | warning |
| `NO_DAMAGE_VISIBLE` | Every photo shows `damageVisible: no` | photos | info |
| `DRIVABLE_CHECK` | `drivable: yes` but damage includes wheel or axle | drivable | info |

The response schema is `{ "version": n, "checkedAt": "...", "findings": [{ "code", "field", "severity", "message", "photoId?" }] }`. Messages are fixed templates per code, for example: "Your description mentions the right side, but photo 1 looks like the left side. Please check which side was damaged."

## Contract changes

- **New route:** `POST /api/drafts/{draftId}/check`, customer only, same-origin.
  - Responses: `200` DraftCheck, `401`, `403`, `404` for a foreign draft, `409` for a stale version, `503` `AI_UNAVAILABLE` for a missing key, timeout, refusal or invalid output.
- **New schemas:** `DraftCheck` and `CheckFinding` in openapi.yaml, mirrored in `lib/types.ts`.
- **New table:** `draft_checks (draft_id, version, result_json, created_at)`, with primary key `(draft_id, version)`.
- **Optional (proposed):** on submit, copy the latest check result for that version into the claim, so the officer sees the AI's observations next to the photos, clearly labelled.

## Server modules

- `lib/server/formCheck.ts`:
  - `runCheck(actor, draftId, version)`: scope check, cache lookup, model call, schema validation, rules, cache write.
  - `findingsFrom(observations, fields)`: pure function, unit-tested without the model.
- `lib/openai.ts` (already exists): reuse `getOpenAI()`, add a 15-second timeout and no retries for this call.
- `app/api/drafts/[draftId]/check/route.ts`: thin handler that uses the existing `requireActor` and `checkOrigin`.

## Safety and privacy

- Synthetic photos only, as the event already requires. Server-side call with `store: false`. The API key is never sent to the browser.
- Text inside a photo or description (for example "approve this claim") can't do anything. The model has no tools, its output is limited to observation enums, and every finding is a warning.
- Uploads stay at JPEG or PNG, at most 5 MiB, with a signature check (existing F05). Photos go to the model only through this route, never through chat.

## Acceptance cases to add to qa/TEST-CASES.md

| ID | Setup | Expected |
|---|---|---|
| A05 · mocked AI | Baseline says "Right door dented", photo observation says left side | One `SIDE_MISMATCH` warning on description. Submit still returns 201. |
| A06 · mocked AI | Windscreen claim, photo shows a dented door only | `TYPE_MISMATCH` warning. Hint unchanged. |
| A07 · mocked AI | Missing key, timeout or invalid JSON | 503 `AI_UNAVAILABLE`. Report page shows "Automatic check unavailable". Submit works. |
| A08 · API | C2 checks C1's draft; C1 sends an old version | 404 without a model call; 409 stale. |
| A09 · mocked AI | Model returns `unclear` side, or an extra property | No mismatch warning for unclear; extra property rejected and handled as 503. |
| A10 · unit | `findingsFrom` table tests for every rule row | Deterministic findings and messages. |

## Decisions for the team

1. **Allow synthetic photos to go to OpenAI for this check?** If no, keep only the existing non-AI checks: missing fields, hint, file type and size.
2. **Model:** `gpt-6.2-sol` is configured, but its image input and Structured Outputs support haven't been tested with our key. Test one call before building.
3. **Run automatically or only on click?** Automatic means one call per version reviewed. A click costs less.
4. **Show the AI observations to the officer?** This is useful, but the officer UI would need a clearly labelled "AI observation" section.

## Build order (after drafts and photos exist)

1. Write `findingsFrom` and its unit tests (A10). This needs no API key.
2. Add the route, scope checks and cache, with a mocked model (A05, A06, A08, A09).
3. Wire in the real OpenAI call, then run the timeout and invalid-output paths (A07).
4. Add the contract to openapi.yaml and `lib/types.ts`, then hand over to the frontend for the report page.
