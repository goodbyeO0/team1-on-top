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

At the end of each task, include a short, copy-ready journal entry in your reply. Record what we asked, what the AI suggested or changed, and what was verified. Include a team decision and its reason when we actually made one. Leave unconfirmed recommendations marked as proposed.