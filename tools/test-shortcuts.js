// Dev check for the shortcut rules: node tools/test-shortcuts.js
const assert = require("assert");
const { DEFAULTS, normalize, validate } = require("../src/engine/shortcuts");

const ok = (name, a) => {
  const r = validate(name, a, DEFAULTS);
  assert(r.ok, `${a}: ${r.error}`);
  return r.accelerator;
};
const no = (name, a, why) => {
  const r = validate(name, a, DEFAULTS);
  assert(!r.ok && why.test(r.error), `${a}: ${JSON.stringify(r)}`);
};

assert.strictEqual(normalize("Shift+Ctrl+K"), "Ctrl+Shift+K");
assert.strictEqual(normalize("Ctrl+Nope"), null);
for (const a of ["Ctrl+Shift+Space", "Ctrl+Alt+K", "Ctrl+Space", "F8", "Ctrl+Shift+K", "Alt+Shift+/"]) ok("summon", a);
ok("selection", "Ctrl+Alt+D");
no("summon", "K", /Ctrl or Alt/);
no("summon", "Shift+K", /Ctrl or Alt/);
no("summon", "Ctrl+C", /likely used/);
no("summon", "Ctrl+Shift+T", /closed tab/);
no("summon", "Alt+F4", /closes windows/);
no("summon", "Ctrl+Shift+D", /already your/);
no("selection", "Ctrl+Shift+Space", /already your/);
no("selection", "Alt+Shift+D", /needs Ctrl/);
no("summon", "Super+K", /Use Ctrl or Alt/);
no("summon", null, /Use Ctrl or Alt/);
no("__proto__", "Ctrl+Alt+K", /Unknown/);
console.log("all passed");
