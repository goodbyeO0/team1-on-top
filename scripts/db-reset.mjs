// Recreate the local SQLite database from the synthetic seed.
// Usage: npm run db:reset   (honours CLAIMS_DB_PATH from .env)
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const file = path.resolve(process.env.CLAIMS_DB_PATH || ".local/claims.sqlite");
for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new Database(file);
db.pragma("foreign_keys = ON");
db.exec(fs.readFileSync("motor-claims-planning/data/demo.sql", "utf8"));
db.close();
console.log(`Seeded ${file}`);
