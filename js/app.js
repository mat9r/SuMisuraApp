import { fetchForecast, fetchAirQuality, fetchModels, searchPlaces, reverseGeocode, modelSeries } from './api.js';
import { store, samePlace } from './store.js';
import { describe } from './weather-codes.js';
import { weatherIcon, uiIcon, windArrow } from './icons.js';
import { renderGroup } from './charts.js';
import {
  fmtTemp, fmtWind, fmtPrecip, fmtPressure, fmtDistance, num, convertTemp, convertWind,
  convertPrecip, convertPressure, UNIT_LABEL, windDir16, beaufort, dayLabel, longDate,
  hourLabel, timeLabel, durationHM, parseLocal,
} from './format.js';
import {
  currentHourIndex, nowcastSentence, daySentence, advice, pressureTendency, capeClass,
  liftedIndexClass, comfortFromDewPoint, humidityFeel, tempColor, uvClass, aqiClass, dominantPollen, computeAlerts,
} from './insights.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const app = {
  place: null,
  fc: null,
  aq: null,
  models: null,
  modelsFor: null,
  range: 72,
  modelVar: 'temperature_2m',
  ctrl: null,
};

// ---------------------------------------------------------------- avvio

function init() {
  $$('[data-icon]').forEach((e) => { e.innerHTML = uiIcon(e.dataset.icon); });
  applyTheme();
  applyMode(store.get().mode, false);
  bindSearch();
  bindControls();
  renderFavorites();

  const last = store.get().last;
  const fromUrl = placeFromUrl();
  if (fromUrl) load(fromUrl);
  else if (last) load(last);
  else show('empty');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(renderCharts, 150); });
}

function placeFromUrl() {
  const p = new URLSearchParams(location.search);
  const lat = parseFloat(p.get('lat')), lon = parseFloat(p.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, name: p.get('nome') || 'Località', region: p.get('zona') || '' };
}

function show(which) {
  $('#state-empty').hidden = which !== 'empty';
  $('#state-loading').hidden = which !== 'loading';
  $('#state-error').hidden = which !== 'error';
  $('#forecast').hidden = which !== 'forecast';
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 3200);
}

// ---------------------------------------------------------------- dati

async function load(place) {
  app.ctrl?.abort();
  const ctrl = (app.ctrl = new AbortController());
  app.place = place;
  if (!app.fc) show('loading');
  else $('#forecast').classList.add('refreshing');

  try {
    const [fc, aq] = await Promise.all([
      fetchForecast(place, ctrl.signal),
      fetchAirQuality(place, ctrl.signal).catch(() => null),
    ]);
    if (ctrl.signal.aborted) return;
    app.fc = fc;
    app.aq = aq;
    app.models = null;
    store.set({ last: { name: place.name, region: place.region, lat: place.lat, lon: place.lon } });
    const url = new URL(location.href);
    url.search = new URLSearchParams({ lat: place.lat.toFixed(4), lon: place.lon.toFixed(4), nome: place.name, zona: place.region || '' }).toString();
    history.replaceState(null, '', url);
    show('forecast');
    render();
    if (store.get().mode === 'pro') loadModels();
  } catch (err) {
    if (err.name === 'AbortError') return;
    $('#error-text').textContent = navigator.onLine
      ? `${err.message}. Controlla la connessione e riprova.`
      : 'Sei offline. Connettiti a internet e riprova.';
    show('error');
  } finally {
    $('#forecast').classList.remove('refreshing');
  }
}

async function loadModels() {
  if (!app.place || samePlace(app.modelsFor, app.place) && app.models) return renderModels();
  $('#models').innerHTML = '<p class="muted">Carico i modelli…</p>';
  try {
    app.models = await fetchModels(app.place);
    app.modelsFor = app.place;
    renderModels();
  } catch (e) {
    $('#models').innerHTML = `<p class="muted">Confronto non disponibile: ${esc(e.message)}.</p>`;
  }
}

// ---------------------------------------------------------------- rendering

function ctx() {
  const fc = app.fc;
  const h = fc.hourly;
  const start = currentHourIndex(h.time, fc.current.time);
  h._start = start;
  const today = fc.current.time.slice(0, 10);
  const d0 = Math.max(0, fc.daily.time.indexOf(today));
  return { fc, h, d: fc.daily, start, today, d0, units: store.get().units };
}

function render() {
  if (!app.fc) return;
  const c = ctx();
  renderHero(c);
  renderAlerts(c);
  renderHours(c);
  renderDays(c);
  renderAdvice(c);
  renderRainSoon(c);
  renderAir(c);
  renderSun(c);
  if (store.get().mode === 'pro') {
    renderInstruments(c);
    renderTable(c);
  }
  renderCharts();
  renderFavorites();
  $('#updated').textContent = timeLabel(c.fc.current.time);
}

function renderCharts() {
  if (!app.fc || store.get().mode !== 'pro' || $('#forecast').hidden) return;
  const c = ctx();
  renderMeteogram(c);
  renderConvection(c);
  if (app.models) renderModels();
}

function renderHero({ fc, h, d, d0, start, units }) {
  const cur = fc.current;
  const info = describe(cur.weather_code);
  const night = cur.is_day === 0;
  const fav = store.isFavorite(app.place);
  const hero = $('#hero');
  hero.dataset.sky = night ? 'night' : info.sky;
  document.querySelector('meta[name="theme-color"]').setAttribute('content', getComputedStyle(hero).getPropertyValue('--sky-top').trim() || '#2f6fb8');

  hero.innerHTML = `
    <div class="hero-place">
      <h1 id="place-name">${esc(app.place.name)}</h1>
      <p>${esc(app.place.region || '')}${fc.elevation != null ? ` · ${num(fc.elevation)} m s.l.m.` : ''}</p>
      <button class="fav ${fav ? 'on' : ''}" id="fav" aria-pressed="${fav}" title="${fav ? 'Rimuovi dai luoghi salvati' : 'Salva questo luogo'}">${uiIcon('star')}<span>${fav ? 'Salvato' : 'Salva'}</span></button>
    </div>
    <p class="hero-sentence">${esc(nowcastSentence(h, start))}</p>
    <div class="hero-now">
      <div class="hero-temp">${num(convertTemp(cur.temperature_2m, units.temp))}<span>°</span></div>
      <div class="hero-cond">
        ${weatherIcon(info.icon, { night, cls: 'hero-icon' })}
        <p class="cond">${info.text}</p>
        <p>Percepita ${fmtTemp(cur.apparent_temperature, units)}</p>
        <p>Min ${fmtTemp(d.temperature_2m_min[d0], units)} · Max ${fmtTemp(d.temperature_2m_max[d0], units)}</p>
      </div>
    </div>
    <dl class="hero-facts">
      <div><dt>Vento</dt><dd>${windArrow(cur.wind_direction_10m, 16)} ${fmtWind(cur.wind_speed_10m, units)}<small>${windDir16(cur.wind_direction_10m)}, raffiche ${fmtWind(cur.wind_gusts_10m, units)}</small></dd></div>
      <div><dt>Pioggia oggi</dt><dd>${d.precipitation_probability_max?.[d0] ?? '–'}%<small>${fmtPrecip(d.precipitation_sum[d0], units)} previsti</small></dd></div>
      <div><dt>Umidità</dt><dd>${num(cur.relative_humidity_2m)}%<small>${humidityFeel(cur.relative_humidity_2m, cur.dew_point_2m)}</small></dd></div>
      <div><dt>UV</dt><dd>${num(d.uv_index_max?.[d0])}<small>${uvClass(d.uv_index_max?.[d0]).label}</small></dd></div>
    </dl>`;
  $('#fav').addEventListener('click', () => {
    const on = store.toggleFavorite(app.place);
    toast(on ? `${app.place.name} salvato` : `${app.place.name} rimosso dai salvati`);
    renderHero(ctx());
    renderFavorites();
  });
}

function renderAlerts({ d, h, units }) {
  const alerts = computeAlerts(sliceDaily(d, ctx().d0), h, units);
  $('#alerts').innerHTML = alerts.map((a) => `
    <div class="alert alert-${a.level}">
      ${uiIcon('alert')}
      <div><strong>${a.title}</strong> ${a.text}</div>
    </div>`).join('');
  $('#alerts').hidden = !alerts.length;
}

function sliceDaily(d, from) {
  const out = {};
  for (const [k, v] of Object.entries(d)) out[k] = Array.isArray(v) ? v.slice(from) : v;
  return out;
}

function renderHours({ h, start, units, d, d0 }) {
  const items = [];
  // orari di alba/tramonto per evidenziarli nella striscia
  const sunEvents = [];
  for (let k = d0; k < Math.min(d0 + 2, d.time.length); k++) {
    sunEvents.push({ t: d.sunrise[k], type: 'sunrise' }, { t: d.sunset[k], type: 'sunset' });
  }
  const end = Math.min(start + 25, h.time.length);
  const temps = h.temperature_2m.slice(start, end);
  const lo = Math.min(...temps), hi = Math.max(...temps);
  for (let i = start; i < end; i++) {
    const info = describe(h.weather_code[i]);
    const night = h.is_day[i] === 0;
    const p = h.precipitation_probability[i];
    const pos = hi === lo ? 0.5 : (h.temperature_2m[i] - lo) / (hi - lo);
    items.push(`
      <div class="hour ${i === start ? 'is-now' : ''}" style="--t:${pos.toFixed(3)}">
        <span class="h-time">${i === start ? 'Ora' : hourLabel(h.time[i])}</span>
        ${weatherIcon(info.icon, { night, label: info.text })}
        <span class="h-temp">${fmtTemp(h.temperature_2m[i], units)}</span>
        <span class="h-rain ${p >= 30 ? 'wet' : ''}">${p >= 10 ? `${p}%` : ''}</span>
      </div>`);
    const ev = sunEvents.find((e) => e.t > h.time[i] && e.t < (h.time[i + 1] || ''));
    if (ev && i < end - 1) {
      items.push(`<div class="hour sun-event">
        <span class="h-time">${timeLabel(ev.t)}</span>${uiIcon(ev.type)}
        <span class="h-temp">${ev.type === 'sunrise' ? 'Alba' : 'Tramonto'}</span><span class="h-rain"></span></div>`);
    }
  }
  $('#hours').innerHTML = items.join('');
}

function renderDays({ d, d0, today, units }) {
  const end = d.time.length;
  const mins = d.temperature_2m_min.slice(d0), maxs = d.temperature_2m_max.slice(d0);
  const lo = Math.min(...mins), hi = Math.max(...maxs);
  const pct = (v) => ((v - lo) / Math.max(1, hi - lo)) * 100;
  const rows = [];
  for (let i = d0; i < end; i++) {
    const info = describe(d.weather_code[i]);
    const p = d.precipitation_probability_max?.[i];
    rows.push(`
      <li>
        <details>
          <summary>
            <span class="d-name">${dayLabel(d.time[i], today)}</span>
            ${weatherIcon(info.icon, { label: info.text })}
            <span class="d-rain ${p >= 30 ? 'wet' : ''}">${p != null && p >= 10 ? `${p}%` : ''}</span>
            <span class="d-min">${fmtTemp(d.temperature_2m_min[i], units)}</span>
            <span class="d-bar" aria-hidden="true"><i style="left:${pct(d.temperature_2m_min[i])}%;right:${100 - pct(d.temperature_2m_max[i])}%;--from:${tempColor(d.temperature_2m_min[i])};--to:${tempColor(d.temperature_2m_max[i])}"></i></span>
            <span class="d-max">${fmtTemp(d.temperature_2m_max[i], units)}</span>
          </summary>
          <div class="d-detail">
            <p>${cap(longDate(d.time[i]))}. ${esc(daySentence(d, i, units))}</p>
            <dl>
              <div><dt>Pioggia</dt><dd>${fmtPrecip(d.precipitation_sum[i], units)} in ${num(d.precipitation_hours?.[i])} h</dd></div>
              <div><dt>Vento max</dt><dd>${fmtWind(d.wind_speed_10m_max[i], units)} ${windDir16(d.wind_direction_10m_dominant[i])}</dd></div>
              <div><dt>Raffiche</dt><dd>${fmtWind(d.wind_gusts_10m_max[i], units)}</dd></div>
              <div><dt>UV max</dt><dd>${num(d.uv_index_max?.[i])}</dd></div>
              <div><dt>Soleggiamento</dt><dd>${durationHM(d.sunshine_duration?.[i])}</dd></div>
              <div><dt>Percepite</dt><dd>${fmtTemp(d.apparent_temperature_min[i], units)} / ${fmtTemp(d.apparent_temperature_max[i], units)}</dd></div>
            </dl>
          </div>
        </details>
      </li>`);
  }
  $('#days').innerHTML = rows.join('');
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function aqStart() {
  const aq = app.aq?.hourly;
  if (!aq) return 0;
  return currentHourIndex(aq.time, app.fc.current.time);
}

function renderAdvice({ h, start }) {
  const pollen = dominantPollen(app.aq?.hourly, aqStart());
  const list = advice(h, start, { pollen, aqi: app.aq?.current?.european_aqi });
  $('#advice').innerHTML = list.map((a) => `
    <li>${uiIcon(a.icon)}<div><strong>${a.title}</strong><span>${a.text}</span></div></li>`).join('');
}

function renderRainSoon({ fc, units }) {
  const m = fc.minutely_15;
  const box = $('#rain-soon');
  if (!m?.precipitation) { $('#rain-soon-block').hidden = true; return; }
  $('#rain-soon-block').hidden = false;
  let i = m.time.findIndex((t) => t >= fc.current.time);
  if (i < 0) i = 0;
  const vals = m.precipitation.slice(i, i + 8);
  const times = m.time.slice(i, i + 8);
  const total = vals.reduce((a, b) => a + (b || 0), 0);
  if (total < 0.05) {
    box.innerHTML = '<p class="dry">Nessuna pioggia prevista nelle prossime 2 ore.</p>';
    return;
  }
  // intensità (mm in 15 min → mm/h)
  const label = (v) => (v * 4 < 0.5 ? 'debole' : v * 4 < 4 ? 'moderata' : 'forte');
  const maxV = Math.max(...vals, 0.5);
  const first = vals.findIndex((v) => v > 0.02);
  box.innerHTML = `
    <p>${first <= 0 ? 'Piove ora' : `Inizia verso le ${timeLabel(times[first])}`}, intensità ${label(Math.max(...vals))}. Totale ${fmtPrecip(total, units)}.</p>
    <div class="rainbars" role="img" aria-label="Pioggia ogni 15 minuti">
      ${vals.map((v, k) => `<div><i style="height:${Math.max(2, (v / maxV) * 100)}%" class="${v > 0.02 ? '' : 'none'}"></i><span>${k % 2 === 0 ? timeLabel(times[k]) : ''}</span></div>`).join('')}
    </div>`;
}

function renderAir() {
  const box = $('#air');
  const aq = app.aq;
  if (!aq?.current) { box.innerHTML = '<p class="muted">Dati sulla qualità dell\'aria non disponibili per questa zona.</p>'; return; }
  const a = aq.current;
  const cls = aqiClass(a.european_aqi);
  const pollen = dominantPollen(aq.hourly, aqStart());
  const pro = store.get().mode === 'pro';
  box.innerHTML = `
    <div class="meter">
      <div class="meter-value"><strong>${num(a.european_aqi)}</strong><span class="level level-${cls.level}">${cls.label}</span></div>
      <div class="meter-scale" aria-hidden="true"><i style="left:${Math.min(100, (a.european_aqi ?? 0))}%"></i></div>
      <small>Indice europeo della qualità dell'aria (0–100+, più basso è meglio)</small>
    </div>
    ${pollen ? `<p class="pollen">${uiIcon('pollen')}<span>Polline prevalente: <strong>${pollen.name}</strong>, livello ${pollen.label.toLowerCase()}${pro ? ` (${num(pollen.value)} granuli/m³)` : ''}.</span></p>` : ''}
    ${pro ? `<dl class="mini-grid">
      <div><dt>PM2.5</dt><dd>${num(a.pm2_5, 1)} <small>µg/m³</small></dd></div>
      <div><dt>PM10</dt><dd>${num(a.pm10, 1)} <small>µg/m³</small></dd></div>
      <div><dt>O₃</dt><dd>${num(a.ozone)} <small>µg/m³</small></dd></div>
      <div><dt>NO₂</dt><dd>${num(a.nitrogen_dioxide, 1)} <small>µg/m³</small></dd></div>
      <div><dt>SO₂</dt><dd>${num(a.sulphur_dioxide, 1)} <small>µg/m³</small></dd></div>
    </dl>` : ''}`;
}

function renderSun({ d, d0 }) {
  const len = d.daylight_duration?.[d0];
  const prev = d0 > 0 ? d.daylight_duration?.[d0 - 1] : null;
  const diff = len != null && prev != null ? Math.round((len - prev) / 60) : null;
  $('#sun').innerHTML = `
    <dl class="sun-grid">
      <div>${uiIcon('sunrise')}<dt>Alba</dt><dd>${timeLabel(d.sunrise[d0])}</dd></div>
      <div>${uiIcon('sunset')}<dt>Tramonto</dt><dd>${timeLabel(d.sunset[d0])}</dd></div>
    </dl>
    <p>${durationHM(len)} di luce${diff != null ? `, ${diff === 0 ? 'come ieri' : `${Math.abs(diff)} min in ${diff > 0 ? 'più' : 'meno'} di ieri`}` : ''}.</p>`;
}

// ------------------------------------------------------------- esperti

function instrument(label, value, sub = '', extra = '') {
  return `<div class="inst"><dt>${label}</dt><dd><span class="inst-v">${value}</span>${sub ? `<small>${sub}</small>` : ''}${extra}</dd></div>`;
}

function renderInstruments({ fc, h, start, d, d0, units }) {
  const cur = fc.current;
  const tend = pressureTendency(h.pressure_msl, start);
  const bf = beaufort(cur.wind_speed_10m);
  const cape = capeClass(h.cape?.[start]);
  const li = liftedIndexClass(h.lifted_index?.[start]);
  const tendTxt = tend.delta == null ? '' : `${tend.arrow} ${tend.delta > 0 ? '+' : ''}${num(convertPressure(tend.delta, units.pressure), units.pressure === 'inHg' ? 2 : 1)} in 3 h, ${tend.label}`;
  const z500 = h.geopotential_height_500hPa?.[start];
  const plev = (k) => (h[k]?.[start] != null ? fmtWind(h[k][start], units) : '–');

  $('#instruments').innerHTML = `
    <dl class="inst-group"><h3>Superficie</h3>
      ${instrument('Temperatura', fmtTemp(cur.temperature_2m, units, { unit: true }), `percepita ${fmtTemp(cur.apparent_temperature, units)}`)}
      ${instrument('Punto di rugiada', fmtTemp(cur.dew_point_2m, units, { unit: true }), comfortFromDewPoint(cur.dew_point_2m))}
      ${instrument('Umidità relativa', `${num(cur.relative_humidity_2m)}%`)}
      ${instrument('Pressione (MSL)', fmtPressure(cur.pressure_msl, units), tendTxt)}
      ${instrument('Visibilità', fmtDistance(cur.visibility))}
      ${instrument('Neve al suolo', h.snow_depth?.[start] ? `${num(h.snow_depth[start] * 100)} cm` : '0 cm')}
    </dl>
    <dl class="inst-group"><h3>Vento</h3>
      ${instrument('A 10 m', `${windArrow(cur.wind_direction_10m, 16)} ${fmtWind(cur.wind_speed_10m, units)}`, `${windDir16(cur.wind_direction_10m)} (${num(cur.wind_direction_10m)}°), Beaufort ${bf.force}: ${bf.label.toLowerCase()}`)}
      ${instrument('Raffiche', fmtWind(cur.wind_gusts_10m, units))}
      ${instrument('A 80 m', plev('wind_speed_80m'))}
      ${instrument('A 120 m', plev('wind_speed_120m'))}
      ${instrument('A 180 m', plev('wind_speed_180m'))}
    </dl>
    <dl class="inst-group"><h3>Nubi e radiazione</h3>
      ${instrument('Copertura totale', `${num(cur.cloud_cover)}%`, `basse ${num(h.cloud_cover_low[start])}% · medie ${num(h.cloud_cover_mid[start])}% · alte ${num(h.cloud_cover_high[start])}%`)}
      ${instrument('Indice UV', num(h.uv_index?.[start], 1), uvClass(h.uv_index?.[start]).label)}
      ${instrument('Radiazione globale', `${num(h.shortwave_radiation?.[start])} W/m²`)}
      ${instrument('Evapotraspirazione oggi', `${num(d.et0_fao_evapotranspiration?.[d0], 1)} mm`, 'ET₀ FAO-56')}
      ${instrument('Soleggiamento oggi', durationHM(d.sunshine_duration?.[d0]))}
    </dl>
    <dl class="inst-group"><h3>Quota e stabilità</h3>
      ${instrument('Zero termico', h.freezing_level_height?.[start] != null ? `${num(h.freezing_level_height[start])} m` : '–')}
      ${instrument('T a 850 hPa', fmtTemp(h.temperature_850hPa?.[start], units, { unit: true }), 'circa 1500 m')}
      ${instrument('Geopotenziale 500 hPa', z500 != null ? `${num(z500 / 10)} dam` : '–')}
      ${instrument('CAPE', `${num(h.cape?.[start])} J/kg`, `energia convettiva: ${cape.label.toLowerCase()}`)}
      ${instrument('Lifted Index', num(h.lifted_index?.[start], 1), li.label)}
      ${instrument('CIN', h.convective_inhibition?.[start] != null ? `${num(h.convective_inhibition[start])} J/kg` : '–')}
      ${instrument('Strato limite', h.boundary_layer_height?.[start] != null ? `${num(h.boundary_layer_height[start])} m` : '–')}
    </dl>`;
}

function windowFrom(c, hours) {
  const from = Math.max(0, c.start - 6);
  const to = Math.min(c.h.time.length, c.start + hours);
  return { from, to, now: c.start - from };
}

function slice(arr, w, fn = (v) => v) {
  return (arr || []).slice(w.from, w.to).map((v) => (v == null ? null : fn(v)));
}

function renderMeteogram(c) {
  const { h, units } = c;
  const w = windowFrom(c, app.range);
  const T = (v) => convertTemp(v, units.temp);
  const W = (v) => convertWind(v, units.wind);
  const P = (v) => convertPrecip(v, units.precip);
  const times = h.time.slice(w.from, w.to);
  const abs = (i) => w.from + i;
  const tu = UNIT_LABEL.temp[units.temp], wu = UNIT_LABEL.wind[units.wind];
  const pDigits = units.pressure === 'inHg' ? 2 : 0;

  renderGroup($('#meteogram'), {
    times, nowIndex: w.now,
    panels: [
      {
        title: `Temperatura e punto di rugiada (${tu})`, kind: 'line', height: 150, minSpan: 6,
        series: [
          { name: 'Temperatura', label: 'Temperatura', values: slice(h.temperature_2m, w, T), color: 'var(--series-2)' },
          { name: 'Punto di rugiada', label: 'Rugiada', values: slice(h.dew_point_2m, w, T), color: 'var(--series-1)' },
        ],
        tick: (t) => num(t),
        readout: (i) => `${num(T(h.temperature_2m[abs(i)]), 1)}° · rugiada ${num(T(h.dew_point_2m[abs(i)]), 1)}° · UR ${num(h.relative_humidity_2m[abs(i)])}%`,
      },
      {
        title: `Precipitazioni (${units.precip}/h)`, kind: 'bar', height: 110, zero: true, minSpan: units.precip === 'in' ? 0.1 : 2,
        series: [{ name: 'Precipitazione', values: slice(h.precipitation, w, P), color: 'var(--rain)' }],
        tick: (t) => num(t, units.precip === 'in' ? 2 : 0),
        readout: (i) => `${fmtPrecip(h.precipitation[abs(i)], units)} · probabilità ${h.precipitation_probability[abs(i)] ?? '–'}%${h.snowfall[abs(i)] > 0 ? ` · neve ${num(h.snowfall[abs(i)], 1)} cm` : ''}`,
      },
      {
        title: `Vento a 10 m (${wu})`, kind: 'line', height: 130, zero: true, minSpan: 20,
        series: [
          { name: 'Velocità media', label: 'Media', values: slice(h.wind_speed_10m, w, W), color: 'var(--series-1)' },
          { name: 'Raffiche', label: 'Raffiche', values: slice(h.wind_gusts_10m, w, W), color: 'var(--series-2)' },
        ],
        arrows: slice(h.wind_direction_10m, w),
        tick: (t) => num(t),
        readout: (i) => `${fmtWind(h.wind_speed_10m[abs(i)], units)} da ${windDir16(h.wind_direction_10m[abs(i)])} · raffiche ${fmtWind(h.wind_gusts_10m[abs(i)], units, false)}`,
      },
      {
        title: `Pressione al livello del mare (${units.pressure})`, kind: 'line', height: 110, minSpan: units.pressure === 'inHg' ? 0.3 : 8,
        series: [{ name: 'Pressione', values: slice(h.pressure_msl, w, (v) => convertPressure(v, units.pressure)), color: 'var(--series-1)' }],
        tick: (t) => num(t, pDigits),
        readout: (i) => fmtPressure(h.pressure_msl[abs(i)], units),
      },
      {
        title: 'Nuvolosità per quota (%)', kind: 'heat', height: 84,
        rows: [
          { name: 'Alte', values: slice(h.cloud_cover_high, w) },
          { name: 'Medie', values: slice(h.cloud_cover_mid, w) },
          { name: 'Basse', values: slice(h.cloud_cover_low, w) },
        ],
        readout: (i) => `basse ${num(h.cloud_cover_low[abs(i)])}% · medie ${num(h.cloud_cover_mid[abs(i)])}% · alte ${num(h.cloud_cover_high[abs(i)])}%`,
      },
    ],
  });
}

function renderConvection(c) {
  const { h } = c;
  const w = windowFrom(c, app.range);
  const abs = (i) => w.from + i;
  if (!h.cape) { $('#convection').innerHTML = '<p class="muted">Dati non disponibili.</p>'; return; }
  renderGroup($('#convection'), {
    times: h.time.slice(w.from, w.to), nowIndex: w.now, compact: true,
    panels: [
      {
        title: 'CAPE (J/kg)', kind: 'bar', zero: true, minSpan: 500, height: 100,
        series: [{ name: 'CAPE', values: slice(h.cape, w), color: 'var(--series-2)' }],
        tick: (t) => num(t),
        readout: (i) => `${num(h.cape[abs(i)])} J/kg · ${capeClass(h.cape[abs(i)]).label.toLowerCase()}`,
      },
      {
        title: 'Lifted Index', kind: 'line', minSpan: 6, height: 100,
        series: [{ name: 'LI', values: slice(h.lifted_index, w), color: 'var(--series-1)' }],
        tick: (t) => num(t),
        readout: (i) => `${num(h.lifted_index[abs(i)], 1)} · ${liftedIndexClass(h.lifted_index[abs(i)]).label.toLowerCase()}`,
      },
      {
        title: 'Zero termico (m)', kind: 'line', minSpan: 600, height: 100,
        series: [{ name: 'Zero termico', values: slice(h.freezing_level_height, w), color: 'var(--series-3)' }],
        tick: (t) => num(t),
        readout: (i) => `${num(h.freezing_level_height[abs(i)])} m · T850 ${num(h.temperature_850hPa?.[abs(i)], 1)} °C`,
      },
    ],
  });
}

const MODEL_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)'];

function renderModels() {
  const data = app.models;
  const box = $('#models');
  if (!data || !app.fc) return;
  const units = store.get().units;
  const v = app.modelVar;
  const conv = v === 'temperature_2m' ? (x) => convertTemp(x, units.temp)
    : v === 'precipitation' ? (x) => convertPrecip(x, units.precip) : (x) => convertWind(x, units.wind);
  const unit = v === 'temperature_2m' ? UNIT_LABEL.temp[units.temp] : v === 'precipitation' ? `${units.precip}/h` : UNIT_LABEL.wind[units.wind];
  const all = modelSeries(data, v);
  if (!all.length) { box.innerHTML = '<p class="muted">Nessun modello disponibile per questa località.</p>'; return; }

  const times = data.hourly.time;
  const start = Math.max(0, currentHourIndex(times, app.fc.current.time));
  const end = Math.min(times.length, start + 120);
  const t = times.slice(start, end);
  // colore legato al modello (posizione fissa nella lista MODELS), mai al rango
  const series = all.map((s) => ({
    name: s.name, label: s.name, color: MODEL_COLORS[['ecmwf_ifs025', 'icon_seamless', 'gfs_seamless', 'meteofrance_seamless', 'italia_meteo_arpae_icon_2i'].indexOf(s.id)],
    values: s.values.slice(start, end).map((x) => (x == null ? null : conv(x))),
  }));

  const chart = document.createElement('div');
  box.innerHTML = '';
  box.appendChild(chart);
  renderGroup(chart, {
    times: t, nowIndex: 0,
    panels: [{
      title: `${v === 'temperature_2m' ? 'Temperatura' : v === 'precipitation' ? 'Precipitazione oraria' : 'Raffiche'} (${unit})`,
      kind: 'line', height: 220, zero: v !== 'temperature_2m', minSpan: v === 'temperature_2m' ? 6 : 2,
      series: series.map((s) => ({ ...s, width: 1.75 })),
      tick: (x) => num(x, v === 'precipitation' && units.precip === 'in' ? 2 : 0),
      readout: (i) => {
        const vals = series.map((s) => s.values[i]).filter((x) => x != null);
        if (!vals.length) return '';
        const spread = Math.max(...vals) - Math.min(...vals);
        return `scarto tra i modelli ${num(spread, 1)} ${unit}`;
      },
    }],
  });

  // tabella giornaliera: valore per modello e giorno (accessibile e leggibile)
  const days = [...new Set(t.map((x) => x.slice(0, 10)))].slice(0, 5);
  const agg = (vals, idx) => {
    const xs = idx.map((k) => vals[k]).filter((x) => x != null);
    if (!xs.length) return null;
    return v === 'precipitation' ? xs.reduce((a, b) => a + b, 0) : Math.max(...xs);
  };
  const aggName = v === 'precipitation' ? 'totale giornaliero' : 'massimo giornaliero';
  const rows = series.map((s) => `<tr><th scope="row"><i class="sw" style="--c:${s.color}"></i>${s.name}</th>${days.map((day) => {
    const idx = t.map((x, k) => (x.startsWith(day) ? k : -1)).filter((k) => k >= 0);
    const a = agg(s.values, idx);
    return `<td>${a == null ? '–' : num(a, v === 'precipitation' ? 1 : 0)}</td>`;
  }).join('')}</tr>`).join('');
  const table = document.createElement('div');
  table.className = 'table-wrap';
  table.innerHTML = `<table class="data-table compact"><caption>${cap(aggName)} per modello (${unit.replace('/h', '')})</caption>
    <thead><tr><th scope="col">Modello</th>${days.map((day) => `<th scope="col">${dayLabel(day, app.fc.current.time.slice(0, 10))}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table>`;
  box.appendChild(table);
}

function renderTable({ h, start, units }) {
  const end = Math.min(h.time.length, start + 72);
  const rows = [];
  let lastDay = '';
  for (let i = start; i < end; i++) {
    const day = h.time[i].slice(0, 10);
    if (day !== lastDay) {
      rows.push(`<tr class="day-row"><th colspan="12" scope="rowgroup">${cap(longDate(day))}</th></tr>`);
      lastDay = day;
    }
    const info = describe(h.weather_code[i]);
    rows.push(`<tr>
      <th scope="row">${hourLabel(h.time[i])}:00</th>
      <td class="ic">${weatherIcon(info.icon, { night: h.is_day[i] === 0, label: info.text })}</td>
      <td>${num(convertTemp(h.temperature_2m[i], units.temp), 1)}</td>
      <td>${num(convertTemp(h.dew_point_2m[i], units.temp), 1)}</td>
      <td>${num(h.relative_humidity_2m[i])}</td>
      <td>${num(convertPrecip(h.precipitation[i], units.precip), units.precip === 'in' ? 2 : 1)}</td>
      <td>${h.precipitation_probability[i] ?? '–'}</td>
      <td>${windDir16(h.wind_direction_10m[i])}</td>
      <td>${num(convertWind(h.wind_speed_10m[i], units.wind))}</td>
      <td>${num(convertWind(h.wind_gusts_10m[i], units.wind))}</td>
      <td>${num(convertPressure(h.pressure_msl[i], units.pressure), units.pressure === 'inHg' ? 2 : 0)}</td>
      <td>${num(h.cloud_cover[i])}</td>
    </tr>`);
  }
  const tu = UNIT_LABEL.temp[units.temp], wu = UNIT_LABEL.wind[units.wind];
  $('#table').innerHTML = `<table class="data-table">
    <thead><tr>
      <th scope="col">Ora</th><th scope="col"><span class="visually-hidden">Cielo</span></th>
      <th scope="col">T ${tu}</th><th scope="col">Td ${tu}</th><th scope="col">UR %</th>
      <th scope="col">Prec. ${units.precip}</th><th scope="col">Prob. %</th><th scope="col">Dir.</th>
      <th scope="col">Vento ${wu}</th><th scope="col">Raff. ${wu}</th><th scope="col">P ${units.pressure}</th><th scope="col">Nubi %</th>
    </tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

// ---------------------------------------------------------------- UI

function applyMode(mode, rerender = true) {
  store.set({ mode });
  document.body.dataset.mode = mode;
  $$('.mode-switch [role=radio]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
  if (rerender && app.fc) {
    render();
    if (mode === 'pro') loadModels();
  }
}

function applyTheme() {
  const t = store.get().theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

function renderFavorites() {
  const nav = $('.favorites');
  const favs = store.get().favorites;
  nav.hidden = !favs.length;
  nav.innerHTML = favs.map((f, i) => `<button data-i="${i}" class="${samePlace(f, app.place) ? 'current' : ''}" ${samePlace(f, app.place) ? 'aria-current="true"' : ''}>${esc(f.name)}</button>`).join('');
}

function bindControls() {
  $$('.mode-switch [role=radio]').forEach((b) => b.addEventListener('click', () => applyMode(b.dataset.mode)));
  $('.favorites').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) load(store.get().favorites[+b.dataset.i]);
  });
  $('#retry').addEventListener('click', () => app.place && load(app.place));
  $('#locate').addEventListener('click', locate);
  $('#locate-big').addEventListener('click', locate);

  radioGroup('#range', (b) => { app.range = +b.dataset.hours; renderCharts(); });
  radioGroup('#model-var', (b) => { app.modelVar = b.dataset.var; renderModels(); });

  const dlg = $('#settings');
  $('#open-settings').addEventListener('click', () => {
    const s = store.get();
    for (const [k, v] of Object.entries(s.units)) { const r = dlg.querySelector(`input[name=${k}][value="${v}"]`); if (r) r.checked = true; }
    dlg.querySelector(`input[name=theme][value="${s.theme}"]`).checked = true;
    dlg.showModal();
  });
  dlg.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'theme') { store.set({ theme: value }); applyTheme(); render(); return; }
    store.set({ units: { ...store.get().units, [name]: value } });
    render();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
}

function radioGroup(sel, onPick) {
  const g = $(sel);
  g.addEventListener('click', (e) => {
    const b = e.target.closest('[role=radio]');
    if (!b) return;
    $$('[role=radio]', g).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    onPick(b);
  });
}

function locate() {
  if (!navigator.geolocation) { toast('Il tuo dispositivo non permette la localizzazione.'); return; }
  toast('Cerco la tua posizione…');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude: lat, longitude: lon } = pos.coords;
    const named = await reverseGeocode(lat, lon);
    load({ lat, lon, name: named?.name || 'La tua posizione', region: named?.region || '' });
  }, (err) => {
    toast(err.code === 1 ? 'Permesso di localizzazione negato: cerca la località a mano.' : 'Posizione non disponibile: cerca la località a mano.');
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
}

function bindSearch() {
  const input = $('#q'), list = $('#results');
  let ctrl, timer, results = [], active = -1;

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
  const pick = (r) => {
    close();
    input.value = '';
    input.blur();
    load(r);
  };
  const paint = () => {
    list.innerHTML = results.length
      ? results.map((r, i) => `<li role="option" id="opt-${i}" aria-selected="${i === active}" data-i="${i}"><strong>${esc(r.name)}</strong><span>${esc(r.region)}</span></li>`).join('')
      : '<li class="none">Nessun luogo trovato con questo nome.</li>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (active >= 0) input.setAttribute('aria-activedescendant', `opt-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value;
    if (q.trim().length < 2) { close(); return; }
    timer = setTimeout(async () => {
      ctrl?.abort();
      ctrl = new AbortController();
      try {
        results = await searchPlaces(q, ctrl.signal);
        active = results.length ? 0 : -1;
        paint();
      } catch (e) {
        if (e.name !== 'AbortError') { results = []; list.innerHTML = '<li class="none">Ricerca non disponibile in questo momento.</li>'; list.hidden = false; }
      }
    }, 250);
  });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { active = Math.min(results.length - 1, active + 1); paint(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); paint(); e.preventDefault(); }
    else if (e.key === 'Escape') close();
  });
  $('.search').addEventListener('submit', (e) => {
    e.preventDefault();
    if (results[active]) pick(results[active]);
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[data-i]');
    if (li) pick(results[+li.dataset.i]);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) close(); });
}

init();
