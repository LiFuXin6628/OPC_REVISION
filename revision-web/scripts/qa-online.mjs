// Online checks: authentication, reads, exports, assets, and rejected invalid writes.
// Never creates synthetic students or medical results on the production database.
import nextEnv from "@next/env";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { JSDOM } from "jsdom";
import { createHash } from "node:crypto";

nextEnv.loadEnvConfig(process.cwd());
const base = "https://opc-revision.vercel.app";
const username = process.env.QA_ONLINE_USERNAME ?? process.env.ADMIN_USERNAME;
const password = process.env.QA_ONLINE_PASSWORD ?? process.env.ADMIN_PASSWORD;
if (!username || !password) throw new Error("Set QA_ONLINE_USERNAME and QA_ONLINE_PASSWORD locally; do not commit credentials.");
const results = [];
const observations = {};
function check(pass, name, detail) { results.push({ name, pass: Boolean(pass), ...(detail === undefined ? {} : { detail }) }); }
async function request(path, { method = "GET", data, cookie, headers = {} } = {}) {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Use a path on the authorized site.");
  return fetch(base + path, { method, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(30000), headers: { ...(cookie ? { cookie } : {}), ...(data === undefined ? {} : { origin: base, "content-type": "application/json" }), ...headers }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
}
const auth = await request("/api/auth", { method: "POST", data: { username, password } });
check(auth.status === 200, "Online admin login", auth.status);
if (auth.status !== 200) throw new Error("Online login failed; no private data or writes attempted.");
const setCookie = auth.headers.get("set-cookie") ?? "";
const cookie = setCookie.split(";")[0];
check(/HttpOnly/i.test(setCookie) && /Secure/i.test(setCookie) && /SameSite=Lax/i.test(setCookie), "HTTPS session cookie flags");
const date = "2026-12-07";
for (const path of ["/api/roster?date=" + date, "/api/submissions", "/api/submissions?format=xlsx", "/api/submissions?format=csv"]) {
  const response = await request(path);
  check(response.status === 401, "Guest rejected: " + path, response.status);
}
for (const path of ["/screening", "/screening/students", "/dashboard", "/screening?view=form"]) {
  const response = await request(path);
  check(response.status === 307 && new URL(response.headers.get("location") ?? "/", base).pathname === "/login", "Guest page redirects: " + path, response.status);
}
const malformedSession = await request("/api/roster?date=" + date, { cookie: "revision_session=invalid" });
check(malformedSession.status === 401, "Invalid session rejected");
const pages = new Map();
for (const path of ["/", "/about", "/contribute", "/login", "/screening", "/screening/students", "/dashboard", "/screening?view=form"]) {
  const response = await request(path, { cookie: path === "/login" ? undefined : cookie });
  const html = await response.text();
  check(response.status === 200, "Page renders: " + path, response.status);
  check(!html.includes('id="__next_error__"') && !html.includes("Internal Server Error"), "No server error: " + path);
  check(!/data-be-installed|data-liner-highlight-ready/.test(html), "Extension attributes absent from server HTML: " + path);
  pages.set(path, html);
}
// Root-layout props are carried in React's server stream, not rendered as DOM attributes.
// Parse the serialized data without executing any scripts from the website.
const loginDom = new JSDOM(pages.get("/login"));
const prefix = "self.__next_f.push(";
const serverTree = [...loginDom.window.document.scripts].flatMap(script => {
  const text = script.textContent.trim().replace(/;$/, "");
  if (!text.startsWith(prefix) || !text.endsWith(")")) return [];
  try {
    const chunk = JSON.parse(text.slice(prefix.length, -1));
    return chunk[0] === 1 && typeof chunk[1] === "string" ? [chunk[1]] : [];
  } catch { return []; }
}).join("");
loginDom.window.close();
const htmlFix = /"html",null,\{"lang":"vi","suppressHydrationWarning":true/.test(serverTree);
const bodyFix = /"body",null,\{"className":"flex min-h-screen flex-col","suppressHydrationWarning":true/.test(serverTree);
check(htmlFix, "Deployed html container has hydration compatibility fix");
check(bodyFix, "Deployed body container has hydration compatibility fix");
observations.layoutHydrationFixDeployed = htmlFix && bodyFix;
const rosterResponse = await request("/api/roster?date=" + date, { cookie });
check(rosterResponse.status === 200, "Online database roster read", rosterResponse.status);
check(/private.*no-store/.test(rosterResponse.headers.get("cache-control") ?? ""), "Private roster cache policy");
const roster = (await rosterResponse.json()).students;
if (!Array.isArray(roster)) throw new Error("Roster unavailable.");
const expected = JSON.parse(readFileSync(new URL("../.data/student-roster.json", import.meta.url), "utf8"));
check(roster.length === expected.length && roster.length === 215, "Roster has exactly 215 source students");
check(new Set(roster.map(s => s.id)).size === roster.length, "Student IDs are unique");
for (const source of expected) {
  const actual = roster.find(s => s.id === source.id);
  check(actual && ["id", "name", "grade", "gender"].every(key => actual[key] === source[key]), "Source identity matches: " + source.id);
}
observations.rosterCount = roster.length;
observations.classes = roster.reduce((counts, student) => ({ ...counts, [student.grade]: (counts[student.grade] ?? 0) + 1 }), {});
check(roster.some(s => s.id === "cdya-2026-0005") && roster.some(s => s.id === "cdya-2026-0006"), "Confirmed same-name students retain separate IDs");
const beforeResponse = await request("/api/submissions", { cookie });
check(beforeResponse.status === 200, "Online submissions read");
const before = (await beforeResponse.json()).submissions;
observations.submissionsBefore = before.length;
for (const [name, path, method, data, status, headers] of [
  ["Invalid exam date", "/api/roster?date=2026-02-30", "GET", undefined, 400],
  ["Empty roster rejected", "/api/roster", "POST", [], 422],
  ["Duplicate IDs rejected before import", "/api/roster", "POST", [expected[0], expected[0]], 422],
  ["Wrong content type", "/api/roster", "POST", [], 415, { "content-type": "text/plain" }],
  ["Cross-origin import rejected", "/api/roster", "POST", [], 403, { origin: "https://example.invalid" }],
  ["Unconfigured export format", "/api/submissions?format=unknown", "GET", undefined, 400],
]) {
  const response = await request(path, { method, data, cookie, headers });
  check(response.status === status, name, response.status);
}
const absentStudent = { studentId: "qa-online-nonexistent-student", date, surveyDate: date };
if (roster.some(s => s.id === absentStudent.studentId)) throw new Error("QA probe ID is unexpectedly a real student.");
for (const [name, payload, status] of [
  ["Unknown student exam rejected", { ...absentStudent, kind: "exam", leftEye: {}, rightEye: {} }, 404],
  ["Unknown student survey rejected", { ...absentStudent, kind: "symptoms", symptoms: [] }, 404],
  ["Invalid visual acuity", { ...absentStudent, kind: "exam", leftEye: { uncorrectedVision: 11 }, rightEye: {} }, 422],
  ["Invalid axis", { ...absentStudent, kind: "exam", leftEye: { axis: 181 }, rightEye: {} }, 422],
  ["Fractional axis", { ...absentStudent, kind: "exam", leftEye: { axis: 1.5 }, rightEye: {} }, 422],
  ["Invalid symptom number", { ...absentStudent, kind: "symptoms", symptoms: [10] }, 422],
]) {
  const response = await request("/api/roster", { method: "PUT", cookie, data: payload });
  check(response.status === status, name, response.status);
}
const xlsx = await request("/api/submissions?format=xlsx", { cookie });
check(xlsx.status === 200, "Online Excel export");
check(/private.*no-store/.test(xlsx.headers.get("cache-control") ?? ""), "Private Excel cache policy");
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.load(Buffer.from(await xlsx.arrayBuffer()));
check(workbook.worksheets.length === 2, "Excel contains two sheets");
check(workbook.worksheets[0].columnCount === 37, "Excel includes all 37 columns");
check(workbook.worksheets[1].getImages().length === 4, "Excel dashboard includes four chart images");
check(String(workbook.worksheets[0].getCell(1, 10).value).includes("không rõ"), "Deployed export has paper question 5 wording");
observations.excelRows = workbook.worksheets[0].rowCount - 1;
const csv = await request("/api/submissions?format=csv", { cookie });
check(csv.status === 200 && /text\/csv/.test(csv.headers.get("content-type") ?? ""), "Online CSV export");
const csvText = await csv.text();
check(csvText.includes('"STT"') && csvText.includes("Ngày điền phiếu dấu hiệu"), "CSV contains identity and both-paper date headers");
const assets = new Set(["/assets/Logo.png", "/assets/bk_name_vi.png", "/assets/team_members.jpg"]);
for (const html of pages.values()) {
  const dom = new JSDOM(html, { url: base }); // Parse only; never run remote scripts.
  for (const element of dom.window.document.querySelectorAll('script[src],link[rel="stylesheet"]')) {
    const url = new URL(element.src || element.href, base);
    if (url.origin === base) assets.add(url.pathname);
  }
  dom.window.close();
}
const paths = [...assets];
for (let offset = 0; offset < paths.length; offset += 4) {
  await Promise.all(paths.slice(offset, offset + 4).map(async path => {
    const response = await request(path);
    check(response.status === 200, "Asset available: " + path, response.status);
    await response.arrayBuffer();
  }));
}
observations.assetsChecked = assets.size;
const publicHome = await (await request("/")).text();
const publicDom = new JSDOM(publicHome, { url: base });
check(!publicDom.window.document.querySelector('header a[href="/screening"],header a[href="/dashboard"]'), "Guest navigation hides admin pages");
check(!publicDom.window.document.querySelector('a[href="/contribute"]'), "Paused donations hidden from home");
check(!pages.get("/contribute").includes("/assets/donation-qr.png"), "Paused donations page hides QR");
check(publicDom.window.document.querySelectorAll(".event-map-link").length === 1, "Only the current school campus is listed");
check(!publicDom.window.document.body.textContent.includes("Chư Jo"), "Removed branch campus is absent");
publicDom.window.close();
const finalRoster = (await (await request("/api/roster?date=" + date, { cookie })).json()).students;
check(finalRoster.length === 215 && !finalRoster.some(s => s.id.startsWith("qa-online-")), "No QA students created in production");
const after = (await (await request("/api/submissions", { cookie })).json()).submissions;
observations.submissionsAfter = after.length;
observations.medicalSnapshotUnchanged = createHash("sha256").update(JSON.stringify(before)).digest("hex") === createHash("sha256").update(JSON.stringify(after)).digest("hex");
const logout = await request("/api/auth", { method: "DELETE", cookie, headers: { origin: base } });
check(logout.status === 200 && /Max-Age=0/i.test(logout.headers.get("set-cookie") ?? ""), "Logout clears the session cookie");
const report = { site: base, checkedAt: new Date().toISOString(), observations, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass), results };
mkdirSync(".data/qa-online", { recursive: true });
writeFileSync(".data/qa-online/report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...observations, passed: report.passed, failed: report.failed, report: ".data/qa-online/report.json" }, null, 2));
if (report.failed.length) process.exitCode = 1;
