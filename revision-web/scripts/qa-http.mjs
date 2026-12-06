// Run ONLY against the isolated QA server described in QA.md.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { SignJWT } from "jose";

const base = "http://127.0.0.1:3100";
let passed = 0;
function check(condition, message) { assert.ok(condition, message); passed++; }
const auth = await fetch(base + "/api/auth", { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ username: "qa-local", password: "qa-local-test-only" }) });
assert.equal(auth.status, 200, "Requires the dedicated QA credentials; never use a real database");
const cookie = auth.headers.get("set-cookie").split(";")[0];
check(auth.headers.get("set-cookie").includes("HttpOnly") && auth.headers.get("set-cookie").includes("SameSite=lax"), "Session cookie is HttpOnly and SameSite");
const headers = { cookie, origin: base, "content-type": "application/json" };
async function request(path, method = "GET", data, custom = headers) {
  return fetch(base + path, { method, headers: custom, ...(data === undefined ? {} : { body: JSON.stringify(data) }), redirect: "manual" });
}
const date = "2026-12-07";
const qaEnv = readFileSync(new URL("../../.qa-revision/.env.local", import.meta.url), "utf8");
const key = new TextEncoder().encode(qaEnv.match(/^JWT_SECRET=(.+)$/m)[1].trim());
for (const claims of [{ role: "user", sub: "qa-local", offset: 60 }, { role: "admin", sub: "qa-local", offset: -60 }, { role: "admin", sub: "another-user", offset: 60 }]) {
  const token = await new SignJWT({ role: claims.role }).setProtectedHeader({ alg: "HS256" }).setIssuer("revision-web").setAudience("revision-admin").setSubject(claims.sub).setIssuedAt().setExpirationTime(Math.floor(Date.now()/1000) + claims.offset).sign(key);
  check((await request("/api/roster?date=" + date, "GET", undefined, { cookie: "revision_session=" + token })).status === 401, "Wrong role, expired session or wrong subject rejected");
}
check((await request("/api/roster?date=" + date, "GET", undefined, { cookie: "revision_session=malformed" })).status === 401, "Malformed session rejected");
check((await request("/api/auth", "POST", { username: "qa-local", password: "incorrect" }, { origin: base, "content-type": "application/json" })).status === 401, "Wrong password rejected");
for (const path of ["/api/roster?date=" + date, "/api/submissions?format=xlsx", "/api/submissions?format=csv"]) {
  check((await request(path, "GET", undefined, {})).status === 401, "Private API must reject guests");
}
for (const path of ["/screening", "/screening/students", "/dashboard", "/screening?view=form"]) {
  const response = await request(path, "GET", undefined, {});
  check(response.status === 307 && new URL(response.headers.get("location"), base).pathname === "/login", "Private page redirects to login");
}
check((await request("/api/roster", "POST", [], {})).status === 401, "Guests cannot import");
check((await request("/api/roster", "PUT", {}, {})).status === 401, "Guests cannot save");
check((await request("/api/screening", "POST", {}, {})).status === 401, "Legacy endpoint is private");
check((await request("/api/roster?date=2026-02-30")).status === 400, "Impossible date rejected");
check((await request("/api/roster", "POST", [], { ...headers, origin: "https://example.invalid" })).status === 403, "Cross-origin write rejected");
check((await request("/api/roster", "POST", [], { ...headers, "content-type": "text/plain" })).status === 415, "Wrong content type rejected");
const malformed = await fetch(base + "/api/roster", { method: "POST", headers, body: "{" });
check(malformed.status === 400, "Malformed JSON rejected");
check((await request("/api/roster", "POST", { tooLarge: "x".repeat(524289) })).status === 413, "Large payload rejected");
const raw = JSON.parse(readFileSync(new URL("../.data/student-roster.json", import.meta.url), "utf8"));
check((await request("/api/roster", "POST", raw)).status === 200, "Roster import succeeds");
check((await request("/api/roster", "POST", raw)).status === 200, "Roster import is repeatable");
const rosterResponse = await request("/api/roster?date=" + date);
check(rosterResponse.headers.get("cache-control").includes("no-store"), "Private roster is not cached");
const roster = (await rosterResponse.json()).students;
check(roster.filter(s => raw.some(r => r.id === s.id)).length === 215, "Exactly 215 source students, excluding QA fixtures");
for (const row of raw) {
  const actual = roster.find(s => s.id === row.id);
  check(actual && actual.name === row.name && actual.grade === row.grade && actual.gender === row.gender, "Exact student identity preserved");
}
const id = "qa-" + randomUUID(), other = id + "-other";
const fixture = { id, name: "QA synthetic", grade: "3A", gender: "" };
check((await request("/api/roster", "POST", [fixture, { ...fixture, id: other }])).status === 200, "Same-name fixtures accepted with different IDs");
check((await request("/api/roster", "POST", [fixture, fixture])).status === 422, "Duplicate IDs rejected");
check((await request("/api/roster", "POST", [{ ...fixture, name: "Reassigned identity" }])).status === 409, "Reassigning ID rejected");
const common = { studentId: id, date, surveyDate: date };
const exam = { ...common, kind: "exam", leftEye: { sph: -1.25, uncorrectedVision: 0, axis: 180 }, rightEye: { sph: 0, correctedVision: 10 }, notes: "exam-note" };
const survey = { ...common, kind: "symptoms", symptoms: [0, 9], surveyDate: "2026-12-08", notes: "survey-note" };
const both = await Promise.all([request("/api/roster", "PUT", exam), request("/api/roster", "PUT", survey)]);
check(both.every(r => r.status === 200), "Concurrent different papers succeed");
const savedExam = (await both[0].json()).entry, savedSurvey = (await both[1].json()).entry;
const simultaneous = await Promise.all([1, 2].map(index => request("/api/roster", "PUT", { ...survey, symptoms: [index], expectedRevision: savedSurvey.revision })));
check(simultaneous.map(r => r.status).sort().join(",") === "200,409", "Concurrent same-paper save detects conflict");
check((await request("/api/roster", "PUT", exam)).status === 409, "Stale form cannot overwrite");
check((await request("/api/roster", "PUT", { ...exam, studentId: "missing-student" })).status === 404, "Unknown student has actionable response");
for (const leftEye of [{ axis: 181 }, { axis: 0.5 }, { uncorrectedVision: 10.1 }, { correctedVision: -1 }]) {
  check((await request("/api/roster", "PUT", { ...exam, leftEye })).status === 422, "Bad medical measurement rejected");
}
check((await request("/api/roster", "PUT", { ...survey, symptoms: [10] })).status === 422, "Invalid symptom index rejected");
const current = (await (await request("/api/roster?date=" + date)).json()).students;
check(current.find(s => s.id === other).exam === null && current.find(s => s.id === other).survey === null, "Same name does not mix papers");
check(current.find(s => s.id === id).exam.revision === savedExam.revision, "Survey update preserves exam");
check((await request("/api/roster", "PUT", { ...exam, date: "2026-12-09", surveyDate: "2026-12-09" })).status === 200, "Re-exam has a separate visit");
const merged = (await (await request("/api/submissions")).json()).submissions.filter(s => s.rosterStudentId === id);
check(merged.length === 2, "Two dates produce two visits, not three paper records");
check(merged.find(s => s.date === date).notes.includes("exam-note") && merged.find(s => s.date === date).notes.includes("survey-note"), "Both notes are preserved");
const legacy = { name: "=1+1", grade: "4B", gender: "", date, surveyDate: date, symptoms: [4], notes: "<script>synthetic only</script>", leftEye: { sph: -0.5 }, rightEye: { sph: 0 } };
check((await request("/api/screening", "POST", legacy)).status === 201, "Legacy form remains compatible");
check((await request("/api/screening", "POST", { ...legacy, grade: "invalid" })).status === 422, "Legacy form still validates input");
const workbook = new ExcelJS.Workbook();
const xlsx = await request("/api/submissions?format=xlsx");
check(xlsx.status === 200 && xlsx.headers.get("cache-control").includes("no-store"), "Excel export succeeds privately");
await workbook.xlsx.load(Buffer.from(await xlsx.arrayBuffer()));
check(workbook.worksheets.length === 2 && workbook.worksheets[1].getImages().length === 4, "Two Excel sheets and four charts retained");
const sheet = workbook.worksheets[0];
check(sheet.columnCount === 37, "All 37 columns exported");
check(String(sheet.getCell(1, 10).value).includes("không rõ"), "Question 5 header includes the paper wording");
const legacyRow = sheet.getRows(2, sheet.rowCount - 1).find(r => r.getCell(2).value === "=1+1");
check(legacyRow?.getCell(2).type === ExcelJS.ValueType.String, "Spreadsheet-like text is exported as a literal string");
const matching = sheet.getRows(2, sheet.rowCount - 1).filter(r => r.getCell(33).value === id);
check(matching.length === 2, "Excel has the same visit count");
const completeRow = matching.find(r => r.getCell(5).value === date), incompleteRow = matching.find(r => r.getCell(5).value === "2026-12-09");
check(completeRow.getCell(21).value === 0 && completeRow.getCell(22).value === -1.25 && completeRow.getCell(28).value === 0, "Zero, negatives and left/right eye values retained");
check(completeRow.getCell(36).value === date && completeRow.getCell(37).value === "2026-12-08", "Each paper date exported separately");
for (let i = 6; i <= 16; i++) check(incompleteRow.getCell(i).value === "", "Missing survey must not imply no symptoms");
check((await request("/api/submissions?format=unsupported")).status === 400, "Unsupported export rejected");
const csv = await request("/api/submissions?format=csv");
check(csv.status === 200, "CSV export succeeds");
check((await csv.text()).includes('"\'=1+1"'), "CSV protects formula-like names");
for (const path of ["/", "/about", "/contribute", "/login", "/screening", "/screening/students", "/dashboard", "/screening?view=form"]) {
  const response = await request(path, "GET", undefined, path === "/login" ? {} : headers);
  check(response.status === 200, "Page renders: " + path);
  check(!(await response.text()).includes("Internal Server Error"), "No server rendering error: " + path);
}
const guestHome = await (await request("/", "GET", undefined, {})).text();
const guestHeader = guestHome.match(/<header[\s\S]*?<\/header>/)?.[0] ?? "";
check(!guestHeader.includes('href="/screening"') && !guestHeader.includes('href="/dashboard"'), "Guest navigation hides admin features");
check(!guestHeader.includes('href="/contribute"'), "Paused donation link stays hidden");
check(!(await (await request("/contribute", "GET", undefined, {})).text()).includes("/assets/donation-qr.png"), "Paused donation page does not expose QR");
check((await request("/api/auth", "DELETE")).status === 200, "Logout response succeeds");
console.log(`PASS ${passed} HTTP/identity/export/page assertions on isolated QA server.`);
console.log("Synthetic fixtures remain only in the disposable QA database.");
