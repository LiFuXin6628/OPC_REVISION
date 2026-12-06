import nextEnv from "@next/env";
import { createClient } from "@libsql/client/web";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { rosterTablesSql } from "../src/lib/roster-schema.mjs";

nextEnv.loadEnvConfig(process.cwd());
const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url || !authToken) throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env.local first.");
if (!/^(libsql|https):\/\//.test(url)) throw new Error("Use a remote Turso database URL.");
const source = new DatabaseSync(resolve(process.cwd(), ".data/revision.sqlite"), { readOnly: true });
const target = createClient({ url, authToken });
try {
  const hasLegacy = source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='submissions'").get();
  const rows = hasLegacy ? source.prepare("SELECT id, student_json, submitted_at FROM submissions ORDER BY id").all() : [];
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
  const hasRoster = source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='roster_students'").get();
  if (hasRoster) {
    await target.batch(rosterTablesSql, "write");
    const students = source.prepare("SELECT * FROM roster_students ORDER BY id").all();
    for (const student of students) {
      await target.execute({ sql: "INSERT INTO roster_students(id,name,grade,gender,school) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,grade=excluded.grade,gender=excluded.gender", args: [student.id,student.name,student.grade,student.gender,student.school] });
    }
    const visits = source.prepare("SELECT * FROM roster_visits ORDER BY id").all();
    const versioned = value => {
      if (value == null) return null;
      const entry = JSON.parse(String(value));
      return JSON.stringify({ ...entry, revision: entry.revision ?? randomUUID() });
    };
    for (const visit of visits) {
      await target.execute({
        sql: "INSERT INTO roster_visits(student_id,date,exam_json,symptoms_json,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(student_id,date) DO UPDATE SET exam_json=COALESCE(roster_visits.exam_json,excluded.exam_json),symptoms_json=COALESCE(roster_visits.symptoms_json,excluded.symptoms_json),updated_at=MAX(roster_visits.updated_at,excluded.updated_at)",
        args: [visit.student_id,visit.date,versioned(visit.exam_json),versioned(visit.symptoms_json),visit.updated_at],
      });
    }
    console.log(`Roster checked: ${students.length} students, ${visits.length} visits. Existing online forms are preserved.`);
  }
} catch (error) {
  console.error(String(error).includes("ROSTER_IDENTITY_CONFLICT")
    ? "Import stopped: a student ID belongs to another identity online. Check stable student IDs before retrying. Online forms are preserved."
    : "Import failed. Check Turso URL, write token and connectivity. Completed rows can safely be retried.");
  process.exitCode = 1;
} finally {
  source.close();
  target.close();
}
