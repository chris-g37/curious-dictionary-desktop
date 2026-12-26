// Dev check for the "Did you mean" suggestions, no Electron needed:
//   node tools/test-spelling.js
// Uses the real pack in dist-pack/ (full preferred).
const assert = require("assert");
const path = require("path");
const { createPack } = require("../src/engine/pack");
const { distance } = require("../src/engine/spelling");

const pack = createPack(() => path.join(__dirname, "..", "dist-pack"));
assert(pack.isAvailable(), "put a pack in dist-pack/ first");

// typed -> the word that must come first.
const FIRST = {
  epathy: "apathy",
  apathi: "apathy",
  petrikor: "petrichor",
  recieved: "received",
  occured: "occurred",
  fisics: "physics",
  filosofy: "philosophy",
  enviroment: "environment",
  seperete: "separate",
  serindipity: "serendipity",
  ubiqitous: "ubiquitous",
  onomatopea: "onomatopoeia",
  intresting: "interesting",
  maintainance: "maintenance",
  necesary: "necessary",
};
// typed -> a word that must be somewhere in the list.
const INCLUDES = { nemonic: "mnemonic", acomodate: "accommodate", epathy: "empathy" };

let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    console.log("PASS ", name);
  } catch (e) {
    failed++;
    console.log("FAIL ", name, "->", e.message);
  }
};
const words = (typed) => pack.suggest(typed).map((s) => s.word.toLowerCase());

for (const [typed, want] of Object.entries(FIRST)) {
  check(`${typed} -> ${want}`, () => assert.strictEqual(words(typed)[0], want, words(typed).join(", ")));
}
for (const [typed, want] of Object.entries(INCLUDES)) {
  check(`${typed} includes ${want}`, () => assert(words(typed).includes(want), words(typed).join(", ")));
}
check("never suggests the typed word, never more than 5", () => {
  for (const typed of ["epathy", "wierd", "kat", "teh"]) {
    const out = words(typed);
    assert(out.length <= 5 && !out.includes(typed), `${typed}: ${out}`);
  }
});
check("odd input does not throw", () => {
  for (const typed of ["", "a", "  ", "zzzzqx", "naïve?", "%_'", "日本", "x".repeat(100)]) pack.suggest(typed);
});
check("distance: vowel swap < missing letter < unrelated", () => {
  assert(distance("epathy", "apathy") < distance("epathy", "empathy"));
  assert(distance("occured", "occurred") < distance("occured", "accused"));
  assert.strictEqual(distance("cat", "cat"), 0);
  assert.strictEqual(distance("cat", "elephant", 2), Infinity);
});

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
