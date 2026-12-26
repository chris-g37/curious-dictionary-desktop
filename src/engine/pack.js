// Reads the offline dictionary pack (see tools/build-pack.js for the schema).
// node:sqlite pages the file in as needed, so the pack is never loaded whole
// into memory. The handle is opened on first use and reopened if the pack file
// changes (e.g. full pack installed over core).
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const { createMatcher, oneEditAway } = require("./spelling");

const SOURCE_LABEL = "Offline · Wiktionary";
const MAX_SUGGESTIONS = 5;
// "Did you mean" scores: roughly the number of spelling mistakes, plus up to
// ~0.7 for how uncommon the word is.
const RARE_WORD = 1.6;
const CONVINCING = 2.4;

// "occurred" of "occur", but not "recieve" of "receive".
function isInflection(form, lemma) {
  const ending = /(?:s|ed|ing|er|est)$/.exec(form);
  return Boolean(ending) && !lemma.endsWith(ending[0]);
}

// Prefers the full pack, falls back to core. Returns null if neither exists.
function findPackFile(packDir) {
  for (const name of ["curious-en-full.db", "curious-en-core.db"]) {
    const file = path.join(packDir, name);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

function createPack(getPackDir) {
  let db = null;
  let openFile = null;
  let stmts = null;

  // Returns the prepared statements, or null when no usable pack is installed.
  function open() {
    const file = findPackFile(getPackDir());
    if (file !== openFile) {
      close();
      if (file) {
        try {
          db = new DatabaseSync(file, { readOnly: true });
          const hasTable = (name) =>
            db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;
          stmts = {
            byWord: db.prepare("SELECT id, word, pos, ipa, etymology FROM entries WHERE word_lower = ? ORDER BY id"),
            senses: db.prepare("SELECT gloss, example FROM senses WHERE entry_id = ? ORDER BY idx"),
            redirects: db.prepare("SELECT DISTINCT lemma FROM redirects WHERE form = ? OR form = ?"),
            // Packs built before the ranking existed have no freq table.
            ranked: hasTable("freq")
              ? db.prepare(
                  "SELECT word_lower FROM freq WHERE word_lower >= ? AND word_lower < ? ORDER BY rank LIMIT ?"
                )
              : null,
            everyday: hasTable("freq")
              ? db.prepare("SELECT word_lower, rank FROM freq WHERE LENGTH(word_lower) BETWEEN ? AND ?")
              : null,
            // Which word a form belongs to, the most common one first.
            formOf: hasTable("freq")
              ? db.prepare(
                  `SELECT r.lemma, f.rank FROM redirects r LEFT JOIN freq f ON f.word_lower = LOWER(r.lemma)
                   WHERE r.form = ? ORDER BY COALESCE(f.rank, 1000000) LIMIT 1`
                )
              : db.prepare("SELECT lemma, NULL AS rank FROM redirects WHERE form = ? LIMIT 1"),
            display: db.prepare("SELECT word, pos FROM entries WHERE word_lower = ? ORDER BY id LIMIT 1"),
            range: db.prepare(
              `SELECT MIN(word) AS word, MIN(pos) AS pos FROM entries
               WHERE word_lower >= ? AND word_lower < ?
               GROUP BY word_lower
               ORDER BY ABS(LENGTH(word_lower) - ?), word_lower
               LIMIT ?`
            ),
          };
        } catch (err) {
          // Corrupt or half-copied file: behave as if no pack were installed.
          close();
          return null;
        }
      }
      openFile = file;
    }
    return stmts;
  }

  function close() {
    if (db) {
      try {
        db.close();
      } catch (err) {
        // Already closed; nothing to do.
      }
    }
    db = null;
    stmts = null;
    openFile = null;
  }

  // Small facts for the UI ("412,806 words · EN"); null when no pack is installed.
  function info() {
    const q = open();
    if (!q) return null;
    const meta = {};
    for (const r of db.prepare("SELECT key, value FROM meta").all()) meta[r.key] = r.value;
    return {
      language: meta.language || "en",
      profile: meta.profile || "",
      version: meta.version || "",
      entries: Number(meta.entry_count) || 0,
      buildDate: (meta.build_date || "").slice(0, 10),
    };
  }

  function isAvailable() {
    return open() !== null;
  }

  // Exact lookup. Inflections first ("ran" -> run), then the word's own
  // entries, as tools/lookup.js does. Returns a normalized entry or null.
  function lookup(word) {
    const q = open();
    if (!q) return null;
    const lower = word.toLowerCase();

    const lemmas = q.redirects.all(word, lower).map((r) => r.lemma);
    const rows = [];
    const seen = new Set();
    for (const lemma of lemmas) {
      for (const row of q.byWord.all(lemma.toLowerCase())) {
        if (!seen.has(row.id)) {
          seen.add(row.id);
          rows.push(row);
        }
      }
    }
    for (const row of q.byWord.all(lower)) {
      if (!seen.has(row.id)) {
        seen.add(row.id);
        rows.push(row);
      }
    }
    if (rows.length === 0) return null;

    const parts = rows.map((row) => ({
      pos: row.pos,
      senses: q.senses.all(row.id).map((s) => ({
        text: s.gloss,
        example: s.example ? s.example.split("\n")[0] : null,
      })),
    }));

    const entry = {
      word: rows[0].word,
      source: "offline",
      sourceLabel: SOURCE_LABEL,
      pronunciation: (rows.find((r) => r.ipa) || {}).ipa || null,
      parts,
    };
    const etymology = (rows.find((r) => r.etymology) || {}).etymology;
    if (etymology) entry.etymology = etymology;
    if (lemmas.length > 0 && rows[0].word.toLowerCase() !== lower) {
      entry.redirectedFrom = word;
    }
    return entry;
  }

  // First definition of a word, for list views (Saved). Follows a redirect if
  // the word has no entry of its own. Null when the pack has nothing.
  function gloss(word) {
    const q = open();
    if (!q) return null;
    const lower = word.toLowerCase();
    let rows = q.byWord.all(lower);
    if (rows.length === 0) {
      for (const { lemma } of q.redirects.all(word, lower)) {
        rows = q.byWord.all(lemma.toLowerCase());
        if (rows.length) break;
      }
    }
    for (const row of rows) {
      const first = q.senses.get(row.id);
      if (first) return first.gloss;
    }
    return null;
  }

  // Words starting with `prefix` (already lowercase): everyday words by the
  // pack's frequency rank first, then unranked words of similar length.
  // [{ word, pos }]. Used for autocomplete (Task 3) and near matches.
  function complete(prefix, limit = MAX_SUGGESTIONS) {
    const q = open();
    if (!q || prefix.length < 2) return [];
    const hi = prefix + "￿";
    const out = [];
    const seen = new Set();
    if (q.ranked) {
      for (const { word_lower } of q.ranked.all(prefix, hi, limit)) {
        const row = q.display.get(word_lower);
        if (row) {
          seen.add(word_lower);
          out.push({ word: row.word, pos: row.pos });
        }
      }
    }
    if (out.length < limit) {
      // Over-fetch so words already taken from the ranked list can be skipped.
      for (const row of q.range.all(prefix, hi, prefix.length, limit * 2)) {
        if (out.length >= limit) break;
        if (!seen.has(row.word.toLowerCase())) out.push({ word: row.word, pos: row.pos });
      }
    }
    return out;
  }

  // Words spelled like `lower`, best first. Everyday words are scanned one row
  // at a time (nothing is kept but the few that match); rarer words are only
  // tried when they are a single mistake away. The final order mixes how close
  // the spelling is with how common the word is.
  function similar(lower) {
    const q = open();
    if (!q || lower.length < 3) return [];
    const costOf = createMatcher(lower);
    const scored = new Map();
    const commonness = (rank) => 0.12 * Math.log10(rank + 1);

    if (q.everyday) {
      for (const { word_lower, rank } of q.everyday.iterate(lower.length - 2, lower.length + 2)) {
        const cost = costOf(word_lower);
        if (cost !== Infinity && word_lower !== lower) scored.set(word_lower, cost + commonness(rank));
      }
    }
    for (const candidate of oneEditAway(lower)) {
      if (scored.has(candidate) || candidate.length < 3) continue;
      const cost = costOf(candidate);
      if (cost === Infinity) continue;
      if (q.display.get(candidate)) {
        scored.set(candidate, cost + RARE_WORD);
        continue;
      }
      // No entry of its own: either an inflection (occurred -> occur), which is
      // a fine suggestion, or a known misspelling (recieve -> receive), where
      // the word it points to is the one to offer.
      const form = q.formOf.get(candidate);
      if (!form) continue;
      const lemma = form.lemma.toLowerCase();
      const word = isInflection(candidate, lemma) ? candidate : lemma;
      const score = cost + (form.rank === null ? RARE_WORD : commonness(form.rank) + 0.1);
      if (!(scored.get(word) <= score)) scored.set(word, score);
    }
    const ranked = [...scored].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    // Anything far behind the best match is noise.
    return ranked.filter(([, score]) => score <= ranked[0][1] + 1.2).map(([word, score]) => ({ word, score }));
  }

  // Wiktionary has pages for common mistakes too ("accomodate"); offering one
  // of those as the correction would be wrong.
  function isMisspelling(word) {
    return /\bmisspelling of\b/i.test(gloss(word) || "");
  }

  // Near matches for a word that was not found: similar spellings first. Only
  // when there is no convincing one do words with the same beginning fill the
  // list (the longest prefix, up to 6 letters, that has entries).
  function suggest(word) {
    const q = open();
    if (!q) return [];
    const lower = word.trim().toLowerCase();
    const out = [];
    const seen = new Set([lower]);
    const add = (item) => {
      const key = item.word.toLowerCase();
      if (seen.has(key) || out.length >= MAX_SUGGESTIONS) return;
      seen.add(key);
      out.push(item);
    };
    const matches = similar(lower);
    for (const { word: match } of matches) {
      if (out.length >= MAX_SUGGESTIONS) break;
      if (isMisspelling(match)) continue;
      const row = q.display.get(match);
      add(row ? { word: row.word, pos: row.pos } : { word: match });
    }
    if (out.length > 0 && matches[0].score < CONVINCING) return out;
    for (let len = Math.min(lower.length - 1, 6); len >= 2; len--) {
      const found = complete(lower.slice(0, len));
      if (found.length > 0) {
        found.forEach(add);
        break;
      }
    }
    return out;
  }

  return { isAvailable, info, lookup, gloss, suggest, complete, close };
}

module.exports = { createPack, SOURCE_LABEL };
