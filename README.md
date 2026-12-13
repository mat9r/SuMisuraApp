# SuMisura Meteo

Un'app di previsioni meteo su misura con due livelli di dettaglio:

- **Per tutti**: il tempo spiegato in una frase ("Asciutto fino alle 14, poi arriva la pioggia"), temperatura attuale, prossime 24 ore, 10 giorni, consigli pratici (ombrello, giacca, crema solare, gelo, vento), pioggia nelle prossime 2 ore a intervalli di 15 minuti, qualità dell'aria, pollini, alba e tramonto.
- **Per esperti**: stato dell'atmosfera (pressione con tendenza a 3 ore, punto di rugiada, visibilità, vento a 10/80/120/180 m, nubi basse/medie/alte, radiazione, ET₀, zero termico, T850, geopotenziale a 500 hPa, CAPE, Lifted Index, CIN, strato limite), meteogramma interattivo a 48 h, 72 h o 7 giorni, grafici di convezione, confronto tra modelli (ECMWF IFS, DWD ICON, NOAA GFS, Météo-France, ICON-2I di ItaliaMeteo) e tabella oraria completa. Mostra anche gli inquinanti (PM2.5, PM10, O₃, NO₂, SO₂).

Altre funzioni: ricerca dei luoghi in italiano, geolocalizzazione, luoghi salvati, unità di misura configurabili (°C/°F, km/h, m/s, nodi, mph, mm/pollici, hPa/inHg), tema chiaro o scuro, link condivisibili (`?lat=…&lon=…&nome=…`), installabile come app sul telefono (PWA) con funzionamento offline dell'interfaccia.

Le segnalazioni (vento forte, piogge abbondanti, caldo, gelo, neve, instabilità) sono calcolate automaticamente dall'app e **non sostituiscono le allerte ufficiali della Protezione Civile**.

## Dati

- Previsioni, modelli e geocodifica: [Open-Meteo](https://open-meteo.com/) (gratuito e senza chiave per uso non commerciale; per un uso commerciale serve un piano a pagamento).
- Qualità dell'aria e pollini: Open-Meteo Air Quality (Copernicus CAMS).
- Nome del luogo dalla posizione GPS: BigDataCloud (reverse geocoding lato client, gratuito).

## Avvio

È un'app statica senza dipendenze né build: basta un server web qualsiasi.

```bash
npm start            # equivale a: python3 -m http.server 8080
# poi apri http://localhost:8080
```

La geolocalizzazione e l'installazione come app richiedono HTTPS (o `localhost`). Per pubblicarla va bene qualsiasi hosting statico (GitHub Pages, Netlify, Vercel…).

## Test

```bash
npm test             # test della logica con il test runner di Node (>= 20)
```

`tests/fixtures.js` genera dati **sintetici** con la stessa forma delle risposte Open-Meteo, utili per test e anteprime senza rete.

## Struttura

| File | Ruolo |
|---|---|
| `index.html` | Struttura della pagina |
| `css/styles.css` | Stili, temi chiaro/scuro, layout responsive |
| `js/app.js` | Caricamento dati, rendering e interazioni |
| `js/api.js` | Chiamate a Open-Meteo e geocodifica |
| `js/insights.js` | Frasi in linguaggio naturale, consigli, indici e segnalazioni |
| `js/charts.js` | Grafici SVG sincronizzati (meteogramma) |
| `js/format.js` | Unità di misura, direzioni del vento, Beaufort, date in italiano |
| `js/weather-codes.js` | Codici WMO → descrizione e icona |
| `js/icons.js` | Icone SVG |
| `js/store.js` | Preferenze salvate nel browser |
| `sw.js`, `manifest.webmanifest` | App installabile e offline |
