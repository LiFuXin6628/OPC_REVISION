import { loadEnvConfig } from "@next/env";
import { createClient } from "@libsql/client/web";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

loadEnvConfig(process.cwd());
const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url || !authToken) throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env.local first.");
if (!/^(libsql|https):\/\//.test(url)) throw new Error("Use a remote Turso database URL.");
const source = new DatabaseSync(resolve(process.cwd(), ".data/revision.sqlite"), { readOnly: true });
const target = createClient({ url, authToken });
try {
  const rows = source.prepare("SELECT id, student_json, submitted_at FROM submissions ORDER BY id").all();
  await target.batch([
    "CREATE TABLE IF NOT EXISTS submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, student_json TEXT NOT NULL, submitted_at TEXT NOT NULL) STRICT",
    "CREATE TABLE IF NOT EXISTS revision_import_receipts (source_key TEXT PRIMARY KEY) STRICT",
  ], "write");
  let imported = 0;
  for (const row of rows) {
    const key = createHash("sha256").update(JSON.stringify([String(row.id), row.student_json, row.submitted_at])).digest("hex");
    const result = await target.batch([
      {
        sql: "INSERT INTO submissions (student_json, submitted_at) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM revision_import_receipts WHERE source_key = ?)",
        args: [row.student_json, row.submitted_at, key],
      },
      { sql: "INSERT OR IGNORE INTO revision_import_receipts (source_key) VALUES (?)", args: [key] },
    ], "write");
    imported += result[0].rowsAffected;
  }
  console.log(`Imported ${imported} submissions. Already imported: ${rows.length - imported}.`);
} catch {
  console.error("Import failed. Check Turso URL, write token and connectivity. Completed rows can safely be retried.");
  process.exitCode = 1;
} finally {
  source.close();
  target.close();
}
