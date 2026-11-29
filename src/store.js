// Archivio locale: impostazioni e studenti, salvati come file JSON nella cartella dati dell'app
// (su Windows: %APPDATA%\Su Misura English).
const fs = require("fs");
const path = require("path");
const { app, safeStorage } = require("electron");

const dataDir = () => app.getPath("userData");
const studentsDir = () => path.join(dataDir(), "students");
const backupsDir = () => path.join(dataDir(), "backups");
const configFile = () => path.join(dataDir(), "config.json");

const MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
const DEFAULT_MODEL = "claude-opus-5-5";

function ensureDirs() {
  for (const d of [dataDir(), studentsDir(), backupsDir()]) fs.mkdirSync(d, { recursive: true });
}

// Scrittura atomica: un file a metà non sostituisce mai quello buono.
function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, file);
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

/* ---------- impostazioni ---------- */
function readConfig() {
  const c = readJson(configFile(), {});
  return { model: MODELS.includes(c.model) ? c.model : DEFAULT_MODEL, apiKeyEnc: c.apiKeyEnc || "", apiKeyPlain: c.apiKeyPlain || "" };
}
function writeConfig(c) { writeAtomic(configFile(), JSON.stringify(c, null, 2)); }

// La chiave è cifrata con la protezione dati di Windows (safeStorage) e tenuta in memoria dopo la prima lettura.
let keyCache = null;
async function canEncrypt() { try { return await safeStorage.isAsyncEncryptionAvailable(); } catch { return false; } }
async function getApiKey() {
  if (keyCache !== null) return keyCache;
  const c = readConfig();
  let key = c.apiKeyPlain || "";
  if (c.apiKeyEnc) {
    try {
      const r = await safeStorage.decryptStringAsync(Buffer.from(c.apiKeyEnc, "base64"));
      key = r.result || "";
      if (r.shouldReEncrypt && key) await setApiKey(key);
    } catch { key = ""; }
  }
  keyCache = key;
  return key;
}
async function setApiKey(key) {
  const c = readConfig();
  key = String(key || "").trim();
  c.apiKeyEnc = ""; c.apiKeyPlain = "";
  if (key && await canEncrypt()) c.apiKeyEnc = (await safeStorage.encryptStringAsync(key)).toString("base64");
  else if (key) c.apiKeyPlain = key; // senza cifratura di sistema (non succede su Windows)
  writeConfig(c);
  keyCache = key;
}
function getModel() { return readConfig().model; }
function setModel(m) { const c = readConfig(); if (MODELS.includes(m)) { c.model = m; writeConfig(c); } }

/* ---------- studenti ---------- */
const safeId = id => /^[A-Za-z0-9_-]{1,64}$/.test(String(id)) ? String(id) : null;
const studentFile = id => path.join(studentsDir(), `${id}.json`);

function listStudents() {
  ensureDirs();
  const out = [];
  for (const f of fs.readdirSync(studentsDir())) {
    if (!f.endsWith(".json")) continue;
    const data = readJson(path.join(studentsDir(), f), null);
    if (data && typeof data === "object") out.push({ id: f.slice(0, -5), data });
  }
  return out;
}
function saveStudent(id, data) {
  id = safeId(id); if (!id) throw new Error("id non valido");
  ensureDirs();
  writeAtomic(studentFile(id), JSON.stringify(data));
}
function deleteStudent(id) {
  id = safeId(id); if (!id) return;
  try { fs.unlinkSync(studentFile(id)); } catch {}
}

/* ---------- esporta / importa ---------- */
function exportAll() {
  const students = {};
  for (const s of listStudents()) students[s.id] = s.data;
  return { app: "su-misura-english", format: 1, exported_at: new Date().toISOString(), students };
}
// Accetta il formato di esportazione dell'app oppure una mappa {id: studente}
// (lo stesso formato che la versione web salva nel browser con la chiave "sm-students").
function importAll(obj) {
  const map = obj && typeof obj === "object" && obj.students && typeof obj.students === "object" ? obj.students : obj;
  if (!map || typeof map !== "object" || Array.isArray(map)) throw new Error("formato non riconosciuto");
  const existing = new Map(listStudents().map(s => [s.id, s.data]));
  let added = 0, updated = 0, skipped = 0;
  for (const [rawId, st] of Object.entries(map)) {
    const id = safeId(st?.id || rawId);
    if (!id || !st || typeof st !== "object" || !st.name || st.example) { skipped++; continue; }
    const cur = existing.get(id);
    if (cur && (cur.updatedAt || 0) > (st.updatedAt || 0)) { skipped++; continue; }
    saveStudent(id, { ...st, id });
    cur ? updated++ : added++;
  }
  return { added, updated, skipped };
}

// Una copia di sicurezza al giorno di tutti gli studenti; si tengono le ultime 14.
function dailyBackup() {
  try {
    ensureDirs();
    const all = exportAll();
    if (!Object.keys(all.students).length) return;
    const file = path.join(backupsDir(), `studenti-${new Date().toISOString().slice(0, 10)}.json`);
    writeAtomic(file, JSON.stringify(all));
    const old = fs.readdirSync(backupsDir()).filter(f => f.startsWith("studenti-")).sort().slice(0, -14);
    for (const f of old) fs.unlinkSync(path.join(backupsDir(), f));
  } catch (e) { console.error("backup", e); }
}

module.exports = { MODELS, DEFAULT_MODEL, dataDir, ensureDirs, getApiKey, setApiKey, getModel, setModel,
  listStudents, saveStudent, deleteStudent, exportAll, importAll, dailyBackup };
