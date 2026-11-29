// Su Misura English — app desktop.
// Carica la pagina dell'artefatto così com'è e le fornisce, al posto di claude.ai,
// le stesse funzioni (Claude, archivio, download, ricerca web) tramite src/bridge.js.
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, protocol, nativeTheme } = require("electron");
const fs = require("fs");
const path = require("path");
const store = require("./store");
const claude = require("./claude");
const { readUrl } = require("./webfetch");

const ROOT = path.join(__dirname, "..");
const PAGE = path.join(ROOT, "app", "su-misura-english.html");
const HOST = "sumisura";
const ORIGIN = `app://${HOST}`;

// Solo per i test automatici: cartella dati separata.
if (!app.isPackaged && process.env.SUMISURA_USER_DATA) app.setPath("userData", process.env.SUMISURA_USER_DATA);

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on("second-instance", () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });

/* ---------- file serviti alla pagina ---------- */
const FONT_PKGS = { "young-serif": "@fontsource/young-serif", figtree: "@fontsource/figtree", "ibm-plex-mono": "@fontsource/ibm-plex-mono" };
const FONTS_CSS = ["young-serif/400.css", "figtree/400.css", "figtree/500.css", "figtree/600.css", "figtree/700.css", "ibm-plex-mono/500.css"]
  .map(f => `@import url("/fonts/${f}");`).join("\n");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".svg": "image/svg+xml" };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

function pageHtml() {
  let html = fs.readFileSync(PAGE, "utf8");
  // I font arrivano dall'app invece che da Google Fonts: l'interfaccia resta uguale anche offline.
  html = html.replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>\s*/gi, "");
  const inject = `<link rel="stylesheet" href="/desktop/fonts.css"><link rel="stylesheet" href="/desktop/desktop.css"><script src="/desktop/bridge.js"></script>`;
  return /<meta charset[^>]*>/i.test(html) ? html.replace(/<meta charset[^>]*>/i, m => m + inject) : inject + html;
}

function inside(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base + path.sep) ? p : null;
}
function fileResponse(file) {
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response("Not found", { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "content-type": MIME[path.extname(file)] || "application/octet-stream" } });
}

function serve(request) {
  const u = new URL(request.url);
  if (u.host !== HOST) return new Response("Not found", { status: 404 });
  const p = decodeURIComponent(u.pathname);
  if (p === "/" || p === "/index.html") return new Response(pageHtml(), { headers: { "content-type": MIME[".html"], "content-security-policy": CSP } });
  if (p === "/desktop/fonts.css") return new Response(FONTS_CSS, { headers: { "content-type": MIME[".css"] } });
  if (p === "/desktop/bridge.js") return fileResponse(path.join(__dirname, "bridge.js"));
  if (p === "/desktop/desktop.css") return fileResponse(path.join(__dirname, "desktop.css"));
  const fm = p.match(/^\/fonts\/([a-z-]+)\/(.+)$/);
  if (fm && FONT_PKGS[fm[1]]) {
    const base = path.dirname(require.resolve(`${FONT_PKGS[fm[1]]}/package.json`));
    return fileResponse(inside(base, fm[2]));
  }
  return new Response("Not found", { status: 404 });
}

/* ---------- finestra ---------- */
let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 900, minWidth: 760, minHeight: 560,
    title: "Su Misura English",
    icon: path.join(ROOT, "build", "icon.png"),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#11152a" : "#f6f7fb",
    autoHideMenuBar: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  try { const ses = win.webContents.session; ses.setSpellCheckerLanguages(["it-IT", "en-GB"].filter(l => ses.availableSpellCheckerLanguages.includes(l))); } catch {}

  // I link si aprono nel browser; la finestra non lascia mai la pagina dell'app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); } });
  win.webContents.on("context-menu", (_e, p) => contextMenu(p));
  win.loadURL(`${ORIGIN}/`);
}

function contextMenu(p) {
  const items = [];
  if (p.misspelledWord) {
    for (const s of p.dictionarySuggestions.slice(0, 5)) items.push({ label: s, click: () => win.webContents.replaceMisspelling(s) });
    items.push({ label: "Aggiungi al dizionario", click: () => win.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: "separator" });
  }
  if (p.linkURL && /^https?:/i.test(p.linkURL)) items.push({ label: "Apri il link nel browser", click: () => shell.openExternal(p.linkURL) }, { type: "separator" });
  if (p.isEditable) items.push({ label: "Annulla", role: "undo" }, { label: "Ripeti", role: "redo" }, { type: "separator" }, { label: "Taglia", role: "cut" });
  items.push({ label: "Copia", role: "copy", enabled: p.isEditable || !!p.selectionText });
  if (p.isEditable) items.push({ label: "Incolla", role: "paste" });
  items.push({ type: "separator" }, { label: "Seleziona tutto", role: "selectAll" });
  Menu.buildFromTemplate(items).popup({ window: win });
}

/* ---------- menu ---------- */
function buildMenu() {
  const send = ch => () => win?.webContents.send(ch);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "File", submenu: [
      { label: "Impostazioni…", accelerator: "CmdOrCtrl+,", click: send("sm:open-settings") },
      { type: "separator" },
      { label: "Esporta archivio studenti…", click: () => exportArchive() },
      { label: "Importa archivio studenti…", click: () => importArchive() },
      { label: "Apri la cartella dei dati", click: () => shell.openPath(store.dataDir()) },
      { type: "separator" },
      { label: "Esci", role: "quit" },
    ] },
    { label: "Modifica", submenu: [
      { label: "Annulla", role: "undo" }, { label: "Ripeti", role: "redo" }, { type: "separator" },
      { label: "Taglia", role: "cut" }, { label: "Copia", role: "copy" }, { label: "Incolla", role: "paste" },
      { label: "Seleziona tutto", role: "selectAll" },
    ] },
    { label: "Visualizza", submenu: [
      { label: "Ricarica", role: "reload" },
      { label: "Ingrandisci", role: "zoomIn", accelerator: "CmdOrCtrl+=" }, { label: "Riduci", role: "zoomOut" }, { label: "Dimensione reale", role: "resetZoom" },
      { type: "separator" }, { label: "Schermo intero", role: "togglefullscreen" },
      { type: "separator" }, { label: "Strumenti per sviluppatori", role: "toggleDevTools" },
    ] },
    { label: "Aiuto", submenu: [
      { label: "Console Anthropic (chiavi API e credito)", click: () => shell.openExternal("https://console.anthropic.com/settings/keys") },
      { label: `Informazioni su Su Misura English ${app.getVersion()}`, click: () => dialog.showMessageBox(win, { type: "info", title: "Su Misura English", message: `Su Misura English ${app.getVersion()}`, detail: `Modello: ${store.getModel()}\nDati: ${store.dataDir()}` }) },
    ] },
  ]));
}

/* ---------- archivio ---------- */
async function exportArchive() {
  const r = await dialog.showSaveDialog(win, { title: "Esporta archivio studenti", defaultPath: `su-misura-studenti-${new Date().toISOString().slice(0, 10)}.json`, filters: [{ name: "Archivio JSON", extensions: ["json"] }] });
  if (r.canceled || !r.filePath) return;
  const all = store.exportAll();
  fs.writeFileSync(r.filePath, JSON.stringify(all, null, 2), "utf8");
  dialog.showMessageBox(win, { type: "info", message: `Esportati ${Object.keys(all.students).length} studenti.`, detail: r.filePath });
}
async function importArchive() {
  const r = await dialog.showOpenDialog(win, { title: "Importa archivio studenti", properties: ["openFile"], filters: [{ name: "Archivio JSON", extensions: ["json"] }] });
  if (r.canceled || !r.filePaths[0]) return;
  try {
    const res = store.importAll(JSON.parse(fs.readFileSync(r.filePaths[0], "utf8")));
    await dialog.showMessageBox(win, { type: "info", message: "Importazione completata", detail: `Nuovi: ${res.added} · Aggiornati: ${res.updated} · Saltati: ${res.skipped} (già più recenti o non validi)` });
    win.webContents.reload();
  } catch (e) {
    dialog.showMessageBox(win, { type: "error", message: "Importazione non riuscita", detail: `Il file non è un archivio di Su Misura English (${e.message}).` });
  }
}

/* ---------- canali con la pagina ---------- */
// Ogni risposta è {ok, value} oppure {ok:false, code}: i codici li traduce la pagina.
function handle(channel, fn) {
  ipcMain.handle(channel, async (e, ...args) => {
    if (!e.senderFrame?.url?.startsWith(ORIGIN)) return { ok: false, code: "not_granted" };
    try { return { ok: true, value: await fn(e, ...args) }; }
    catch (err) { const c = claude.toCode(err); if (c.code === "internal") console.error(channel, err); return { ok: false, ...c }; }
  });
}

function registerIpc() {
  handle("sm:sample", async (e, { id, kind, input }) => {
    if (kind === "json") return claude.sampleJson(input);
    let last = 0;
    return claude.sampleText(input, { effort: "high", onText: text => {
      const now = Date.now(); if (now - last < 200) return; last = now;
      if (!e.sender.isDestroyed()) e.sender.send("sm:text", id, text);
    } });
  });

  handle("sm:students:list", () => store.listStudents());
  handle("sm:students:save", (_e, id, data) => { store.saveStudent(id, data); return true; });
  handle("sm:students:delete", (_e, id) => { store.deleteStudent(id); return true; });

  handle("sm:download", async (_e, { filename, data }) => {
    const name = String(filename || "file.md").replace(/[\\/:*?"<>|]+/g, "-");
    const r = await dialog.showSaveDialog(win, { title: "Salva", defaultPath: path.join(app.getPath("documents"), name), filters: [{ name: "Markdown", extensions: ["md"] }, { name: "Tutti i file", extensions: ["*"] }] });
    if (r.canceled || !r.filePath) throw new claude.AppError("cancelled");
    fs.writeFileSync(r.filePath, String(data ?? ""), "utf8");
    return true;
  });

  handle("sm:web", async (_e, tool, args) => {
    if (tool === "web_search") return { payload: await claude.webSearch(args || {}) };
    if (tool === "web_fetch") {
      const url = String(args?.urls?.[0] || "");
      let r = null;
      try { r = await readUrl(url); } catch {}
      const len = r ? (r.excerpts?.[0] || "").length : 0;
      if (len < 300) { // pagina generata via JavaScript o protetta: la legge Claude
        try { const c = await claude.webFetchWithClaude(url, args?.objective); if (c && c.text.length > len) r = { url, title: c.title || r?.title || "", excerpts: [c.text], full_content: c.text }; }
        catch (err) { if (!r) throw err; }
      }
      return { payload: { results: r ? [r] : [] } };
    }
    throw new claude.AppError("tool_error", "strumento sconosciuto");
  });

  handle("sm:settings:get", async () => {
    const key = await store.getApiKey();
    return { hasKey: !!key, keyHint: key ? `…${key.slice(-4)}` : "", model: store.getModel(), models: store.MODELS, dataDir: store.dataDir(), version: app.getVersion() };
  });
  handle("sm:settings:save", async (_e, { apiKey, model }) => {
    const prevKey = await store.getApiKey(), prevModel = store.getModel();
    if (typeof model === "string") store.setModel(model);
    if (typeof apiKey === "string" && apiKey.trim()) await store.setApiKey(apiKey);
    if (!(await store.getApiKey())) return { checked: false };
    try { return { checked: true, ...(await claude.checkKey()) }; }
    catch (err) { // chiave o modello rifiutati: si torna a quelli di prima (non se manca solo la rete)
      const { code } = claude.toCode(err);
      if (["invalid_api_key", "permission_denied"].includes(code) && typeof apiKey === "string" && apiKey.trim()) await store.setApiKey(prevKey);
      if (code === "model_not_found") store.setModel(prevModel);
      throw err;
    }
  });
  handle("sm:settings:clear-key", async () => { await store.setApiKey(""); return true; });
  handle("sm:archive:export", () => exportArchive());
  handle("sm:archive:import", () => importArchive());
  handle("sm:archive:open", () => shell.openPath(store.dataDir()));
  handle("sm:open-external", (_e, url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return true; });
}

app.setAppUserModelId("app.sumisura.english");
app.whenReady().then(() => {
  store.ensureDirs();
  store.dailyBackup();
  protocol.handle("app", serve);
  registerIpc();
  buildMenu();
  createWindow();
});
app.on("window-all-closed", () => app.quit());
