// "Did you mean": how far apart two spellings are, weighted towards the
// mistakes people really make. Pure functions, no database access, so they can
// be tested on their own (tools/test-spelling.js).
//
// A plain edit distance treats every mistake the same. Here a vowel swapped for
// another vowel (epathy -> apathy), a doubled or missing double letter
// (occured -> occurred), two letters the wrong way round (freind -> friend) and
// letters that sound alike (c/k, s/z) cost less than an unrelated letter.
const VOWELS = new Set("aeiouy");
const SOUND_PAIRS = new Set(["ck", "cs", "kq", "sz", "fv", "gj", "bp", "dt", "mn", "cq"].flatMap((p) => [p, p[1] + p[0]]));

const CLOSE = 0.6;
const DOUBLED = 0.5;
const SWAPPED = 0.7;

function substitutionCost(a, b) {
  if (a === b) return 0;
  if ((VOWELS.has(a) && VOWELS.has(b)) || SOUND_PAIRS.has(a + b)) return CLOSE;
  return 1;
}

// Letters that can stand in for each other share a group, so two words whose
// groups differ a lot can be thrown out without measuring them: every group
// missing on one side costs at least one full mistake.
const GROUPS = ["aeiouy", "ckqsz", "fv", "gj", "bp", "dt", "mn", "h", "l", "r", "w", "x"];
const GROUP_BIT = new Uint32Array(128);
GROUPS.forEach((letters, i) => [...letters].forEach((c) => (GROUP_BIT[c.charCodeAt(0)] = 1 << i)));

function groupMask(word) {
  let mask = 0;
  for (let i = 0; i < word.length; i++) mask |= GROUP_BIT[word.charCodeAt(i)] || 0;
  return mask;
}

function bitCount(n) {
  let count = 0;
  for (; n; n &= n - 1) count++;
  return count;
}

const leastCost = (maskA, maskB) => Math.max(bitCount(maskA & ~maskB), bitCount(maskB & ~maskA));

// Weighted edit distance with neighbouring-letter swaps. Gives up (returns
// Infinity) as soon as the answer must be above `max`. The three rows are
// reused between calls: this runs tens of thousands of times per search.
let rowA = new Float64Array(64);
let rowB = new Float64Array(64);
let rowC = new Float64Array(64);

function distance(a, b, max = Infinity) {
  // Every inserted or removed letter costs at least DOUBLED.
  if (Math.abs(a.length - b.length) * DOUBLED > max) return Infinity;
  if (b.length >= rowA.length) {
    [rowA, rowB, rowC] = [0, 0, 0].map(() => new Float64Array(b.length + 1));
  }
  let prev2 = rowA;
  let prev = rowB;
  let row = rowC;
  prev[0] = 0;
  for (let j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + (j > 1 && b[j - 1] === b[j - 2] ? DOUBLED : 1);
  let prevMin = 0;
  for (let i = 1; i <= a.length; i++) {
    const ca = a[i - 1];
    const before = i > 1 ? a[i - 2] : "";
    const removeCost = ca === before ? DOUBLED : 1;
    row[0] = prev[0] + removeCost;
    let min = row[0];
    for (let j = 1; j <= b.length; j++) {
      const cb = b[j - 1];
      let best = ca === cb ? prev[j - 1] : prev[j - 1] + substitutionCost(ca, cb);
      const removed = prev[j] + removeCost;
      if (removed < best) best = removed;
      const added = row[j - 1] + (j > 1 && cb === b[j - 2] ? DOUBLED : 1);
      if (added < best) best = added;
      if (i > 1 && j > 1 && ca === b[j - 2] && before === cb) {
        const swapped = prev2[j - 2] + SWAPPED;
        if (swapped < best) best = swapped;
      }
      row[j] = best;
      if (best < min) min = best;
    }
    // A swap can reach back two rows, so both must be over the line to stop.
    if (min > max && prevMin > max) return Infinity;
    prevMin = min;
    const spare = prev2;
    prev2 = prev;
    prev = row;
    row = spare;
  }
  return prev[b.length] <= max ? prev[b.length] : Infinity;
}

// Rough sound-alike spelling: fisics and physics both become "fisics".
function soundKey(word) {
  return word
    .replace(/^(kn|gn|pn)/, "n")
    .replace(/^wr/, "r")
    .replace(/^ps/, "s")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k");
}

const SOUND_PENALTY = 0.4;
const HAS_SOUND_SPELLING = /ph|ck|^(kn|gn|pn|wr|ps)/;

// Prepares a typed word once, then scores any number of candidates against it:
// the better of "looks like" and "sounds like", or Infinity when it is too far.
function createMatcher(typed) {
  const max = maxCost(typed.length);
  const typedKey = soundKey(typed);
  const typedHasSound = HAS_SOUND_SPELLING.test(typed);
  const typedMask = groupMask(typed);
  const typedKeyMask = groupMask(typedKey);
  return (candidate) => {
    const looks = leastCost(typedMask, groupMask(candidate)) > max ? Infinity : distance(typed, candidate, max);
    if (looks <= CLOSE) return looks;
    if (!typedHasSound && !HAS_SOUND_SPELLING.test(candidate)) return looks;
    const key = soundKey(candidate);
    const left = Math.min(looks, max) - SOUND_PENALTY;
    if (leastCost(typedKeyMask, groupMask(key)) > left) return looks;
    return Math.min(looks, distance(typedKey, key, left) + SOUND_PENALTY);
  };
}

// Short words need a tight limit or everything looks similar.
function maxCost(length) {
  if (length <= 3) return 1;
  if (length <= 5) return 1.6;
  if (length <= 8) return 2.1;
  return 2.4;
}

// Every spelling one mistake away, for looking up rarer words directly.
function oneEditAway(word) {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const out = new Set();
  for (let i = 0; i <= word.length; i++) {
    const head = word.slice(0, i);
    const tail = word.slice(i);
    if (tail) out.add(head + tail.slice(1));
    if (tail.length > 1) out.add(head + tail[1] + tail[0] + tail.slice(2));
    for (const c of letters) {
      if (tail) out.add(head + c + tail.slice(1));
      out.add(head + c + tail);
    }
  }
  out.delete(word);
  out.delete("");
  return out;
}

module.exports = { distance, soundKey, createMatcher, oneEditAway };
