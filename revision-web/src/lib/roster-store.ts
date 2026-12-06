import "server-only";
import { randomUUID } from "node:crypto";
import type { InStatement, ResultSet } from "@libsql/client";
import type { RosterEntry, RosterStudent } from "./roster";
import { normalizeStoredStudent } from "./submission-data";
import { emptyEye } from "./screening";
import type { Submission } from "@/types";
import { rosterTablesSql } from "./roster-schema.mjs";

type DB = { execute: (statement: InStatement) => Promise<Pick<ResultSet, "rows" | "rowsAffected">>; batch: (statements: InStatement[], mode?: "write") => Promise<unknown> };
export class RosterConflict extends Error {}
export class StudentNotFound extends Error {}

async function withDb<T>(operation: (db: DB) => Promise<T>): Promise<T> {
  const storage = process.env.SUBMISSION_STORAGE?.trim() || (process.env.VERCEL ? "turso" : "sqlite");
  if (storage === "turso") {
    const db = await (await import("./turso-submissions")).readyDatabase();
    await db.batch(rosterTablesSql, "write");
    return operation(db);
  }
  if (storage !== "sqlite" || process.env.VERCEL) throw new Error("Danh sách học sinh cần Turso hoặc SQLite.");
  const { DatabaseSync } = await import("node:sqlite");
  const { mkdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  mkdirSync(join(process.cwd(), ".data"), { recursive: true });
  const local = new DatabaseSync(join(process.cwd(), ".data/revision.sqlite"));
  local.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON");
  const executeSync = (statement: InStatement) => {
    const item = typeof statement === "string" ? { sql: statement, args: [] } : statement;
    const sql = local.prepare(item.sql);
    const args = (item.args ?? []) as import("node:sqlite").SQLInputValue[];
    if (/^SELECT/i.test(item.sql)) return { rows: sql.all(...args) as unknown as ResultSet["rows"], rowsAffected: 0 };
    const result = sql.run(...args); return { rows: [], rowsAffected: Number(result.changes) };
  };
  const db: DB = { execute: async statement => executeSync(statement), batch: async statements => {
    local.exec("BEGIN IMMEDIATE");
    try { for (const statement of statements) executeSync(statement); local.exec("COMMIT"); }
    catch (error) { local.exec("ROLLBACK"); throw error; }
  } };
  try { await db.batch(rosterTablesSql); return await operation(db); } finally { local.close(); }
}

export async function importRoster(students: RosterStudent[]) {
  try { return await withDb(db => db.batch(students.map(student => ({
    sql: "INSERT INTO roster_students(id,name,grade,gender,school) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,grade=excluded.grade,gender=excluded.gender,school=excluded.school",
    args: [student.id, student.name, student.grade, student.gender, student.school],
  })), "write")); } catch (error) {
    if (String(error).includes("ROSTER_IDENTITY_CONFLICT")) throw new RosterConflict("Mã học sinh đã thuộc về thông tin khác. Kiểm tra mã trong tệp danh sách; chưa nhập thay đổi nào.");
    throw error;
  }
}

export async function readRoster(date: string) {
  return withDb(async db => (await db.execute({
    sql: "SELECT s.*,v.exam_json,v.symptoms_json FROM roster_students s LEFT JOIN roster_visits v ON v.student_id=s.id AND v.date=? ORDER BY s.grade,s.name,s.id", args: [date],
  })).rows.map(row => ({ id: String(row.id), name: String(row.name), grade: String(row.grade), gender: String(row.gender), school: String(row.school), exam: row.exam_json ? JSON.parse(String(row.exam_json)) : null, survey: row.symptoms_json ? JSON.parse(String(row.symptoms_json)) : null })));
}

export async function saveRosterEntry(entry: RosterEntry) {
  return withDb(async db => {
    const found = await db.execute({ sql: "SELECT id FROM roster_students WHERE id=?", args: [entry.studentId] });
    if (!found.rows.length) throw new StudentNotFound("Không tìm thấy học sinh. Hãy tải lại danh sách.");
    const column = entry.kind === "exam" ? "exam_json" : "symptoms_json";
    const { expectedRevision, ...values } = entry;
    const saved = { ...values, revision: randomUUID() };
    const result = await db.execute({ sql: `INSERT INTO roster_visits(student_id,date,${column},updated_at) SELECT ?,?,?,? WHERE ? IS NULL OR EXISTS (SELECT 1 FROM roster_visits WHERE student_id=? AND date=?) ON CONFLICT(student_id,date) DO UPDATE SET ${column}=excluded.${column},updated_at=excluded.updated_at WHERE (? IS NULL AND json_extract(roster_visits.${column},'$.revision') IS NULL) OR json_extract(roster_visits.${column},'$.revision')=?`, args: [entry.studentId, entry.date, JSON.stringify(saved), new Date().toISOString(), expectedRevision, entry.studentId, entry.date, expectedRevision, expectedRevision] });
    if (!result.rowsAffected) throw new RosterConflict("Phiếu đã được cập nhật ở tab hoặc máy khác. Nội dung đang nhập được giữ lại; tải bản mới để đối chiếu trước khi lưu.");
    return saved;
  });
}

export async function readRosterSubmissions(): Promise<Submission[]> {
  return withDb(async db => (await db.execute("SELECT v.*,s.name,s.grade,s.gender,s.school FROM roster_visits v JOIN roster_students s ON s.id=v.student_id ORDER BY v.id")).rows.map(row => {
    const exam = row.exam_json ? JSON.parse(String(row.exam_json)) : null;
    const survey = row.symptoms_json ? JSON.parse(String(row.symptoms_json)) : null;
    return {
      ...normalizeStoredStudent({ name: String(row.name), school: String(row.school), grade: String(row.grade) as Submission["grade"], gender: String(row.gender) as Submission["gender"], date: String(row.date), surveyDate: survey?.surveyDate ?? exam?.surveyDate, leftEye: exam?.leftEye ?? emptyEye(), rightEye: exam?.rightEye ?? emptyEye(), symptoms: survey?.symptoms ?? [], notes: [exam?.notes && `Khám: ${exam.notes}`, survey?.notes && `Khảo sát: ${survey.notes}`].filter(Boolean).join("\n") }, String(row.updated_at)),
      id: -Number(row.id), submittedAt: String(row.updated_at), rosterStudentId: String(row.student_id), examCompleted: Boolean(exam), symptomsCompleted: Boolean(survey), examSurveyDate: exam?.surveyDate, symptomsSurveyDate: survey?.surveyDate,
    };
  }));
}
