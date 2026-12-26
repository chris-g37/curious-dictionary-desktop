// Dev check for back/forward: node tools/test-trail.js
const assert = require("assert");
const { createTrail } = require("../src/shared/trail");

const t = createTrail();
assert(!t.canBack() && !t.canForward() && t.back() === null && t.forward() === null);
t.visit("apple");
assert(!t.canBack());
t.visit("banana");
t.visit("cherry");
assert.strictEqual(t.peekBack(), "banana");
assert.strictEqual(t.back(), "banana");
assert.strictEqual(t.back(), "apple");
assert(!t.canBack());
assert.strictEqual(t.forward(), "banana");
assert.strictEqual(t.peekForward(), "cherry");
t.visit("Banana"); // searching the same word again changes nothing
assert(t.canForward());
t.visit("date"); // a new word drops the forward part
assert(!t.canForward());
assert.strictEqual(t.back(), "banana");
t.forward();
t.leave(); // cleared the box: Back returns to the word that was open
assert(!t.canForward());
assert.strictEqual(t.back(), "date");
assert.strictEqual(t.back(), "banana");
const typo = createTrail();
typo.visit("serendipity");
typo.visit("epathy");
typo.miss();
typo.visit("apathy"); // picked from "Did you mean"
assert.strictEqual(typo.back(), "serendipity");
assert.strictEqual(typo.forward(), "apathy");
const long = createTrail();
for (let i = 0; i < 80; i++) long.visit("w" + i);
let steps = 0;
while (long.back()) steps++;
assert.strictEqual(steps, 49);
console.log("all passed");
