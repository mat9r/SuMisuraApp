// Conversioni di unità e formattazione. Tutti i dati arrivano dall'API in
// unità metriche (°C, km/h, mm, hPa, m) e vengono convertiti solo in output.

export const DEFAULT_UNITS = { temp: 'C', wind: 'kmh', precip: 'mm', pressure: 'hPa' };

export function convertTemp(c, unit = 'C') {
  if (c == null || Number.isNaN(c)) return null;
  return unit === 'F' ? c * 9 / 5 + 32 : c;
}

export function convertWind(kmh, unit = 'kmh') {
  if (kmh == null || Number.isNaN(kmh)) return null;
  switch (unit) {
    case 'ms': return kmh / 3.6;
    case 'kn': return kmh / 1.852;
    case 'mph': return kmh / 1.609344;
    default: return kmh;
  }
}

export function convertPrecip(mm, unit = 'mm') {
  if (mm == null || Number.isNaN(mm)) return null;
  return unit === 'in' ? mm / 25.4 : mm;
}

export function convertPressure(hpa, unit = 'hPa') {
  if (hpa == null || Number.isNaN(hpa)) return null;
  return unit === 'inHg' ? hpa * 0.0295299830714 : hpa;
}

export const UNIT_LABEL = {
  temp: { C: '°C', F: '°F' },
  wind: { kmh: 'km/h', ms: 'm/s', kn: 'nodi', mph: 'mph' },
  precip: { mm: 'mm', in: 'in' },
  pressure: { hPa: 'hPa', inHg: 'inHg' },
};

const nf = (digits) => new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: digits, minimumFractionDigits: digits,
});
const NF = [nf(0), nf(1), nf(2)];

export function num(v, digits = 0) {
  if (v == null || Number.isNaN(v)) return '–';
  // evita "-0"
  const r = Number(v.toFixed(digits));
  return NF[digits].format(Object.is(r, -0) ? 0 : r);
}

export function fmtTemp(c, units = DEFAULT_UNITS, { unit = false } = {}) {
  const v = convertTemp(c, units.temp);
  if (v == null) return '–';
  return `${num(v)}°${unit ? units.temp : ''}`;
}

export function fmtWind(kmh, units = DEFAULT_UNITS, withUnit = true) {
  const v = convertWind(kmh, units.wind);
  if (v == null) return '–';
  const digits = units.wind === 'ms' ? 1 : 0;
  return withUnit ? `${num(v, digits)} ${UNIT_LABEL.wind[units.wind]}` : num(v, digits);
}

export function fmtPrecip(mm, units = DEFAULT_UNITS, withUnit = true) {
  const v = convertPrecip(mm, units.precip);
  if (v == null) return '–';
  const digits = units.precip === 'in' ? 2 : 1;
  return withUnit ? `${num(v, digits)} ${units.precip}` : num(v, digits);
}

export function fmtPressure(hpa, units = DEFAULT_UNITS) {
  const v = convertPressure(hpa, units.pressure);
  if (v == null) return '–';
  return units.pressure === 'inHg' ? `${num(v, 2)} inHg` : `${num(v)} hPa`;
}

export function fmtDistance(m) {
  if (m == null) return '–';
  if (m >= 10000) return `${num(m / 1000)} km`;
  if (m >= 1000) return `${num(m / 1000, 1)} km`;
  return `${num(m)} m`;
}

// Direzione del vento: in italiano Ovest = O.
const DIRS16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const DIRS8_NAME = ['da nord', 'da nord-est', 'da est', 'da sud-est', 'da sud', 'da sud-ovest', 'da ovest', 'da nord-ovest'];

export function windDir16(deg) {
  if (deg == null) return '–';
  return DIRS16[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

export function windDirWords(deg) {
  if (deg == null) return '';
  return DIRS8_NAME[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

// Scala Beaufort (soglie superiori in km/h).
const BEAUFORT = [
  [1, 'Calma'], [5, 'Bava di vento'], [11, 'Brezza leggera'], [19, 'Brezza tesa'],
  [28, 'Vento moderato'], [38, 'Vento teso'], [49, 'Vento fresco'], [61, 'Vento forte'],
  [74, 'Burrasca'], [88, 'Burrasca forte'], [102, 'Tempesta'], [117, 'Tempesta violenta'],
];

export function beaufort(kmh) {
  if (kmh == null) return { force: null, label: '–' };
  for (let i = 0; i < BEAUFORT.length; i++) {
    if (kmh < BEAUFORT[i][0]) return { force: i, label: BEAUFORT[i][1] };
  }
  return { force: 12, label: 'Uragano' };
}

// Date e ore. Le stringhe dell'API sono già nell'ora locale del luogo
// (timezone=auto) e senza offset: le trattiamo come "ora di parete".
export function parseLocal(iso) {
  // "2026-12-13T14:00" oppure "2026-12-13"
  const [d, t = '00:00'] = iso.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  return { y, m, d: day, hh, mm, date: d, key: iso };
}

const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

export function weekday(isoDate, short = false) {
  const { y, m, d } = parseLocal(isoDate);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (short ? WEEKDAYS_SHORT : WEEKDAYS)[wd];
}

export function dayLabel(isoDate, todayIso) {
  if (isoDate === todayIso) return 'Oggi';
  const a = parseLocal(isoDate), b = parseLocal(todayIso);
  const diff = Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / 86400000);
  if (diff === 1) return 'Domani';
  const w = weekday(isoDate);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

export function longDate(isoDate) {
  const { m, d } = parseLocal(isoDate);
  return `${weekday(isoDate)} ${d} ${MONTHS[m - 1]}`;
}

export function hourLabel(iso) {
  const { hh } = parseLocal(iso);
  return `${String(hh).padStart(2, '0')}`;
}

export function timeLabel(iso) {
  const { hh, mm } = parseLocal(iso);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function durationHM(seconds) {
  if (seconds == null) return '–';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')} min`;
}
