// Prova completa dell'app desktop con il finto server dell'API.
// Uso: xvfb-run -a node test/e2e.js [cartella-screenshot]
const path = require("path");
const fs = require("fs");
const os = require("os");
const assert = require("assert");
const { _electron: electron } = require("playwright");
const mock = require("./mock-api");

const ROOT = path.join(__dirname, "..");
const SHOTS = process.argv[2] || path.join(os.tmpdir(), "sumisura-shots");
fs.mkdirSync(SHOTS, { recursive: true });

async function launch(userData, port) {
  const app = await electron.launch({
    executablePath: require("electron"), args: [ROOT],
    env: { ...process.env, SUMISURA_USER_DATA: userData, SUMISURA_API_BASE_URL: `http://127.0.0.1:${port}`, ELECTRON_DISABLE_SECURITY_WARNINGS: "1" },
  });
  const page = await app.firstWindow();
  page.on("pageerror", e => console.error("PAGE ERROR:", e.message));
  page.on("console", m => { if (m.type() === "error") console.error("CONSOLE:", m.text()); });
  await page.waitForSelector("#studs");
  return { app, page };
}

(async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "sumisura-data-"));
  const m2 = await mock.start(0), port = m2.port; // serve anche l'articolo finto
  let { app, page } = await launch(userData, port);

  // 1. Primo avvio: si apre la finestra delle impostazioni con l'invito a inserire la chiave.
  await page.waitForSelector("dialog.smd-dlg[open]");
  assert(await page.isVisible(".smd-intro"), "intro del primo avvio visibile");
  await page.screenshot({ path: path.join(SHOTS, "1-primo-avvio.png") });

  // chiave rifiutata
  await page.fill("#smdKey", "sk-ant-bad");
  await page.click("[data-save]");
  await page.waitForFunction(() => /non è valida/.test(document.querySelector(".smd-status").textContent));
  // chiave buona
  await page.fill("#smdKey", "sk-ant-test-1234");
  await page.click("[data-save]");
  await page.waitForFunction(() => /Tutto pronto/.test(document.querySelector(".smd-status").textContent));
  assert.match(await page.textContent(".smd-keystate"), /…1234/);
  await page.click("[data-x]");
  assert.match(await page.textContent(".smd-gear"), /Opus 5\.5 · chiave ✓/);

  // 2. Lo studente di esempio funziona come nell'artefatto.
  assert.match(await page.textContent("#main"), /ON SITE/);
  await page.screenshot({ path: path.join(SHOTS, "2-esempio.png") });

  // 3. Nuovo studente.
  await page.click("#newBtn");
  await page.fill("#name", "Marta");
  await page.fill("#bio", "Marta è una guida alpina. Insegna corsi di sicurezza in montagna a gruppi internazionali e vuole spiegare le procedure in inglese senza bloccarsi.");
  await page.click("#go");
  await page.waitForSelector("#scriptForm");

  // 4. Script della lezione, con avanzamento in streaming.
  await page.fill("#sFocus", "il suo lavoro: briefing di sicurezza prima di un'uscita");
  await page.click("#scriptForm button[type=submit]");
  await page.waitForSelector(".thinking");
  await page.waitForSelector(".md h3", { timeout: 30000 });
  assert.match(await page.textContent(".md"), /TEACHING ON THE MOUNTAIN/);
  await page.screenshot({ path: path.join(SHOTS, "3-script.png"), fullPage: false });

  // 5. Esercizi della settimana: ricerca web, scelta dell'articolo (letto dalla pagina), generazione.
  await page.click('[data-tab="week"]');
  await page.click('[data-act="find"]');
  await page.waitForSelector("[data-pick]", { timeout: 30000 });
  const picks = await page.$$eval("[data-pick]", b => b.map(x => x.dataset.pick));
  assert(picks.includes("video:0") && picks.includes("article:0"), "risultati video e articolo: " + picks);
  const links = await page.$$eval(".sharerow a", a => a.map(x => x.href));
  assert(!links.some(h => h.includes("invented.example")), "nessun link inventato");
  await page.screenshot({ path: path.join(SHOTS, "4-ricerca.png") });
  await page.click('[data-pick="article:0"]');
  await page.waitForFunction(() => /Mountain guides check the snowpack/.test(document.querySelector("#wAText")?.value || ""), null, { timeout: 30000 });
  await page.click('[data-pick="video:0"]');
  assert.match(await page.inputValue("#wVLink"), /youtube\.com\/watch/);
  await page.click("#weekForm button[type=submit]");
  await page.waitForFunction(() => /SAFETY FIRST/.test(document.querySelector(".md")?.textContent || ""), null, { timeout: 30000 });

  // 5b. Varietà: la ricetta della settimana è visibile; «Rigenera da capo» passa a Claude la versione scartata.
  assert.match(await page.textContent("#main"), /Varietà della settimana: angolazione/);
  await page.click('[data-act="week-redo"]');
  await page.waitForSelector("#weekForm");
  await page.click("#weekForm button[type=submit]");
  await page.waitForFunction(() => /SAFETY FIRST/.test(document.querySelector(".md")?.textContent || ""), null, { timeout: 30000 });
  await page.click('[data-tab="script"]');
  assert.match(await page.textContent("#main"), /Ricetta estratta: .* · lessico: .* · chiusura: /);
  const recipeBefore = await page.textContent("#main .hint");
  await page.click('[data-act="script-redo"]');
  await page.waitForSelector(".md h3", { timeout: 30000 });
  const recipeAfter = await page.textContent("#main .hint");
  console.log("ricetta prima:", recipeBefore.trim()); console.log("ricetta dopo: ", recipeAfter.trim());

  // 6. Copia per Notion: negli appunti finiscono sia l'HTML sia il Markdown.
  await page.click('[data-tab="share"]');
  await page.click('[data-act="copy-all"]');
  await page.waitForFunction(() => /Copiato/.test(document.querySelector("#main .status")?.textContent || ""));
  const clip = await app.evaluate(async ({ clipboard }) => {
    const out = { text: "", html: "", types: [] };
    for (const it of await clipboard.read()) {
      out.types.push(...it.types);
      if (it.types.includes("text/plain")) out.text += await (await it.getType("text/plain")).text();
      if (it.types.includes("text/html")) out.html += await (await it.getType("text/html")).text();
    }
    return out;
  });
  console.log("appunti:", clip.types.join(", "));
  assert.match(clip.text, /# TEACHING ON THE MOUNTAIN/);
  assert.match(clip.html, /<table/);
  await page.screenshot({ path: path.join(SHOTS, "5-copia.png") });

  // 7. Link esterni: non aprono finestre nell'app.
  const before = app.windows().length;
  await page.evaluate(() => { const a = document.createElement("a"); a.href = "https://example.com/"; a.target = "_blank"; document.body.appendChild(a); a.click(); });
  await page.waitForTimeout(500);
  assert.equal(app.windows().length, before);

  // 8. I dati restano dopo il riavvio.
  await page.waitForTimeout(1800); // salvataggio differito della pagina
  await app.close();
  ({ app, page } = await launch(userData, port));
  await page.waitForFunction(() => /Marta/.test(document.querySelector("#studs").textContent));
  assert(!(await page.$("dialog.smd-dlg[open]")), "nessuna finestra impostazioni al secondo avvio");
  assert.match(await page.textContent("#main"), /TEACHING ON THE MOUNTAIN/);
  const files = fs.readdirSync(path.join(userData, "students"));
  assert.equal(files.length, 1);

  // 9. Tema scuro.
  assert.equal((await page.textContent("#storeNote")).trim(), "", "nessun avviso di archivio non disponibile");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(300);
  await page.click("[data-tab=\"script\"]").catch(() => {});
  await page.screenshot({ path: path.join(SHOTS, "6-scuro.png") });
  await page.click(".smd-gear");
  await page.waitForSelector("dialog.smd-dlg[open]");
  await page.screenshot({ path: path.join(SHOTS, "7-impostazioni-scuro.png") });

  await app.close();
  m2.server.close();

  // Controlli sulle richieste inviate all'API.
  const gen = m2.log.filter(r => !r.tools.length);
  assert(gen.every(r => r.model === "claude-opus-5-5"), "modello predefinito");
  assert(gen.every(r => r.fallbacks === "default" && /server-side-fallback-2026-07-01/.test(r.beta || "")), "fallback attivo");
  assert(gen.some(r => r.effort === "high") && gen.some(r => r.effort === "medium"), "effort");
  assert(m2.log.some(r => r.tools.includes("web_search_20260209")), "ricerca web");
  const weeks = m2.log.filter(r => r.weekRecipe);
  assert.equal(weeks.length, 2, "due piani settimanali con ricetta");
  assert(!weeks[0].earlierWeeks && weeks[1].earlierWeeks, "la versione rigenerata conosce quella scartata");
  assert(m2.log.filter(r => /ready-to-use scripts/.test(r.head) || r.variety && !r.weekRecipe).length >= 2, "script con ricetta");
  console.log("Richieste all'API:", m2.log.length);
  console.log("OK — screenshot in", SHOTS);
})().catch(e => { console.error("FALLITO:", e); process.exit(1); });
