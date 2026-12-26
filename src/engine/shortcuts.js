// Rules for the two global shortcuts the user can change in Settings. Pure
// functions: main.js does the actual registering with Windows.
//
// Accelerators are Electron strings such as "Ctrl+Shift+Space".
const DEFAULTS = { summon: "Ctrl+Shift+Space", selection: "Ctrl+Shift+D" };
const NAMES = { summon: "Show search bar", selection: "Look up selected word" };

const MODIFIERS = ["Ctrl", "Alt", "Shift"];
const KEY = /^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Space|[-=[\];'`\\,./])$/;

// Windows happily hands an app shortcut like Ctrl+Shift+T over to us, which
// would then stop working everywhere else. So the well-known ones are refused
// by name.
const TAKEN = {
  "Ctrl+Shift+T": "reopens a closed tab in browsers",
  "Ctrl+Shift+N": "opens a private window or a new folder",
  "Ctrl+Shift+V": "pastes without formatting",
  "Ctrl+Shift+C": "copies in terminals and opens browser tools",
  "Ctrl+Shift+Z": "is Redo in many apps",
  "Ctrl+Shift+S": "is Save As in many apps",
  "Ctrl+Shift+P": "opens the command menu or a private window",
  "Ctrl+Shift+I": "opens browser developer tools",
  "Ctrl+Shift+R": "reloads the page in browsers",
  "Ctrl+Shift+W": "closes the window in browsers",
  "Alt+Space": "opens the window menu in Windows",
  "Alt+F4": "closes windows",
  "Ctrl+F4": "closes tabs",
  F1: "is Help in most apps",
  F2: "is Rename in Windows",
  F3: "is Find in most apps",
  F5: "refreshes pages",
  F11: "is full screen in most apps",
  F12: "is reserved by Windows",
};

// Puts the parts in a fixed order; null if it isn't a shortcut at all.
function normalize(accelerator) {
  if (typeof accelerator !== "string" || accelerator.length > 40) return null;
  const parts = accelerator.split("+");
  const key = parts.pop();
  if (!KEY.test(key) || parts.some((p) => !MODIFIERS.includes(p))) return null;
  return [...MODIFIERS.filter((m) => parts.includes(m)), key].join("+");
}

// name: "summon" | "selection"; current: { summon, selection }.
// Returns { ok: true, accelerator } or { ok: false, error }.
function validate(name, accelerator, current) {
  const fail = (error) => ({ ok: false, error });
  if (!Object.hasOwn(DEFAULTS, name)) return fail("Unknown shortcut.");
  const clean = normalize(accelerator);
  if (!clean) return fail("Use Ctrl or Alt together with a letter, a number, Space or a function key.");

  const parts = clean.split("+");
  const key = parts.pop();
  const isFunctionKey = /^F\d+$/.test(key);
  const hasMain = parts.includes("Ctrl") || parts.includes("Alt");

  if (!isFunctionKey && !hasMain) return fail("Add Ctrl or Alt, otherwise it would fire while you type.");
  if (TAKEN[clean]) return fail(`${clean} ${TAKEN[clean]}. Pick another one.`);
  if (!isFunctionKey && key !== "Space" && parts.length < 2) {
    return fail(`${clean} is likely used inside other apps. Add one more key, such as Ctrl+Alt+${key}.`);
  }
  // Looking up a selection sends Ctrl+C to the other app, and a held Alt on its
  // own would open that app's menu instead.
  if (name === "selection" && parts.includes("Alt") && !parts.includes("Ctrl")) {
    return fail("This one needs Ctrl in it, because it copies the selected word for a moment.");
  }
  const other = name === "summon" ? "selection" : "summon";
  if (current[other] === clean) return fail(`${clean} is already your “${NAMES[other]}” shortcut.`);
  return { ok: true, accelerator: clean };
}

module.exports = { DEFAULTS, NAMES, normalize, validate };
