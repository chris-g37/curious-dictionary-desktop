// Preload runs in the renderer's process but with Node access, before the
// page's own scripts. It's the only bridge between the sandboxed renderer
// (bar.js, no Node/OS access) and the main process. We hand-pick exactly the
// functions the renderer needs — nothing else crosses the wall.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  lookupWord: (word, options) => ipcRenderer.invoke("lookup-word", word, options),
  hideBar: () => ipcRenderer.send("hide-bar"),
  resizeBar: (contentHeight) => ipcRenderer.send("resize-bar", contentHeight),
  onBarShown: (callback) =>
    ipcRenderer.on("bar-shown", (event, payload) => callback(payload)),

  completeWord: (prefix) => ipcRenderer.invoke("complete-word", prefix),
  getPackStatus: () => ipcRenderer.invoke("get-pack-status"),
  getHistory: () => ipcRenderer.invoke("get-history"),
  copyText: (text) => ipcRenderer.invoke("copy-text", text),
  onHistoryChanged: (callback) => ipcRenderer.on("history-changed", () => callback()),

  getSaved: () => ipcRenderer.invoke("get-saved"),
  isSaved: (word) => ipcRenderer.invoke("is-saved", word),
  toggleSaved: (word) => ipcRenderer.invoke("toggle-saved", word),
  removeSaved: (word) => ipcRenderer.invoke("remove-saved", word),
  openInMainWindow: (word) => ipcRenderer.send("open-in-main-window", word),
  onSavedChanged: (callback) => ipcRenderer.on("saved-changed", () => callback()),
  onShowWord: (callback) => ipcRenderer.on("show-word", (event, word) => callback(word)),

  getAppInfo: () => ipcRenderer.invoke("get-app-info"),
  onShowPane: (callback) => ipcRenderer.on("show-pane", (event, pane) => callback(pane)),

  getPackState: () => ipcRenderer.invoke("pack-state"),
  getPackManifest: () => ipcRenderer.invoke("pack-manifest"),
  downloadPack: (profile) => ipcRenderer.invoke("pack-download", profile),
  cancelPackDownload: () => ipcRenderer.send("pack-cancel"),
  onPackProgress: (callback) => ipcRenderer.on("pack-progress", (event, state) => callback(state)),
  onPackChanged: (callback) => ipcRenderer.on("pack-changed", () => callback()),

  getRecentHistory: () => ipcRenderer.invoke("get-recent-history"),
  requestClearHistory: () => ipcRenderer.invoke("request-clear-history"),

  getShortcuts: () => ipcRenderer.invoke("get-shortcuts"),
  captureShortcut: (on) => ipcRenderer.send("capture-shortcut", on),
  saveShortcut: (name, accelerator) => ipcRenderer.invoke("save-shortcut", name, accelerator),
  resetShortcut: (name) => ipcRenderer.invoke("reset-shortcut", name),
  onShortcutsChanged: (callback) =>
    ipcRenderer.on("shortcuts-changed", (event, state) => callback(state)),

  getSettings: () => ipcRenderer.invoke("get-settings"),
  saveApiKey: (key) => ipcRenderer.invoke("save-api-key", key),
  saveSourceMode: (mode) => ipcRenderer.invoke("save-source-mode", mode),
  openSettings: () => ipcRenderer.send("open-settings"),
  saveTheme: (theme) => ipcRenderer.invoke("save-theme", theme),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),

  getEffectiveTheme: () => ipcRenderer.invoke("get-effective-theme"),
  onThemeChanged: (callback) =>
    ipcRenderer.on("theme-changed", (event, theme) => callback(theme)),

  moveFloatingIcon: (x, y) => ipcRenderer.send("move-floating-icon", x, y),
  endFloatingIconDrag: () => ipcRenderer.send("end-floating-icon-drag"),
  clickFloatingIcon: () => ipcRenderer.send("click-floating-icon"),
  showFloatingIconMenu: () => ipcRenderer.send("show-floating-icon-menu"),
  getFloatingIconSettings: () => ipcRenderer.invoke("get-floating-icon-settings"),
  setFloatingIconEnabled: (enabled) =>
    ipcRenderer.invoke("set-floating-icon-enabled", enabled),
  onFloatingIconEnabledChanged: (callback) =>
    ipcRenderer.on("floating-icon-enabled-changed", (event, enabled) => callback(enabled)),
  onFloatingIconPinnedChanged: (callback) =>
    ipcRenderer.on("floating-icon-pinned-changed", (event, pinned) => callback(pinned)),
});
