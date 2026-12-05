export const submissionTableSql = `CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_json TEXT NOT NULL,
  submitted_at TEXT NOT NULL
) STRICT`;
