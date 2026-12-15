## Project instructions

We are building Claims Express, a motor insurance claims app, in this existing Next.js project. The planning documents are in `motor-claims-planning/`. Write application code in the existing project and keep the planning folder for documentation and fixtures.

### Read before starting a task

Start with `motor-claims-planning/README.md`, then read the files relevant to your task.

| Task | Reference |
|---|---|
| Frontend screens and navigation | `motor-claims-planning/frontend/README-FRONTEND.md` |
| Backend, authentication and claim workflow | `motor-claims-planning/backend/README-BACKEND.md` |
| AI chat and report drafting | `motor-claims-planning/ai/README-AI.md` |
| API routes, payloads and responses | `motor-claims-planning/api/openapi.yaml` |
| Test cases and expected results | `motor-claims-planning/qa/TEST-CASES.md` |
| Synthetic accounts, policies and claims | `motor-claims-planning/data/demo.sql` |

### Implementation rules

- Use the existing Next.js App Router project and npm lockfile. Read the installed Next.js guide relevant to the change before writing code.
- Use SQLite for application data. Run the app locally and use fictional data throughout.
- Customers can register and sign in. Use the seeded accounts for garages and claims officers. Derive the role from the authenticated session on the server.
- Chat is the first screen after customer login. Keep manual reporting, policies and claim tracking accessible from that screen.
- Keep the policyholder and the actual driver as separate fields. In the main demo, the father owns the policy and his son drove the car.
- Call the OpenAI API from the server. Chat can explain a coverage hint and prepare a draft. The customer reviews, edits and submits the report. The assigned claims officer makes the decision.
- Enforce claim transitions on the server and save every status change in the claim history. A garage can submit an estimate for its assigned claim.
- Check the relevant acceptance cases after each change. Report which tests actually ran and their results.

### AI working journal

We have five team members. Start every journal entry with `Requested by` so we can track who asked the AI for help.

- Use the team member's name or agreed nickname. If their identity is unknown, ask once and reuse it for that conversation. If someone else takes over, use their name for subsequent requests.
- If another teammate reviews or overrides a suggestion, credit that person separately under `Decision`. Only record a decision and reason they actually gave.
- At the end of each task, include a short, copy-ready entry in your reply using this format.

**Requested by:** [Team member]
**Request:** [What they asked the AI to do]
**AI contribution:** [What the AI suggested or changed]
**Decision:** [Who accepted, challenged or overrode the suggestion, and why; use “Pending” if undecided]
**Verification:** [What was checked and the result; use “Not tested” if applicable]