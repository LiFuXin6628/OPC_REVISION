const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const { TextEncoder, TextDecoder } = require("node:util");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

async function hydrate({ injectRoot = false, injectBody = false, mismatchChild = false }) {
  const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "http://localhost", runScripts: "outside-only" });
  const context = dom.getInternalVMContext();
  const errors = [], recoverable = [];
  Object.assign(context, { process, Buffer, TextEncoder, TextDecoder, IS_REACT_ACT_ENVIRONMENT: true,
    console: { ...console, error: (...args) => errors.push(args.join(" ")) } });
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const resolve = createRequire(file);
    const localRequire = name => {
      if (name.endsWith(".css")) return {};
      if (name === "@/components/layout/site-chrome") return {
        Header: () => React.createElement("header", null, "Header"),
        Footer: () => React.createElement("footer", null, "Footer"),
      };
      if (name === "react" || name.startsWith("react/") || name.startsWith("react-dom") || name === "scheduler" || name.startsWith(".")) return load(resolve.resolve(name));
      return resolve(name);
    };
    module.require = localRequire;
    let code = fs.readFileSync(file, "utf8");
    if (file.endsWith(".tsx")) code = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInContext(`(function(require,module,exports){${code}\n})`, context, { filename: file })(localRequire, module, module.exports);
    return module.exports;
  }
  const React = load(require.resolve("react"));
  const { renderToString } = load(require.resolve("react-dom/server"));
  const { hydrateRoot } = load(require.resolve("react-dom/client"));
  const { default: RootLayout } = load(path.resolve(__dirname, "../src/app/layout.tsx"));
  function Counter({ label }) {
    const [count, setCount] = React.useState(0);
    return React.createElement("button", { id: "counter", onClick: () => setCount(count + 1) }, label + ": " + count);
  }
  const tree = label => React.createElement(RootLayout, { children: React.createElement(Counter, { label }) });
  const markup = renderToString(tree("Count"));
  dom.window.document.open(); dom.window.document.write("<!doctype html>" + markup); dom.window.document.close();
  if (injectRoot) {
    dom.window.document.documentElement.setAttribute("data-be-installed", "true");
    dom.window.document.documentElement.setAttribute("data-liner-highlight-ready", "true");
  }
  if (injectBody) {
    dom.window.document.body.setAttribute("data-liner-extension-version", "7.18.57");
    dom.window.document.body.setAttribute("data-new-gr-c-s-check-loaded", "14.1353.0");
    dom.window.document.body.setAttribute("data-gr-ext-installed", "");
  }
  let root;
  try {
    await React.act(async () => { root = hydrateRoot(dom.window.document, tree(mismatchChild ? "Different" : "Count"), { onRecoverableError: error => recoverable.push(error.message) }); });
    await React.act(async () => dom.window.document.getElementById("counter").click());
    assert.equal(dom.window.document.getElementById("counter").textContent, (mismatchChild ? "Different" : "Count") + ": 1");
    return { errors, recoverable, markup };
  } finally { if (root) await React.act(async () => root.unmount()); dom.window.close(); }
}

test("clean root layout hydrates and event handlers work", async () => {
  const result = await hydrate({});
  assert.equal(result.errors.length, 0);
  assert.equal(result.recoverable.length, 0);
});
test("extension-injected html attributes do not trigger hydration warnings", async () => {
  const result = await hydrate({ injectRoot: true });
  assert.equal(result.errors.length, 0, result.errors.join("\n"));
  assert.equal(result.recoverable.length, 0);
  assert.ok(!result.markup.includes("data-liner-highlight-ready"));
});
test("real mismatches inside the form/page remain detectable", async () => {
  const result = await hydrate({ injectRoot: true, injectBody: true, mismatchChild: true });
  assert.ok(result.recoverable.some(message => /hydrat|match/i.test(message)));
});
test("LINER/Grammarly body attributes do not produce another root warning", async () => {
  const result = await hydrate({ injectRoot: true, injectBody: true });
  assert.equal(result.errors.length, 0, result.errors.join("\n"));
  assert.equal(result.recoverable.length, 0);
});
