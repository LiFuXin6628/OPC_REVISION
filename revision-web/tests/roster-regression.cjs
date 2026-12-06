const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const ts = require("typescript");
const { createClient } = require("@libsql/client");

// Execute the production business logic against private, disposable databases.
const sourceRoot = path.resolve(__dirname, "../src");
const originalCwd = process.cwd();
const originalStorage = process.env.SUBMISSION_STORAGE;
const originalVercel = process.env.VERCEL;
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "revision-qa-"));
let remote;
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("require", "module", "exports", compiled)(name => {
    if (name === "server-only") return {};
    if (name === "./turso-submissions") return { readyDatabase: async () => remote };
    if (name.startsWith(".")) {
      const resolved = path.resolve(path.dirname(file), name);
      return name.endsWith(".mjs") ? require(resolved) : load(resolved + ".ts");
    }
    return require(name);
  }, module, module.exports);
  return module.exports;
}
const model = load(path.join(sourceRoot, "lib/roster.ts"));
const store = load(path.join(sourceRoot, "lib/roster-store.ts"));
const data = load(path.join(sourceRoot, "lib/submission-data.ts"));
const { screeningAnalytics } = load(path.join(sourceRoot, "lib/analytics.ts"));
const { emptyEye } = load(path.join(sourceRoot, "lib/screening.ts"));
const examDate = "2026-12-07";
function entry(kind, studentId, extra = {}) {
  return model.rosterEntrySchema.parse({ studentId, date: examDate, surveyDate: examDate, kind,
    ...(kind === "exam" ? { leftEye: { sph: -1.25, axis: 180, uncorrectedVision: 0 }, rightEye: { sph: 0, correctedVision: 10 } } : { symptoms: [0, 9] }), ...extra });
}

test("number entry matches paper order, deduplicates and rejects invalid tokens", () => {
  assert.deepEqual(model.parseSymptomNumbers("10, 1 3;3"), [0, 2, 9]);
  assert.deepEqual(model.parseSymptomNumbers("  "), []);
  for (const value of ["0", "11", "1.5", "abc", "01", "1-3"]) assert.throws(() => model.parseSymptomNumbers(value));
  assert.equal(model.normalizeSearch("  Đặng Thị Ánh  "), "dang thi anh");
});
test("medical values validate bounds, preserve blanks/zero and both eye sides", () => {
  const valid = entry("exam", "one");
  assert.equal(valid.leftEye.uncorrectedVision, 0);
  assert.equal(valid.leftEye.sph, -1.25);
  assert.equal(valid.rightEye.sph, 0);
  assert.equal(valid.leftEye.cyl, null);
  for (const leftEye of [{ uncorrectedVision: 11 }, { correctedVision: -1 }, { axis: 181 }, { axis: 2.5 }, { sph: Infinity }]) {
    assert.throws(() => entry("exam", "one", { leftEye }));
  }
  for (const date of ["2026-02-30", "2026-13-01", "07/12/2026"]) assert.throws(() => entry("symptoms", "one", { date }));
  assert.throws(() => entry("symptoms", "one", { symptoms: [10] }));
  assert.throws(() => entry("exam", "one", { unexpected: true }));
});

for (const provider of ["sqlite", "turso"]) {
  test(`${provider}: identity, independent papers, concurrency, re-exams and exports`, async t => {
    const folder = path.join(sandbox, provider);
    fs.mkdirSync(folder);
    process.chdir(folder);
    delete process.env.VERCEL;
    process.env.SUBMISSION_STORAGE = provider;
    // The libSQL client uses the same statements/transactions as the remote branch.
    if (provider === "turso") remote = createClient({ url: ":memory:" });
    const students = ["one", "two"].map(id => model.rosterStudentSchema.parse({ id, name: "Học sinh trùng tên", grade: "3A", gender: "" }));
    try {
      await store.importRoster(students);
      await store.importRoster(students);
      assert.equal((await store.readRoster(examDate)).length, 2);
      await t.test("a conflicting import rolls back the entire list", async () => {
        await assert.rejects(store.importRoster([{ ...students[0], id: "three" }, { ...students[0], name: "Different identity" }]), store.RosterConflict);
        const roster = await store.readRoster(examDate);
        assert.equal(roster.length, 2);
        assert.equal(roster.find(s => s.id === "one").name, students[0].name);
      });
      await t.test("simultaneous different papers merge; same name remains separate", async () => {
        const result = await Promise.all([store.saveRosterEntry(entry("exam", "one")), store.saveRosterEntry(entry("symptoms", "one", { surveyDate: "2026-12-08" }))]);
        assert.ok(result.every(r => r.revision));
        const roster = await store.readRoster(examDate);
        assert.equal(roster.find(s => s.id === "one").exam.leftEye.sph, -1.25);
        assert.deepEqual(roster.find(s => s.id === "one").survey.symptoms, [0, 9]);
        assert.equal(roster.find(s => s.id === "two").exam, null);
        assert.equal(roster.find(s => s.id === "two").survey, null);
      });
      await t.test("two users editing the same paper cannot silently overwrite", async () => {
        const first = (await store.readRoster(examDate)).find(s => s.id === "one");
        const results = await Promise.allSettled([1, 2].map(index => store.saveRosterEntry(entry("symptoms", "one", { symptoms: [index], surveyDate: "2026-12-08", expectedRevision: first.survey.revision }))));
        assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
        assert.ok(results.find(r => r.status === "rejected").reason instanceof store.RosterConflict);
        await assert.rejects(store.saveRosterEntry(entry("exam", "one")), store.RosterConflict);
        await assert.rejects(store.saveRosterEntry(entry("exam", "missing")), store.StudentNotFound);
        await assert.rejects(store.saveRosterEntry(entry("exam", "two", { expectedRevision: first.exam.revision })), store.RosterConflict);
      });
      await t.test("another exam date is separate and incomplete survey is blank in export", async () => {
        await store.saveRosterEntry(entry("exam", "one", { date: "2026-12-09", surveyDate: "2026-12-09" }));
        assert.equal((await store.readRoster("2026-12-09")).find(s => s.id === "one").survey, null);
        const submissions = await store.readRosterSubmissions();
        assert.equal(submissions.length, 2);
        const complete = submissions.find(s => s.date === examDate);
        assert.equal(complete.examSurveyDate, examDate);
        assert.equal(complete.symptomsSurveyDate, "2026-12-08");
        const row = data.submissionRow(submissions.find(s => s.date === "2026-12-09"));
        assert.equal(row.length, 37);
        assert.equal(data.sheetHeaders.length, 37);
        for (let i = 5; i <= 15; i++) assert.equal(row[i], "");
        assert.equal(row[20], 0);
        assert.equal(row[21], -1.25);
        const analytics = screeningAnalytics(submissions);
        assert.equal(analytics.charts[3].values[2].count, 1);
      });
    } finally {
      remote?.close(); remote = undefined;
      process.chdir(originalCwd);
    }
  });
}

test("legacy data still exports without roster metadata", () => {
  const legacy = { id: 1, name: "Legacy", school: "School", gender: "", grade: "3A", date: examDate, surveyDate: examDate,
    symptoms: [], notes: "", leftEye: emptyEye(), rightEye: emptyEye(), submittedAt: examDate + "T00:00:00Z" };
  const row = data.submissionRow(legacy);
  assert.equal(row.length, 37);
  assert.equal(row[32], "");
  assert.equal(row[35], examDate);
  assert.equal(row[36], examDate);
});

test("SQLite-to-Turso import preserves online forms, rejects identity conflicts and is repeatable", async () => {
  const { DatabaseSync } = require("node:sqlite");
  const { rosterTablesSql } = require(path.join(sourceRoot, "lib/roster-schema.mjs"));
  const folder = path.join(sandbox, "migration");
  fs.mkdirSync(path.join(folder, ".data"), { recursive: true });
  const source = new DatabaseSync(path.join(folder, ".data/revision.sqlite"));
  source.exec(rosterTablesSql.join(";"));
  source.exec("CREATE TABLE submissions(id INTEGER PRIMARY KEY,student_json TEXT,submitted_at TEXT)");
  source.prepare("INSERT INTO submissions VALUES(1,?,?)").run('{"name":"Synthetic legacy"}', "2026-12-07T00:00:00Z");
  for (const id of ["one", "two"]) {
    source.prepare("INSERT INTO roster_students VALUES(?,?,?,?,?)").run(id, "Synthetic " + id, "3A", "", "School");
    source.prepare("INSERT INTO roster_visits(student_id,date,exam_json,symptoms_json,updated_at) VALUES(?,?,?,?,?)").run(id, examDate, JSON.stringify({ kind: "exam", local: true }), JSON.stringify({ kind: "symptoms", symptoms: [0,9] }), "2026-12-07T00:00:00Z");
  }
  source.close();
  const target = createClient({ url: ":memory:" });
  await target.batch(rosterTablesSql, "write");
  for (const [id, name] of [["one", "Synthetic one"], ["two", "Conflicting identity"]]) await target.execute({ sql: "INSERT INTO roster_students VALUES(?,?,?,?,?)", args: [id, name, "3A", "", "School"] });
  await target.execute({ sql: "INSERT INTO roster_visits(student_id,date,exam_json,updated_at) VALUES(?,?,?,?)", args: ["one", examDate, '{"online":true}', "2026-12-07T01:00:00Z"] });
  globalThis.__qaMigrationClient = { execute: s => target.execute(s), batch: (s,m) => target.batch(s,m), close() {} };
  globalThis.__qaRosterSchema = rosterTablesSql;
  const script = fs.readFileSync(path.resolve(__dirname, "../scripts/import-sqlite-to-turso.mjs"), "utf8")
    .replace('import nextEnv from "@next/env";', 'const nextEnv={loadEnvConfig(){}};')
    .replace('import { createClient } from "@libsql/client/web";', 'const createClient=()=>globalThis.__qaMigrationClient;')
    .replace('import { rosterTablesSql } from "../src/lib/roster-schema.mjs";', 'const rosterTablesSql=globalThis.__qaRosterSchema;');
  const saved = { url: process.env.TURSO_DATABASE_URL, token: process.env.TURSO_AUTH_TOKEN, exit: process.exitCode, log: console.log, error: console.error };
  try {
    process.chdir(folder);
    process.env.TURSO_DATABASE_URL = "libsql://qa.invalid"; process.env.TURSO_AUTH_TOKEN = "synthetic-only";
    console.log = () => {}; console.error = () => {};
    const run = i => import("data:text/javascript;base64," + Buffer.from(script + "\n// run " + i).toString("base64"));
    await run(1);
    assert.equal(process.exitCode, 1);
    assert.equal((await target.execute("SELECT COUNT(*) AS n FROM roster_visits")).rows[0].n, 1);
    await target.execute("DELETE FROM roster_students WHERE id='two'");
    process.exitCode = saved.exit;
    await run(2); await run(3);
    assert.equal((await target.execute("SELECT COUNT(*) AS n FROM submissions")).rows[0].n, 1);
    const visits = (await target.execute("SELECT * FROM roster_visits ORDER BY student_id")).rows;
    assert.equal(visits.length, 2);
    assert.equal(visits[0].exam_json, '{"online":true}');
    assert.ok(JSON.parse(visits[0].symptoms_json).revision);
    assert.ok(JSON.parse(visits[1].exam_json).revision);
    assert.equal((await target.execute("SELECT name FROM roster_students WHERE id='two'")).rows[0].name, "Synthetic two");
  } finally {
    console.log = saved.log; console.error = saved.error; process.exitCode = saved.exit;
    if (saved.url === undefined) delete process.env.TURSO_DATABASE_URL; else process.env.TURSO_DATABASE_URL = saved.url;
    if (saved.token === undefined) delete process.env.TURSO_AUTH_TOKEN; else process.env.TURSO_AUTH_TOKEN = saved.token;
    delete globalThis.__qaMigrationClient; delete globalThis.__qaRosterSchema;
    process.chdir(originalCwd); target.close();
  }
});

after(() => {
  process.chdir(originalCwd);
  if (originalStorage === undefined) delete process.env.SUBMISSION_STORAGE; else process.env.SUBMISSION_STORAGE = originalStorage;
  if (originalVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = originalVercel;
  assert.ok(sandbox.startsWith(path.join(os.tmpdir(), "revision-qa-")));
  fs.rmSync(sandbox, { recursive: true, force: true });
});
