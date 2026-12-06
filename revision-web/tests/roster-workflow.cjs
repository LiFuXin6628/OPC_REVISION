const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

// Component/event tests in an isolated DOM, without accessing any real browser or student data.
async function workspace(run) {
  const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "http://localhost/screening/students", runScripts: "outside-only" });
  const context = dom.getInternalVMContext();
  const errors = [];
  context.process = process;
  context.console = { ...console, error: (...args) => errors.push(args.join(" ")) };
  context.IS_REACT_ACT_ENVIRONMENT = true;
  const records = [
    { id: "one", name: "Đặng Thị Ánh", grade: "3A", gender: "Nữ", school: "School", exam: null, survey: null },
    { id: "two", name: "Trần Minh Anh", grade: "3B", gender: "Nam", school: "School", exam: null, survey: null },
    { id: "three", name: "Đặng Thị Ánh", grade: "3A", gender: "Nữ", school: "School", exam: null, survey: null },
  ];
  const calls = [];
  let save = async payload => ({ ok: true, status: 200, json: async () => ({ entry: { ...payload, revision: "9fdcfd34-e5dc-4c87-82b9-886dbba9675b" } }) });
  context.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (options.method === "PUT") return save(JSON.parse(options.body));
    return { status: 200, ok: true, json: async () => ({ students: structuredClone(records) }) };
  };
  let confirms = 0, confirmResult = false;
  context.confirm = () => { confirms++; return confirmResult; };
  const modules = new Map();
  const sourceRoot = path.resolve(__dirname, "../src");
  function load(file) {
    file = path.resolve(file);
    if (modules.has(file)) return modules.get(file).exports;
    const module = { exports: {} };
    modules.set(file, module);
    const resolve = createRequire(file);
    const localRequire = name => {
      if (name === "next/link") return { __esModule: true, default: props => React.createElement("a", props) };
      if (name === "react" || name.startsWith("react/") || name.startsWith("react-dom") || name === "scheduler") return load(resolve.resolve(name));
      if (name.startsWith("@/")) return loadSource(path.join(sourceRoot, name.slice(2)));
      if (name.startsWith(".")) {
        if (file.startsWith(sourceRoot)) return loadSource(path.resolve(path.dirname(file), name));
        const resolved = resolve.resolve(name);
        return resolved.includes("node_modules") ? load(resolved) : loadSource(resolved);
      }
      return resolve(name);
    };
    let text = fs.readFileSync(file, "utf8");
    module.require = localRequire;
    if (/\.tsx?$/.test(file)) text = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    vm.runInContext(`(function(require,module,exports){${text}\n})`, context, { filename: file })(localRequire, module, module.exports);
    return module.exports;
  }
  function loadSource(file) {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return load(file);
    return load(fs.existsSync(file + ".tsx") ? file + ".tsx" : file + ".ts");
  }
  const React = load(require.resolve("react"));
  const { createRoot } = load(require.resolve("react-dom/client"));
  const { RosterWorkspace } = loadSource(path.join(sourceRoot, "components/screening/roster-workspace"));
  const root = createRoot(dom.window.document.getElementById("root"));
  const document = dom.window.document;
  const act = React.act;
  const button = text => [...document.querySelectorAll("button")].find(b => b.textContent === text);
  const labelInput = text => [...document.querySelectorAll("label")].find(l => l.textContent.startsWith(text))?.querySelector("input");
  async function click(element) { assert.ok(element, "Missing control"); await act(async () => element.click()); }
  async function change(element, value) {
    assert.ok(element, "Missing input");
    await act(async () => {
      const proto = element.tagName === "SELECT" ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(element, value);
      element.dispatchEvent(new dom.window.Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    });
  }
  async function submit() { await act(async () => document.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }))); }
  try {
    await act(async () => root.render(React.createElement(RosterWorkspace, { today: "2026-12-07" })));
    await run({ document, dom, act, click, change, submit, button, labelInput, calls, setSave: fn => { save = fn; }, getConfirms: () => confirms, setConfirm: value => { confirmResult = value; } });
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally { await act(async () => root.unmount()); dom.window.close(); }
}

test("class + accent-insensitive autocomplete + keyboard selection keep duplicate identities separate", async () => workspace(async w => {
  await w.change(w.document.querySelector("select"), "3A");
  const search = w.document.getElementById("student-search");
  await w.change(search, "dang thi anh");
  assert.equal(w.document.querySelectorAll('[role="option"]').length, 2);
  assert.equal(w.document.querySelectorAll("tbody tr").length, 2);
  await w.act(async () => {
    search.dispatchEvent(new w.dom.window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  await w.act(async () => search.dispatchEvent(new w.dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  assert.ok(w.document.querySelector('[aria-label="Nhập hai phiếu"]').textContent.includes("one"));
  assert.equal(w.document.querySelectorAll('[role="option"]').length, 0);
}));

test("numeric symptoms tick the correct boxes; saved signs cannot be cleared without explicit confirmation", async () => workspace(async w => {
  await w.click(w.document.querySelector(".roster-name"));
  await w.click(w.button("Phiếu dấu hiệu"));
  assert.ok(w.document.querySelectorAll(".checklist label")[4].textContent.includes("nhoè"));
  assert.ok(!w.document.querySelectorAll(".checklist label")[4].textContent.includes("đôi"));
  await w.change(w.labelInput("Nhập nhanh"), "1, 3, 10");
  assert.deepEqual([...w.document.querySelectorAll(".checklist input")].map((input, i) => input.checked ? i + 1 : null).filter(Boolean), [1, 3, 10]);
  await w.submit();
  assert.deepEqual(JSON.parse(w.calls.find(c => c.options.method === "PUT").options.body).symptoms, [0, 2, 9]);
  await w.click(w.button("Phiếu kết quả khám"));
  await w.click(w.button("Phiếu dấu hiệu"));
  await w.change(w.labelInput("Nhập nhanh"), "");
  const before = w.calls.length;
  await w.submit();
  assert.equal(w.calls.length, before);
  assert.ok(w.document.querySelector('[role="alert"]').textContent.includes("xác nhận"));
  await w.click([...w.document.querySelectorAll("form label.check")].find(l => l.textContent.includes("Phiếu đã được kiểm tra")).querySelector("input"));
  await w.submit();
  const payload = JSON.parse(w.calls.filter(c => c.options.method === "PUT").at(-1).options.body);
  assert.deepEqual(payload.symptoms, []);
  assert.ok(payload.expectedRevision);
}));

test("401, conflict and network failure preserve the current paper and allow retry", async () => workspace(async w => {
  await w.click(w.document.querySelector(".roster-name"));
  await w.click(w.button("Phiếu dấu hiệu"));
  await w.change(w.labelInput("Nhập nhanh"), "2, 7");
  for (const failure of [
    async () => ({ status: 401, ok: false }),
    async () => ({ status: 409, ok: false, json: async () => ({ message: "Phiếu đã được cập nhật ở tab khác" }) }),
    async () => { throw new Error("Network failure"); },
  ]) {
    w.setSave(failure);
    await w.submit();
    assert.equal(w.labelInput("Nhập nhanh").value, "2, 7");
    assert.ok(w.document.querySelector('[role="alert"]'));
    assert.equal(w.button("Lưu phiếu dấu hiệu").disabled, false);
  }
}));

test("unsaved edits survive a same-student click and cancelled navigation/reload", async () => workspace(async w => {
  await w.click(w.document.querySelector(".roster-name"));
  await w.change(w.document.querySelector('[name="leftEye.sph"]'), "-2.25");
  await w.click(w.document.querySelector(".roster-name"));
  const anchor = w.document.querySelector('a[href="/dashboard"]');
  let allowed;
  await w.act(async () => { allowed = anchor.dispatchEvent(new w.dom.window.MouseEvent("click", { bubbles: true, cancelable: true })); });
  assert.equal(allowed, false);
  const before = w.calls.length;
  await w.click(w.button("Tải lại danh sách"));
  assert.equal(w.calls.length, before);
  assert.equal(w.document.querySelector('[name="leftEye.sph"]').value, "-2.25");
  assert.equal(w.getConfirms(), 2);
}));

test("while saving, identity/date/paper selection and navigation cannot race with a save", async () => workspace(async w => {
  await w.click(w.document.querySelector(".roster-name"));
  await w.change(w.document.querySelector('[name="rightEye.sph"]'), "0");
  let finish;
  w.setSave(payload => new Promise(resolve => { finish = () => resolve({ status: 200, ok: true, json: async () => ({ entry: { ...payload, revision: "9fdcfd34-e5dc-4c87-82b9-886dbba9675b" } }) }); }));
  await w.submit();
  assert.ok(finish);
  assert.ok(w.document.querySelector("select").matches(":disabled"));
  assert.equal(w.button("Phiếu dấu hiệu").disabled, true);
  assert.ok([...w.document.querySelectorAll(".roster-name")].every(b => b.disabled));
  let allowed;
  await w.act(async () => { allowed = w.document.querySelector('a[href="/dashboard"]').dispatchEvent(new w.dom.window.MouseEvent("click", { bubbles: true, cancelable: true })); });
  assert.equal(allowed, false);
  await w.act(async () => finish());
  assert.equal(w.button("Phiếu dấu hiệu").disabled, false);
  assert.ok(w.document.querySelector('[role="status"]').textContent);
  assert.equal(w.document.querySelector('[name="rightEye.sph"]').value, "0");
}));
