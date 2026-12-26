// Turns "the lookup failed" into something the user can act on: what happened,
// and what to do next. Every problem has a reason, a title, a message and the
// buttons to show with it ("retry", "settings").
const OFFLINE_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
  "ENETDOWN",
  "EHOSTUNREACH",
  "ERR_INTERNET_DISCONNECTED",
]);

// Why a request to Merriam-Webster got no answer at all.
//   offline: no working internet connection
//   slow:    connected, but nothing came back in time
//   blocked: connected, but this one service can't be reached
function networkReason(err, isOnline = () => true) {
  if (!isOnline()) return "offline";
  if (err && (err.name === "TimeoutError" || err.name === "AbortError")) return "slow";
  const code = (err && ((err.cause && err.cause.code) || err.code)) || "";
  if (OFFLINE_CODES.has(code)) return "offline";
  if (/TIMEOUT/.test(code)) return "slow";
  return "blocked";
}

// The pack had no entry (or there is no pack), and Merriam-Webster could not
// be asked. Full card, used when there is nothing else to show.
function problem(reason, { hasPack = false } = {}) {
  const packTip = hasPack
    ? ""
    : " Tip: once you're connected, download the offline pack in Settings. After that, Curious works with no internet at all.";
  switch (reason) {
    case "offline":
      return {
        reason,
        title: "You're offline",
        message: `This word has to come from Merriam-Webster, which needs the internet. Check your Wi-Fi or data, then try again.${packTip}`,
        actions: ["retry", "settings"],
      };
    case "slow":
      return {
        reason,
        title: "Your connection is very slow",
        message: `Merriam-Webster didn't answer within 10 seconds. Try again in a moment.${packTip}`,
        actions: ["retry", "settings"],
      };
    case "blocked":
      return {
        reason,
        title: "Can't reach Merriam-Webster",
        message: `You seem to be connected, but dictionaryapi.com isn't answering. It may be down for a moment, or a firewall or VPN may be blocking it.${packTip}`,
        actions: ["retry", "settings"],
      };
    case "service":
      return {
        reason,
        title: "Merriam-Webster has a problem",
        message: `Your connection is fine. Their service returned an error, so it's worth trying again in a few minutes.${packTip}`,
        actions: ["retry", "settings"],
      };
    case "bad-key":
      return {
        reason,
        title: "Merriam-Webster didn't accept your API key",
        message:
          "Open Settings and check that the whole key was pasted, with no spaces. It must be a key for the Collegiate Dictionary.",
        actions: ["settings"],
      };
    case "no-source":
      return {
        reason,
        title: "Set up a dictionary first",
        message:
          "Download the offline pack in Settings (one download, then no internet needed), or add a free Merriam-Webster key.",
        actions: ["settings"],
      };
    default:
      return {
        reason: "unknown",
        title: "Something went wrong",
        message: "The lookup didn't finish. Please try again.",
        actions: ["retry"],
      };
  }
}

const WHY = {
  offline: "You're offline",
  slow: "Your connection is very slow",
  blocked: "Merriam-Webster can't be reached right now",
  service: "Merriam-Webster is having a problem",
  "bad-key": "Merriam-Webster didn't accept your API key",
};

// One-line versions for the banner above a card that still has something useful.
const fallbackNotice = (reason) => ({
  kind: "offline",
  text: `${WHY[reason]}, so this is the offline entry.`,
  actions: reason === "bad-key" ? ["settings"] : [],
});

const missNotice = (reason) => ({
  kind: "offline",
  text:
    reason === "bad-key"
      ? `This word isn't in your offline pack. ${WHY[reason]}, so it couldn't be checked there. Check the key in Settings.`
      : reason === "offline"
        ? "This word isn't in your offline pack, and you're offline, so Merriam-Webster couldn't be checked. Connect to the internet and try again, or pick a close match below."
        : `This word isn't in your offline pack. ${WHY[reason]}, so it couldn't be checked there. Try again in a moment, or pick a close match below.`,
  actions: [reason === "bad-key" ? "settings" : "retry"],
});

module.exports = { networkReason, problem, fallbackNotice, missNotice };
