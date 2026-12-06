import "server-only";
import { createClient, type Client } from "@libsql/client/web";
import { submissionTableSql } from "./submission-schema";
import { normalizeStoredStudent } from "./submission-data";
import type { Student, Submission } from "@/types";

let client: Client | undefined;
let initialized: Promise<unknown> | undefined;

function database() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url || !authToken) {
    console.error("RE:VISION requires TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.");
    throw new Error("Turso configuration is incomplete.");
  }
  if (!/^(libsql|https):\/\//.test(url)) throw new Error("Turso requires a remote database URL.");
  client ??= createClient({
    url, authToken,
    fetch: (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => fetch(input, { ...init, cache: "no-store" }),
  });
  return client;
}

export async function readyDatabase() {
  const db = database();
  initialized ??= db.execute(submissionTableSql).catch(error => {
    initialized = undefined;
    throw error;
  });
  await initialized;
  return db;
}

export async function appendTursoSubmission(student: Student) {
  const db = await readyDatabase();
  await db.execute({
    sql: "INSERT INTO submissions (student_json, submitted_at) VALUES (?, ?)",
    args: [JSON.stringify(student), new Date().toISOString()],
  });
}

export async function readTursoSubmissions(): Promise<Submission[]> {
  const db = await readyDatabase();
  const result = await db.execute("SELECT id, student_json, submitted_at FROM submissions ORDER BY id");
  return result.rows.map(row => ({
    ...normalizeStoredStudent(JSON.parse(String(row.student_json)), String(row.submitted_at)),
    id: Number(row.id), submittedAt: String(row.submitted_at),
  }));
}
