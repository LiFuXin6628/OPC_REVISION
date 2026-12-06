export const rosterTablesSql = [
  "CREATE TABLE IF NOT EXISTS roster_students (id TEXT PRIMARY KEY, name TEXT NOT NULL, grade TEXT NOT NULL, gender TEXT NOT NULL, school TEXT NOT NULL) STRICT",
  "CREATE TABLE IF NOT EXISTS roster_visits (id INTEGER PRIMARY KEY AUTOINCREMENT, student_id TEXT NOT NULL REFERENCES roster_students(id), date TEXT NOT NULL, exam_json TEXT, symptoms_json TEXT, updated_at TEXT NOT NULL, UNIQUE(student_id,date)) STRICT",
  "CREATE TRIGGER IF NOT EXISTS roster_identity_guard BEFORE UPDATE OF name,grade,gender ON roster_students WHEN NEW.name<>OLD.name OR NEW.grade<>OLD.grade OR NEW.gender<>OLD.gender BEGIN SELECT RAISE(ABORT,'ROSTER_IDENTITY_CONFLICT'); END",
];
