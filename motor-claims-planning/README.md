# Claims Express | Motor claims

**Problem A.** A driver has an accident in a borrowed car. The policyholder wants to know which report to file and what happens next. The officer needs to see urgent claims, ask the right person for missing information, and record a decision. This plan delivers one case across the customer, officer and repair garage screens.

## Start here

| Team track | First handoff |
|---|---|
| [Frontend](frontend/README-FRONTEND.md) | Build the customer report and tracker plus officer and garage screens. Use one report form for chat and manual entry. |
| [Backend](backend/README-BACKEND.md) | Implement policy lookup, drafts, urgency queue, guarded transitions and history against SQLite. |
| [AI](ai/README-AI.md) | Use the OpenAI API to turn a customer's description into a proposed draft and follow-up questions. |
| [QA](qa/TEST-CASES.md) and [demo](qa/DEMO.md) | Run the acceptance cases and rehearse the single claim journey. |

[HTTP contract](api/openapi.yaml) · [Synthetic SQLite seed](data/demo.sql). Place the working journal from the conversation in AI-JOURNAL.md for hand-in.

## What to build in three hours

| Kuala Lumpur time | Deliverable and checkpoint |
|---|---|
| 09:00–09:20 | Agree scope, start local repo, assign customer/chat, officer/data and QA/demo work. Team members can combine roles. |
| 09:20–09:40 | Use the existing Next.js starter, load fixtures, agree HTTP types and demo sessions. Make a first meaningful commit. |
| 09:40–10:45 | Customer submits manually → officer takes → requests info → customer replies → officer decides → tracker shows history. Develop chat against the same draft contract in parallel if staffed. |
| 10:45–11:15 | Connect chat and demonstrate the father/driver distinction. Add garage assignment and one estimate. |
| 11:15–11:30 | Test illegal jumps, role boundaries, duplicate submission, mobile layout and unavailable AI. |
| 11:30–12:00 | Rehearse, finish actual run commands and limitations in this README, update journal, commit and freeze. Only presentation edits after 12:00. |

If time slips, simplify the garage to a single assigned-job form and use one photo per demo. Keep the customer reply, officer decision, urgency order and timeline working. A dashboard or push notifications can wait.

## Local setup

This pack targets the existing team1-on-top starter, which uses Next.js 16.5.1, React 19.3.1, TypeScript, npm and a root-level app/ directory. The UI, route handlers and automated cases are implementation targets. The fixture script is runnable now. From the existing checkout:

~~~sh
npm ci
npm install openai better-sqlite3 zod
npm install -D @types/better-sqlite3
~~~

With the SQLite CLI installed, load a new database once:

~~~sh
mkdir -p .local
sqlite3 .local/claims.sqlite < data/demo.sql
~~~

Use a Node.js runtime for DB-backed route handlers, a single shared DB connection per process, prepared statements and foreign keys enabled on each connection. Commit the npm lockfile to record the exact stable Next.js version installed. Keep the secret in server-side .env.local. Example variable names:

~~~dotenv
OPENAI_API_KEY=replace-locally
OPENAI_MODEL=your-account-enabled-structured-output-model
CLAIMS_DB_PATH=.local/claims.sqlite
~~~

Once the planned routes and screens exist, run npm ci in the prepared repo and start with `npm run dev -- --hostname 127.0.0.1`. Visit http://127.0.0.1:3000. Open three separate browser profiles and sign in using the local fixture accounts below. Keep .env.local, .local/ and runtime uploads out of Git. Commit the synthetic SQL. Restore a fresh demo by pointing CLAIMS_DB_PATH at a new seeded file.

## Demo login

The planned login screen accepts username and password. Seeded roles determine the landing page. These public example passwords are for the fictional localhost dataset.

| Actor | Demo username | Demo password |
|---|---|---|
| C1 | father | FatherDemo1! |
| C2 | neighbour | NeighbourDemo2! |
| O1 | officer.blue | BlueDemo1! |
| O2 | officer.green | GreenDemo2! |
| G1 | garage.glass | GlassDemo1! |
| G2 | garage.repair | RepairDemo2! |

The three primary stage accounts are father, officer.blue and garage.glass. The other three exist for ownership and access tests. For a live sign-up, use **Demo River / river.demo / RiverDemo3!**. This fictional identity is deliberately available on a fresh seed. Registering creates a customer session and one owned fictional car with collision and windscreen cover using the seeded START-MOTOR product. The new customer can begin a report immediately. For another run in the same database, use **Demo Lake / lake.demo / LakeDemo4!**. Public registration creates customer accounts; garage and officer access comes from the seeded staff accounts. Email reset and OAuth are outside this demo.

## Design decisions and limitations

SQLite stores facts that change during the demo. Markdown holds instructions, synthetic wording and design decisions. A keyed lookup on policy, incident type, incident date and driver facts is sufficient for two products. A vector database would add setup time. The AI supplies conversational intake. Application code evaluates the synthetic terms and controls writes.

The app listens on loopback. OpenAI inference requires a network connection and an API key. The event book says the app must run locally and does not explicitly address remote inference. Confirm that distinction with an advisor if needed. The manual report supports the entire claims journey offline. All policy terms, coverage decisions, identity switching and estimates are fictional demo simplifications. Payment, repair scheduling and production identity verification are beyond this build.

Framework references: [Next.js setup](https://nextjs.org/docs/app/getting-started/installation) and [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers).
