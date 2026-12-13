// Interpretazione dei dati: frasi in linguaggio naturale per il pubblico
// generale e indici di lettura per gli esperti. Solo funzioni pure.

import { describe, isWet, isSnow, isStorm } from './weather-codes.js';
import { fmtTemp, fmtWind, fmtPrecip, parseLocal, windDirWords, DEFAULT_UNITS } from './format.js';

const RAIN_MM = 0.2; // soglia oltre la quale un'ora si considera "bagnata"

// Indice dell'ora corrente negli array orari (ora piena <= current.time).
export function currentHourIndex(times, currentIso) {
  const hourIso = currentIso.slice(0, 13) + ':00';
  const i = times.indexOf(hourIso);
  if (i >= 0) return i;
  // fallback: primo orario successivo
  const j = times.findIndex((t) => t > currentIso);
  return j > 0 ? j - 1 : 0;
}

function hourWord(iso) {
  const { hh } = parseLocal(iso);
  if (hh === 0) return 'mezzanotte';
  if (hh === 12) return 'mezzogiorno';
  return hh === 1 ? "l'una" : `le ${hh}`;
}

function wetAt(h, i) {
  const p = h.precipitation?.[i] ?? 0;
  const code = h.weather_code?.[i] ?? 0;
  return p >= RAIN_MM || (isWet(code) && (h.precipitation_probability?.[i] ?? 100) >= 50);
}

// Frase principale: cosa succede nelle prossime ore, come la direbbe una persona.
export function nowcastSentence(h, start, span = 12) {
  const end = Math.min(start + span, h.time.length);
  const wetNow = wetAt(h, start);
  let change = -1;
  for (let i = start + 1; i < end; i++) {
    if (wetAt(h, i) !== wetNow) { change = i; break; }
  }
  const kind = (i) => {
    const c = h.weather_code[i];
    if (isStorm(c)) return 'temporali';
    if (isSnow(c) || (h.snowfall?.[i] ?? 0) > 0.1) return 'neve';
    return 'pioggia';
  };

  if (wetNow) {
    const k = kind(start);
    if (change < 0) return `${cap(k)} per tutte le prossime ${span} ore.`;
    return `${cap(k)} fino alle ${parseLocal(h.time[change]).hh} circa, poi tempo asciutto.`;
  }
  if (change >= 0) {
    // cerchiamo l'ora più bagnata del primo episodio per la probabilità
    let peak = change;
    for (let i = change; i < end && wetAt(h, i); i++) {
      if ((h.precipitation_probability?.[i] ?? 0) > (h.precipitation_probability?.[peak] ?? 0)) peak = i;
    }
    const prob = h.precipitation_probability?.[peak];
    const probTxt = prob != null ? ` (probabilità ${prob}%)` : '';
    const k = kind(peak);
    const art = k === 'temporali' ? 'arrivano i temporali' : `arriva la ${k}`;
    return `Asciutto fino alle ${parseLocal(h.time[change]).hh}, poi ${art}${probTxt}.`;
  }
  // nessuna precipitazione: parliamo del cielo
  const clouds = h.cloud_cover.slice(start, end);
  const avg = clouds.reduce((a, b) => a + b, 0) / Math.max(1, clouds.length);
  const sky = avg < 25 ? 'cielo in prevalenza sereno' : avg < 60 ? 'nuvole e schiarite' : 'cielo in prevalenza coperto';
  const fog = h.weather_code.slice(start, end).some((c) => c === 45 || c === 48);
  return `Niente pioggia nelle prossime ${span} ore, ${sky}${fog ? ', possibili banchi di nebbia' : ''}.`;
}

export function daySentence(daily, i, units = DEFAULT_UNITS) {
  const d = describe(daily.weather_code[i]);
  const parts = [`${d.text}.`];
  parts.push(`Minima ${fmtTemp(daily.temperature_2m_min[i], units)}, massima ${fmtTemp(daily.temperature_2m_max[i], units)}.`);
  const p = daily.precipitation_sum?.[i] ?? 0;
  if (p >= 1) parts.push(`Accumulo previsto ${fmtPrecip(p, units)}.`);
  const g = daily.wind_gusts_10m_max?.[i];
  if (g >= 50) parts.push(`Raffiche fino a ${fmtWind(g, units)} ${windDirWords(daily.wind_direction_10m_dominant?.[i])}.`);
  return parts.join(' ');
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// "Cosa ti serve": consigli pratici sulle ore di giorno rimanenti (max 14 h).
export function advice(h, start, extra = {}) {
  const end = Math.min(start + 14, h.time.length);
  const slice = (k) => (h[k] || []).slice(start, end).filter((v) => v != null);
  const max = (a) => (a.length ? Math.max(...a) : null);
  const min = (a) => (a.length ? Math.min(...a) : null);

  const out = [];
  const probMax = max(slice('precipitation_probability')) ?? 0;
  const rainSum = slice('precipitation').reduce((a, b) => a + b, 0);
  const snowSum = slice('snowfall').reduce((a, b) => a + b, 0);
  const feelsMin = min(slice('apparent_temperature'));
  const feelsMax = max(slice('apparent_temperature'));
  const uvMax = max(slice('uv_index')) ?? 0;
  const gustMax = max(slice('wind_gusts_10m')) ?? 0;
  const tMin = min(slice('temperature_2m'));
  const dewMax = max(slice('dew_point_2m'));

  if (snowSum >= 0.5) out.push({ icon: 'snow', title: 'Scarpe adatte alla neve', text: `Attesi circa ${Math.round(snowSum)} cm di neve fresca.` });
  else if (probMax >= 60 || rainSum >= 1) out.push({ icon: 'umbrella', title: "Porta l'ombrello", text: `Probabilità di pioggia fino al ${probMax}%.` });
  else if (probMax >= 30) out.push({ icon: 'umbrella', title: 'Ombrello pieghevole, per sicurezza', text: `Qualche possibilità di pioggia (${probMax}%).` });

  if (feelsMin != null) {
    if (feelsMin < 0) out.push({ icon: 'coat', title: 'Cappotto, sciarpa e guanti', text: `Temperatura percepita fino a ${Math.round(feelsMin)}°.` });
    else if (feelsMin < 10) out.push({ icon: 'coat', title: 'Giacca pesante', text: `Si percepiscono ${Math.round(feelsMin)}° nelle ore più fresche.` });
    else if (feelsMin < 17) out.push({ icon: 'coat', title: 'Una felpa o giacca leggera', text: `Minima percepita di ${Math.round(feelsMin)}°.` });
  }
  if (feelsMax != null && feelsMax >= 32) out.push({ icon: 'heat', title: 'Bevi spesso, evita le ore centrali', text: `Percepiti fino a ${Math.round(feelsMax)}°.` });
  else if (dewMax != null && dewMax >= 20) out.push({ icon: 'heat', title: 'Aria afosa', text: 'Umidità alta: il caldo si sente di più.' });

  if (uvMax >= 6) out.push({ icon: 'sun', title: 'Crema solare alta protezione', text: `Indice UV fino a ${Math.round(uvMax)}.` });
  else if (uvMax >= 3) out.push({ icon: 'sun', title: 'Occhiali da sole e crema', text: `Indice UV moderato (${Math.round(uvMax)}).` });

  if (gustMax >= 50) out.push({ icon: 'wind', title: 'Attenzione al vento', text: `Raffiche fino a ${Math.round(gustMax)} km/h.` });
  if (tMin != null && tMin <= 1 && rainSum + snowSum > 0) out.push({ icon: 'ice', title: 'Strade scivolose', text: 'Possibile ghiaccio sulle strade.' });
  else if (tMin != null && tMin <= 0) out.push({ icon: 'ice', title: 'Gelo', text: `Minima di ${Math.round(tMin)}°: possibile brina sui vetri dell'auto.` });

  if (extra.pollen && extra.pollen.level >= 2) out.push({ icon: 'pollen', title: 'Pollini elevati', text: `${extra.pollen.name}: livello ${extra.pollen.label.toLowerCase()}.` });
  if (extra.aqi != null && extra.aqi > 60) out.push({ icon: 'mask', title: 'Aria di qualità scadente', text: 'Limita l\'attività fisica intensa all\'aperto.' });

  if (!out.length) out.push({ icon: 'ok', title: 'Niente di particolare', text: 'Giornata senza sorprese: vestiti come al solito.' });
  return out;
}

// --- Lettura per esperti ---------------------------------------------------

// Tendenza barometrica su 3 ore (classi semplificate WMO).
export function pressureTendency(p, i) {
  if (i < 3 || p[i] == null || p[i - 3] == null) return { delta: null, label: 'n.d.', arrow: '' };
  const delta = p[i] - p[i - 3];
  let label, arrow;
  if (delta >= 3.6) { label = 'in rapido aumento'; arrow = '⇈'; }
  else if (delta >= 1.6) { label = 'in aumento'; arrow = '↑'; }
  else if (delta > -1.6) { label = 'stazionaria'; arrow = '→'; }
  else if (delta > -3.6) { label = 'in diminuzione'; arrow = '↓'; }
  else { label = 'in rapida diminuzione'; arrow = '⇊'; }
  return { delta, label, arrow };
}

export function capeClass(cape) {
  if (cape == null) return { label: 'n.d.', level: 0 };
  if (cape < 300) return { label: 'Debole', level: 0 };
  if (cape < 1000) return { label: 'Moderata', level: 1 };
  if (cape < 2500) return { label: 'Forte', level: 2 };
  return { label: 'Estrema', level: 3 };
}

export function liftedIndexClass(li) {
  if (li == null) return { label: 'n.d.', level: 0 };
  if (li > 2) return { label: 'Stabile', level: 0 };
  if (li > -2) return { label: 'Debolmente instabile', level: 1 };
  if (li > -6) return { label: 'Instabile', level: 2 };
  return { label: 'Molto instabile', level: 3 };
}

export function comfortFromDewPoint(td) {
  if (td == null) return '–';
  if (td < 10) return 'Aria secca';
  if (td < 16) return 'Confortevole';
  if (td < 20) return 'Leggermente umida';
  if (td < 24) return 'Afosa';
  return 'Opprimente';
}

// Sensazione di umidità per il pubblico: tiene conto sia dell'umidità
// relativa (nebbia, aria pesante d'inverno) sia del punto di rugiada (afa).
export function humidityFeel(rh, td) {
  if (rh == null) return '–';
  if (td != null && td >= 16) return comfortFromDewPoint(td);
  if (rh >= 85) return 'Aria molto umida';
  if (rh <= 35) return 'Aria secca';
  return 'Nella norma';
}

// Colore di una temperatura: dal blu (freddo) all'arancio-rosso (caldo).
// Scala assoluta, così lo stesso colore indica la stessa temperatura ogni giorno.
const T_STOPS = [[-10, [59, 76, 192]], [0, [74, 144, 217]], [10, [73, 176, 181]], [18, [232, 177, 58]], [26, [240, 122, 53]], [35, [215, 48, 58]]];

export function tempColor(c) {
  const t = Math.max(-10, Math.min(35, c ?? 15));
  let k = 0;
  while (k < T_STOPS.length - 2 && t > T_STOPS[k + 1][0]) k++;
  const [t0, c0] = T_STOPS[k], [t1, c1] = T_STOPS[k + 1];
  const f = (t - t0) / (t1 - t0);
  return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * f)).join(' ')})`;
}

export function uvClass(uv) {
  if (uv == null) return { label: '–', level: 0 };
  if (uv < 3) return { label: 'Basso', level: 0 };
  if (uv < 6) return { label: 'Moderato', level: 1 };
  if (uv < 8) return { label: 'Alto', level: 2 };
  if (uv < 11) return { label: 'Molto alto', level: 3 };
  return { label: 'Estremo', level: 3 };
}

// European AQI (EEA): fasce 0-20-40-60-80-100+
export function aqiClass(v) {
  if (v == null) return { label: 'n.d.', level: 0 };
  if (v <= 20) return { label: 'Buona', level: 0 };
  if (v <= 40) return { label: 'Discreta', level: 0 };
  if (v <= 60) return { label: 'Moderata', level: 1 };
  if (v <= 80) return { label: 'Scadente', level: 2 };
  if (v <= 100) return { label: 'Molto scadente', level: 3 };
  return { label: 'Estremamente scadente', level: 3 };
}

const POLLEN = {
  grass_pollen: 'Graminacee', birch_pollen: 'Betulla', alder_pollen: 'Ontano',
  olive_pollen: 'Olivo', ragweed_pollen: 'Ambrosia', mugwort_pollen: 'Artemisia',
};

// Soglie indicative (granuli/m³) per livello: basso, medio, alto, molto alto.
const POLLEN_LEVELS = [[1, 'Assente'], [10, 'Basso'], [50, 'Medio'], [200, 'Alto']];

function pollenLevel(v) {
  for (let i = 0; i < POLLEN_LEVELS.length; i++) if (v < POLLEN_LEVELS[i][0]) return { level: i, label: POLLEN_LEVELS[i][1] };
  return { level: 4, label: 'Molto alto' };
}

// Polline dominante: massimo delle prossime 12 ore per ogni specie.
export function dominantPollen(hourlyAq, start) {
  if (!hourlyAq) return null;
  let best = null;
  for (const k of Object.keys(POLLEN)) {
    const arr = hourlyAq[k];
    if (!arr) continue;
    const vals = arr.slice(start, start + 12).filter((v) => v != null);
    if (!vals.length) continue;
    const m = Math.max(...vals);
    if (!best || m > best.value) best = { key: k, name: POLLEN[k], value: m };
  }
  if (!best) return null;
  return { ...best, ...pollenLevel(best.value) };
}

// Segnalazioni automatiche sui prossimi giorni. NON sono allerte ufficiali.
export function computeAlerts(daily, hourly, units = DEFAULT_UNITS) {
  const alerts = [];
  const n = daily.time.length;
  for (let i = 0; i < Math.min(n, 3); i++) {
    const when = i === 0 ? 'oggi' : i === 1 ? 'domani' : 'dopodomani';
    const g = daily.wind_gusts_10m_max?.[i];
    if (g >= 90) alerts.push({ level: 'serious', title: `Vento molto forte ${when}`, text: `Raffiche fino a ${fmtWind(g, units)}.` });
    else if (g >= 60) alerts.push({ level: 'warning', title: `Vento forte ${when}`, text: `Raffiche fino a ${fmtWind(g, units)}.` });

    const p = daily.precipitation_sum?.[i];
    if (p >= 60) alerts.push({ level: 'serious', title: `Piogge abbondanti ${when}`, text: `Accumulo stimato ${fmtPrecip(p, units)}.` });
    else if (p >= 30) alerts.push({ level: 'warning', title: `Piogge consistenti ${when}`, text: `Accumulo stimato ${fmtPrecip(p, units)}.` });

    const tx = daily.temperature_2m_max?.[i];
    if (tx >= 35) alerts.push({ level: 'serious', title: `Caldo intenso ${when}`, text: `Massima di ${fmtTemp(tx, units)}.` });
    const tn = daily.temperature_2m_min?.[i];
    if (tn <= -5) alerts.push({ level: 'warning', title: `Gelo intenso ${when}`, text: `Minima di ${fmtTemp(tn, units)}.` });

    const s = daily.snowfall_sum?.[i];
    if (s >= 5) alerts.push({ level: 'warning', title: `Neve ${when}`, text: `Accumulo fino a ${Math.round(s)} cm.` });
  }
  // rischio temporali: CAPE e Lifted Index orari nelle prossime 48 ore
  if (hourly?.cape && hourly?.lifted_index) {
    const start = hourly._start ?? 0;
    for (let i = start; i < Math.min(start + 48, hourly.time.length); i++) {
      if (hourly.cape[i] >= 1000 && hourly.lifted_index[i] <= -3) {
        const day = hourly.time[i].slice(0, 10) === daily.time[0] ? 'oggi' : 'nei prossimi giorni';
        alerts.push({ level: 'warning', title: `Atmosfera instabile ${day}`, text: `CAPE ${Math.round(hourly.cape[i])} J/kg e LI ${hourly.lifted_index[i].toFixed(1)}: temporali possibili.` });
        break;
      }
    }
  }
  return alerts;
}

export { hourWord };
