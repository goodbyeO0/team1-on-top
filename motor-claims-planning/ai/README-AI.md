# AI | Make chat the front door

**Entry:** app/page.tsx. Show “Tell us what happened” with a text box and a visible manual report link. Make the first turn helpful even before the customer knows their policy or asks for a draft.

| Speaker | Example on stage | App action |
|---|---|---|
| Father | “My son had an accident in my car. What can I claim?” | Show the two vehicles on his account. Ask which car and when it happened. Keep father as reporter. |
| Father | “Car A, today at 8 am. He borrowed it with my permission.” | With collision confirmed, show the P1 collision benefit and explain the officer will review. Offer Open report or Prepare my report. |
| Father | “Can you fill it in?” | Start or reuse an owned draft. Ask for the son's demo name, location, what happened and drivability. Offer Add photo and Skip. |
| Father | “Demo Son. Demo Bay 3. Another car hit the left door. It still drives.” | Present the collected facts and Review report. The button opens /report/[draftId]. |
| Father | Corrects left door to right door and clicks Submit | Persist the correction, create the claim, show its tracker. |

**Data path:** browser → POST /api/chat → session-scoped policy and draft lookup → server-side OpenAI Responses API → schema validation → application coverage rules and a locally constructed action. Give the model the current local date/time for relative dates. Clarify ambiguous times, driver identity or car choice. Never guess an unreported field.

Use the OpenAI server SDK with OPENAI_API_KEY, a configured structured-output-capable OPENAI_MODEL and store:false. Send only the synthetic message, recent turns, allowed vehicle aliases and relevant draft fields. A small strict output schema can contain an intent, nullable extracted fields and one follow-up question. Strip nulls before producing the HTTP response. Inject the authoritative hint and render coverage text from its result and rule IDs. Build buttons from an allowlist; the browser resolves IDs into routes. Uploaded photo bytes, credentials and unrelated claims stay out of prompts.

**Write boundary:** guide mode only answers or links. Prepare mode starts when the customer asks to fill the report or taps Prepare. The UI can then POST a draft and PATCH the allowed, validated fields as the conversation progresses. The server validates policy ownership and merges current version. For a correction, update only the changed field. A model turn has no submit, assign, request or decision tool. No completion call can create a claim. Preserve the draft on timeout, invalid output or refusal; offer Open report. A second attempt starts from persisted fields.

**Done when:** the conversation above works, “submit for me” routes to review, and a missing API key still allows full manual submission. [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses/create) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
