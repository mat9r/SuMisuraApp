// Canale sicuro tra la pagina e l'app: la pagina non vede mai la chiave API né il file system.
const { contextBridge, ipcRenderer } = require("electron");

const textListeners = new Set();
ipcRenderer.on("sm:text", (_e, id, text) => { for (const f of textListeners) f(id, text); });
const settingsListeners = new Set();
ipcRenderer.on("sm:open-settings", () => { for (const f of settingsListeners) f(); });

contextBridge.exposeInMainWorld("smDesktop", {
  sample: req => ipcRenderer.invoke("sm:sample", req),
  onText: f => { textListeners.add(f); },
  listStudents: () => ipcRenderer.invoke("sm:students:list"),
  saveStudent: (id, data) => ipcRenderer.invoke("sm:students:save", id, data),
  deleteStudent: id => ipcRenderer.invoke("sm:students:delete", id),
  download: req => ipcRenderer.invoke("sm:download", req),
  web: (tool, args) => ipcRenderer.invoke("sm:web", tool, args),
  getSettings: () => ipcRenderer.invoke("sm:settings:get"),
  saveSettings: s => ipcRenderer.invoke("sm:settings:save", s),
  clearKey: () => ipcRenderer.invoke("sm:settings:clear-key"),
  exportArchive: () => ipcRenderer.invoke("sm:archive:export"),
  importArchive: () => ipcRenderer.invoke("sm:archive:import"),
  openDataDir: () => ipcRenderer.invoke("sm:archive:open"),
  openExternal: url => ipcRenderer.invoke("sm:open-external", url),
  onOpenSettings: f => { settingsListeners.add(f); },
});
