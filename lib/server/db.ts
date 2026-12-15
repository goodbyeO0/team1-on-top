// Server-only: SQLite access. Never import from client components.
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type DB = Database.Database;

const SEED_FILE = path.join(/* turbopackIgnore: true */ process.cwd(), "motor-claims-planning", "data", "demo.sql");

export function dbPath(): string {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.CLAIMS_DB_PATH || ".local/claims.sqlite");
}

/** Open a connection; seed from demo.sql when the file does not exist yet. */
export function openDb(file = dbPath()): DB {
  const fresh = !fs.existsSync(file);
  if (fresh) fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  if (fresh) {
    try {
      db.exec(fs.readFileSync(SEED_FILE, "utf8"));
    } catch (err) {
      db.close();
      fs.rmSync(file, { force: true });
      throw err;
    }
  }
  return db;
}

// One shared connection per process; survives dev hot reloads.
const g = globalThis as unknown as { __claimsDb?: DB };

export function db(): DB {
  g.__claimsDb ??= openDb();
  return g.__claimsDb;
}
