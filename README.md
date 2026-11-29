# Su Misura English · app per Windows

L'artefatto **Su Misura English** (script delle lezioni di speaking ed esercizi della settimana, pronti da copiare in Notion) trasformato in un programma per Windows.

L'interfaccia è la stessa dell'artefatto: la pagina `app/su-misura-english.html` viene dalla versione pubblicata su claude.ai e l'app la carica così com'è. Rispetto all'artefatto ha un motore di varietà più ricco (vedi sotto). Cambia poi ciò che su claude.ai fornisce Claude stesso:

| Su claude.ai | Nell'app desktop |
|---|---|
| Claude dell'account claude.ai | Claude tramite **la tua chiave API di Anthropic** (Opus 5.5 di serie; Sonnet 5.5 o Haiku 5.5 a scelta) |
| Archivio degli studenti sul cloud dell'artefatto | File JSON su questo PC, con copia di sicurezza giornaliera |
| Ricerca web con il connettore Parallel Search | Ricerca web di Claude (stessa chiave API); i link scelti si leggono direttamente dal PC |
| Download dal browser | Finestra «Salva con nome» di Windows |

## Varietà di lezioni ed esercizi

Ogni volta che si crea uno script o il piano della settimana, l'app estrae a caso una «ricetta» ed evita ciò che lo stesso studente ha fatto di recente:

- **Script della lezione**: 25 formati di attività (role play, information gap, «due verità e una bugia», sportello consigli, «in onda», lezione al contrario, storia a catena, «trova i punti deboli»…), senza più role play e problem solving fissi in ogni lezione; idea del warm-up, due esercizi sul lessico su 12, una sfida diversa per ogni parte, chiusura su 9, canale, personaggio, colpo di scena e angolazione. A Claude arrivano anche le domande già fatte nelle ultime 4 lezioni, per non ripeterle.
- **Esercizi della settimana**: lo schema dell'insegnante resta identico; cambiano angolazione, stile delle domande di ogni giorno, tipi di categorie per il vocabolario, sfida di ogni giorno e forma dell'autovalutazione. A Claude arrivano categorie, domande, confronti e sfide delle settimane precedenti.
- **Rigenera da capo** tratta la versione scartata come lezione precedente, quindi la nuova cambia attività.

La ricetta estratta è scritta sotto il titolo della lezione.

## Installazione

1. Scarica l'ultima versione dalla pagina **Releases** del repository (oppure da **Actions → Build Windows**, sezione *Artifacts*, file `SuMisuraEnglish-windows.zip`, che resta disponibile 90 giorni).
2. Dentro ci sono due file:
   - `SuMisuraEnglish-1.0.0-x64-setup.exe` — **installer**: crea l'icona sul desktop e nel menu Start (consigliato).
   - `SuMisuraEnglish-1.0.0-portable.exe` — **portable**: si avvia con un doppio clic, senza installare nulla (si apre un po' più lentamente).
3. Il programma non è firmato digitalmente, quindi al primo avvio Windows può mostrare «Windows ha protetto il PC»: clicca **Ulteriori informazioni → Esegui comunque**.

## Primo avvio: la chiave API

Al primo avvio si apre la finestra **Impostazioni**.

1. Vai su [console.anthropic.com](https://console.anthropic.com/settings/keys), accedi e crea una chiave in **API Keys**. Nella sezione **Billing** aggiungi un po' di credito (il conto API è separato dall'abbonamento a claude.ai).
2. Incolla la chiave (inizia con `sk-ant-`) e premi **Verifica e salva**.

La chiave resta cifrata su questo PC (protezione dati di Windows) e la pagina non la vede mai: la usa solo il processo dell'app per parlare con Claude.

**Costi indicativi** con Opus 5.5: 10–30 centesimi di dollaro per uno script o un piano settimanale; qualche decina di centesimi per «Trova video e articolo sul web». I consumi esatti sono nella Console, alla voce *Usage*. Con Sonnet 5.5 si spende circa la metà.

Se Claude declina una richiesta per le sue regole di sicurezza, l'API la riprova da sola su un modello di riserva (opzione *fallback* attiva per Opus e Sonnet).

## I dati

- Gli studenti sono in `%APPDATA%\Su Misura English\students` (un file per studente). Menu **File → Apri la cartella dei dati**.
- Ogni giorno l'app salva una copia di tutto in `backups` (tiene le ultime 14).
- **File → Esporta / Importa archivio studenti** per spostare i dati su un altro PC. L'importazione accetta anche la mappa `{id: studente}` che la versione web salva nel browser.
- Gli studenti creati nella versione su claude.ai non passano da soli nell'app: serve prima un file di esportazione, perché la versione web non ha ancora un pulsante per crearlo.

## Aggiornare l'app quando cambia l'artefatto

Sostituisci `app/su-misura-english.html` con il nuovo HTML dell'artefatto, alza `version` in `package.json`, aggiorna `.github/release-notes.md` e fai push: GitHub costruisce i nuovi `.exe`. Per pubblicarli come Release: **Actions → Build Windows → Run workflow**, scrivendo la versione (es. `v1.2.0`) nel campo *release*. Il ponte (`src/bridge.js`) fornisce alla pagina le stesse funzioni di claude.ai (`sample`, `db`, `downloads`, `user`, `mcp`), quindi di norma non serve toccare altro. Attenzione: se il nuovo HTML non contiene il motore di varietà di questa versione (le funzioni `pickRecipe`, `pickWeekRecipe`, `weekDigest` e le istruzioni che le usano), va riportato.

## Per sviluppare

```bash
npm install
npm start            # apre l'app
npm run dist:win     # installer + portable in dist/ (su Linux serve Wine)
npm test             # prova completa con un finto server API (serve playwright; su Linux: xvfb-run)
```

Struttura:

- `src/main.js` — finestra, menu, servizio della pagina (`app://sumisura/`), canali con la pagina
- `src/bridge.js` + `src/preload.js` — `window.claude.use(...)` come su claude.ai, e la finestra Impostazioni
- `src/claude.js` — chiamate all'API con l'SDK ufficiale `@anthropic-ai/sdk` (streaming, JSON, ricerca web)
- `src/store.js` — chiave API cifrata, modello, studenti, esportazione e backup
- `src/webfetch.js` — lettura di articoli e pagine YouTube dal PC
- `test/` — finto server API e prova end-to-end
