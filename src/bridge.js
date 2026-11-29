// Ponte tra la pagina dell'artefatto e l'app desktop.
// Su claude.ai la pagina chiede le sue funzioni con `window.claude.use(nome)`;
// qui le stesse funzioni (sample, db, downloads, user, mcp) passano dall'app.
(() => {
  const D = window.smDesktop;
  if (!D) return;

  const fail = r => {
    if (r.code === "no_api_key" || r.code === "invalid_api_key") setTimeout(() => openSettings({ reason: r.code }), 0);
    throw { code: r.code || "internal", message: r.detail || "" };
  };
  const unwrap = async p => { const r = await p; if (!r || !r.ok) fail(r || {}); return r.value; };

  /* ---------- Claude ---------- */
  const listeners = new Map();
  D.onText((id, text) => { const f = listeners.get(id); if (f) try { f({ text }); } catch {} });
  const rid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  async function call(kind, input, opts) {
    const id = rid();
    if (opts && typeof opts.onText === "function") listeners.set(id, opts.onText);
    try { return await unwrap(D.sample({ id, kind, input })); }
    finally { listeners.delete(id); }
  }
  const sample = (input, opts) => call("text", input, opts);
  sample.json = (input, opts) => call("json", input, opts);

  /* ---------- archivio (stessa forma del database dell'artefatto) ---------- */
  const students = {
    get: async () => {
      const list = await unwrap(D.listStudents());
      // La pagina scrive «Archivio non disponibile» prima che l'archivio sia pronto e non lo toglie più.
      setTimeout(() => { const n = document.getElementById("storeNote"); if (n && /non disponibile/.test(n.textContent)) n.textContent = ""; }, 0);
      return { docs: list.map(s => ({ id: s.id, data: () => s.data })) };
    },
    doc: id => ({
      set: async data => { const r = await D.saveStudent(id, data); if (!r?.ok) throw { code: "io_error" }; },
      delete: async () => { await D.deleteStudent(id); },
    }),
  };
  const db = { doc: () => ({ collection: name => name === "students" ? students : { get: async () => ({ docs: [] }), doc: () => ({ set: async () => {}, delete: async () => {} }) } }) };

  const downloads = { save: ({ filename, data }) => unwrap(D.download({ filename, data })) };
  const user = { id: async () => "desktop" };

  /* ---------- ricerca web ---------- */
  const mcp = {
    callTool: async (_server, tool, args) => {
      const r = await D.web(tool, args);
      if (!r?.ok) fail({ ...r, code: r?.code === "bad_request" ? "web_disabled" : r?.code });
      return r.value;
    },
  };

  const caps = { sample, db, downloads, user, mcp };
  window.claude = { use: async name => caps[name] || null };

  /* ---------- messaggi d'errore in più per la versione desktop ---------- */
  const EXTRA = {
    no_api_key: "Per creare script ed esercizi serve la tua chiave API di Anthropic: inseriscila in Impostazioni (in alto a destra).",
    invalid_api_key: "La chiave API non è valida o è stata revocata: controllala in Impostazioni.",
    no_credit: "Il credito API è esaurito: ricaricalo nella Console Anthropic (Billing), poi riprova.",
    permission_denied: "La chiave API non ha il permesso di fare questa richiesta.",
    model_not_found: "Il modello scelto non è disponibile per il tuo account: cambialo in Impostazioni.",
    bad_request: "Richiesta non accettata dall'API. Riprova; se succede ancora, accorcia profilo e note.",
    web_disabled: "La ricerca web non è attiva per il tuo account API (si attiva nelle impostazioni della Console Anthropic). Intanto puoi incollare tu i link.",
    io_error: "Non riesco a salvare nella cartella dei dati dell'app.",
    internal: "Errore interno dell'app. Riprova.",
  };
  document.addEventListener("DOMContentLoaded", () => {
    // ERR è definito dallo script della pagina (dichiarazione globale): lo completiamo senza toccarlo.
    try { if (typeof ERR === "object" && ERR) for (const k in EXTRA) if (!(k in ERR)) ERR[k] = EXTRA[k]; } catch {}
    mountSettings();
  });

  /* ---------- impostazioni ---------- */
  const MODEL_LABEL = {
    "claude-opus-5-5": "Claude Opus 5.5 — qualità migliore (consigliato)",
    "claude-sonnet-5-5": "Claude Sonnet 5.5 — più rapido, costa circa la metà",
    "claude-haiku-5-5": "Claude Haiku 5.5 — molto economico, testi meno curati",
  };
  const SHORT = { "claude-opus-5-5": "Opus 5.5", "claude-sonnet-5-5": "Sonnet 5.5", "claude-haiku-5-5": "Haiku 5.5" };
  let dlg, gear;

  function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

  async function refreshGear() {
    const r = await D.getSettings(); if (!r?.ok || !gear) return r?.value;
    const s = r.value;
    gear.querySelector(".smd-sub").textContent = s.hasKey ? `${SHORT[s.model] || s.model} · chiave ✓` : "manca la chiave API";
    gear.classList.toggle("smd-warn", !s.hasKey);
    return s;
  }

  function mountSettings() {
    const header = document.querySelector(".wrap > header") || document.querySelector("header");
    gear = el(`<button type="button" class="btn smd-gear" title="Impostazioni (Ctrl+,)"><span>⚙ Impostazioni</span><span class="smd-sub"></span></button>`);
    if (header) { header.classList.add("smd-head"); header.appendChild(gear); } else document.body.appendChild(gear);
    gear.addEventListener("click", () => openSettings());

    dlg = el(`<dialog class="smd-dlg" aria-labelledby="smdTitle">
      <form method="dialog" class="smd-form" novalidate>
        <div class="smd-top"><h2 id="smdTitle">Impostazioni</h2><button type="button" class="btn small ghost" data-x aria-label="Chiudi">✕</button></div>
        <p class="smd-intro" hidden>Su Misura English usa Claude con la <b>tua chiave API di Anthropic</b>: paghi solo quello che generi, direttamente ad Anthropic. Creane una nella Console, incollala qui e puoi iniziare.</p>
        <div><label for="smdKey">Chiave API di Anthropic</label>
          <p class="smd-keystate"></p>
          <div class="chipadd" style="margin:0"><input id="smdKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"><button type="button" class="btn small" data-show>Mostra</button></div>
          <p class="hint smd-hint">La crei su <a href="https://console.anthropic.com/settings/keys" data-ext>console.anthropic.com → API Keys</a> (serve un po' di credito in Billing). Resta cifrata su questo PC e la usa solo l'app per parlare con Claude.</p></div>
        <div><label for="smdModel">Modello</label><select id="smdModel"></select>
          <p class="hint smd-hint">Con Opus 5.5 uno script o un piano settimanale costa indicativamente tra 10 e 30 centesimi di dollaro; la ricerca di video e articoli qualche decina di centesimi. I consumi esatti sono nella Console, alla voce Usage.</p></div>
        <div class="actions"><button type="submit" class="btn primary" data-save>Verifica e salva</button><button type="button" class="btn ghost" data-clear>Rimuovi chiave</button></div>
        <p class="status smd-status" role="status"></p>
        <hr>
        <div><span class="lbl">Archivio studenti</span>
          <p class="hint smd-hint smd-dir"></p>
          <div class="actions"><button type="button" class="btn small" data-exp>Esporta…</button><button type="button" class="btn small" data-imp>Importa…</button><button type="button" class="btn small ghost" data-dir>Apri la cartella</button></div>
          <p class="hint smd-hint">Ogni giorno l'app tiene anche una copia di sicurezza nella cartella <i>backups</i>. L'importazione accetta i file esportati da qui.</p></div>
      </form></dialog>`);
    document.body.appendChild(dlg);

    const $ = s => dlg.querySelector(s), status = (t, err) => { const p = $(".smd-status"); p.textContent = t; p.classList.toggle("err", !!err); };
    dlg.addEventListener("click", e => {
      const a = e.target.closest("a[data-ext]"); if (a) { e.preventDefault(); D.openExternal(a.href); return; }
      const b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-x")) dlg.close();
      if (b.hasAttribute("data-show")) { const i = $("#smdKey"); i.type = i.type === "password" ? "text" : "password"; b.textContent = i.type === "password" ? "Mostra" : "Nascondi"; }
      if (b.hasAttribute("data-clear")) D.clearKey().then(() => { status("Chiave rimossa da questo PC."); fill(); });
      if (b.hasAttribute("data-exp")) D.exportArchive();
      if (b.hasAttribute("data-imp")) D.importArchive();
      if (b.hasAttribute("data-dir")) D.openDataDir();
    });
    $(".smd-form").addEventListener("submit", async e => {
      e.preventDefault();
      const key = $("#smdKey").value.trim(), model = $("#smdModel").value;
      if (key && !/^sk-ant-/.test(key)) { status("Questa non sembra una chiave API di Anthropic: inizia con «sk-ant-».", true); return; }
      const btn = $("[data-save]"); btn.disabled = true; status("Verifico la chiave con Anthropic…");
      const r = await D.saveSettings({ apiKey: key, model });
      btn.disabled = false;
      if (!r?.ok) { status((EXTRA[r?.code] || (typeof ERR === "object" && ERR[r?.code]) || "Verifica non riuscita. Controlla la connessione e riprova.") + ` (codice: ${r?.code})`, true); return; }
      $("#smdKey").value = "";
      await fill();
      status(r.value.checked ? `Tutto pronto: la chiave funziona con ${r.value.name || SHORT[model] || model}.` : "Modello salvato. Manca ancora la chiave API.", !r.value.checked);
    });
    D.onOpenSettings(() => openSettings());
    refreshGear().then(s => { if (s && !s.hasKey) openSettings({ first: true }); });
  }

  async function fill() {
    const s = await refreshGear(); if (!s) return;
    const $ = q => dlg.querySelector(q);
    $(".smd-keystate").textContent = s.hasKey ? `✓ Chiave salvata (${s.keyHint}). Per cambiarla incollane una nuova.` : "Nessuna chiave salvata.";
    $(".smd-keystate").classList.toggle("smd-ok", s.hasKey);
    $("[data-clear]").hidden = !s.hasKey;
    $("#smdModel").innerHTML = s.models.map(m => `<option value="${m}" ${m === s.model ? "selected" : ""}>${MODEL_LABEL[m] || m}</option>`).join("");
    $(".smd-dir").textContent = `Gli studenti sono salvati su questo PC, in ${s.dataDir}.`;
  }

  async function openSettings({ first = false, reason = "" } = {}) {
    if (!dlg) return;
    await fill();
    dlg.querySelector(".smd-intro").hidden = !first;
    const st = dlg.querySelector(".smd-status");
    st.textContent = reason === "invalid_api_key" ? "La chiave salvata è stata rifiutata da Anthropic: incollane una valida." : reason === "no_api_key" ? "Inserisci la chiave API per poter generare." : "";
    st.classList.toggle("err", !!reason);
    if (!dlg.open) dlg.showModal();
    dlg.querySelector("#smdKey").focus();
  }
})();
