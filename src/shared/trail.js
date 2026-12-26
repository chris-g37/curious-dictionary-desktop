// Back and forward through the words looked up in one window, like a browser.
// Kept in memory only: it is gone when the window closes. `away` means the
// window is showing something else (recents, an empty box), so Back returns to
// the word that was open.
(function (root) {
  const MAX = 50;

  function createTrail() {
    let words = [];
    let index = -1;
    let away = false;
    let missed = false; // the current word had no entry
    const same = (a, b) => a.toLowerCase() === b.toLowerCase();

    return {
      visit(word) {
        if (index >= 0 && same(words[index], word)) {
          away = false;
          return;
        }
        // A word that was not found is replaced by the next one, so Back never
        // lands on a misspelling.
        words = words.slice(0, missed ? index : index + 1);
        missed = false;
        const last = words[words.length - 1];
        if (!last || !same(last, word)) words.push(word);
        if (words.length > MAX) words.shift();
        index = words.length - 1;
        away = false;
      },
      miss() {
        missed = true;
      },
      leave() {
        away = true;
      },
      canBack: () => (away ? index >= 0 : index > 0),
      canForward: () => !away && index < words.length - 1,
      // The word Back or Forward would open, for tooltips.
      peekBack: () => (away ? words[index] : words[index - 1]) || null,
      peekForward: () => (away ? null : words[index + 1] || null),
      // Both return the word to show, or null when there is nowhere to go.
      back() {
        if (!this.canBack()) return null;
        if (away) away = false;
        else index--;
        missed = false;
        return words[index];
      },
      forward() {
        if (!this.canForward()) return null;
        missed = false;
        return words[++index];
      },
    };
  }

  root.createTrail = createTrail;
  if (typeof module !== "undefined") module.exports = { createTrail };
})(typeof window !== "undefined" ? window : globalThis);
