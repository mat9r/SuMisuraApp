import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertTemp, convertWind, fmtTemp, fmtWind, windDir16, windDirWords, beaufort, dayLabel, num,
} from '../js/format.js';
import { describe as wx } from '../js/weather-codes.js';
import {
  currentHourIndex, nowcastSentence, advice, pressureTendency, capeClass, liftedIndexClass,
  aqiClass, dominantPollen, computeAlerts, comfortFromDewPoint,
} from '../js/insights.js';
import { niceTicks } from '../js/charts.js';
import { modelSeries } from '../js/api.js';
import { makeForecast, makeAirQuality, makeModels } from './fixtures.js';

test('conversioni di unità', () => {
  assert.equal(convertTemp(100, 'F'), 212);
  assert.equal(convertTemp(20, 'C'), 20);
  assert.equal(convertWind(36, 'ms'), 10);
  assert.ok(Math.abs(convertWind(18.52, 'kn') - 10) < 1e-9);
  assert.equal(convertTemp(null), null);
});

test('formattazione italiana', () => {
  assert.equal(num(3.25, 1), '3,3');
  assert.equal(num(-0.2), '0'); // niente "-0"
  assert.equal(fmtTemp(21.4), '21°');
  assert.equal(fmtTemp(21.4, { temp: 'F' }, { unit: true }), '71°F');
  assert.equal(fmtWind(36, { wind: 'ms' }), '10,0 m/s');
});

test('direzione del vento con Ovest = O', () => {
  assert.equal(windDir16(0), 'N');
  assert.equal(windDir16(270), 'O');
  assert.equal(windDir16(225), 'SO');
  assert.equal(windDir16(359), 'N');
  assert.equal(windDirWords(90), 'da est');
});

test('scala Beaufort', () => {
  assert.equal(beaufort(0).force, 0);
  assert.equal(beaufort(30).force, 5);
  assert.equal(beaufort(130).force, 12);
});

test('etichette dei giorni', () => {
  assert.equal(dayLabel('2026-12-13', '2026-12-13'), 'Oggi');
  assert.equal(dayLabel('2026-12-14', '2026-12-13'), 'Domani');
  assert.equal(dayLabel('2026-12-16', '2026-12-13'), 'Mercoledì');
});

test('codici meteo WMO', () => {
  assert.equal(wx(0).text, 'Sereno');
  assert.equal(wx(95).icon, 'thunder');
  assert.equal(wx(1234).text, 'Dato non disponibile');
});

test('indice dell\'ora corrente', () => {
  const fc = makeForecast();
  const i = currentHourIndex(fc.hourly.time, fc.current.time);
  assert.equal(fc.hourly.time[i], '2026-12-13T10:00');
});

test('frase sulle prossime ore: pioggia in arrivo', () => {
  const fc = makeForecast();
  const i = currentHourIndex(fc.hourly.time, fc.current.time);
  const s = nowcastSentence(fc.hourly, i);
  assert.match(s, /^Asciutto fino alle 14, poi arriva la pioggia \(probabilità 75%\)\.$/);
});

test('frase sulle prossime ore: sta piovendo', () => {
  const fc = makeForecast();
  const i = currentHourIndex(fc.hourly.time, fc.current.time) + 5;
  assert.match(nowcastSentence(fc.hourly, i), /^Pioggia fino alle \d+ circa, poi tempo asciutto\.$/);
});

test('frase sulle prossime ore: tempo asciutto', () => {
  const h = { time: Array.from({ length: 12 }, (_, k) => `2026-01-01T${String(k).padStart(2, '0')}:00`) };
  h.precipitation = Array(12).fill(0);
  h.precipitation_probability = Array(12).fill(0);
  h.weather_code = Array(12).fill(0);
  h.cloud_cover = Array(12).fill(10);
  assert.equal(nowcastSentence(h, 0), 'Niente pioggia nelle prossime 12 ore, cielo in prevalenza sereno.');
});

test('consigli pratici', () => {
  const fc = makeForecast();
  const i = currentHourIndex(fc.hourly.time, fc.current.time);
  const list = advice(fc.hourly, i);
  const titles = list.map((a) => a.title);
  assert.ok(titles.includes("Porta l'ombrello"));
  assert.ok(titles.some((t) => /giacca|cappotto|felpa/i.test(t)));
});

test('tendenza barometrica', () => {
  assert.equal(pressureTendency([1010, 1011, 1012, 1013], 3).label, 'in aumento');
  assert.equal(pressureTendency([1010, 1009, 1008, 1007.5], 3).label, 'in diminuzione');
  assert.equal(pressureTendency([1010, 1010, 1010, 1010.5], 3).label, 'stazionaria');
  assert.equal(pressureTendency([1010], 0).delta, null);
});

test('classi di instabilità e qualità dell\'aria', () => {
  assert.equal(capeClass(1500).label, 'Forte');
  assert.equal(liftedIndexClass(-4).label, 'Instabile');
  assert.equal(aqiClass(15).label, 'Buona');
  assert.equal(aqiClass(75).label, 'Scadente');
  assert.equal(comfortFromDewPoint(22), 'Afosa');
});

test('polline prevalente', () => {
  const aq = makeAirQuality();
  const p = dominantPollen(aq.hourly, 34);
  assert.equal(p.name, 'Ontano');
  assert.ok(p.level >= 1);
});

test('segnalazioni automatiche', () => {
  const fc = makeForecast();
  fc.hourly._start = currentHourIndex(fc.hourly.time, fc.current.time);
  const d0 = fc.daily.time.indexOf('2026-12-13');
  const daily = Object.fromEntries(Object.entries(fc.daily).map(([k, v]) => [k, v.slice(d0)]));
  const alerts = computeAlerts(daily, fc.hourly);
  assert.ok(alerts.some((a) => /Vento forte domani/.test(a.title)), JSON.stringify(alerts));
  assert.ok(alerts.some((a) => /instabile/i.test(a.title)));
});

test('tacche "tonde" per gli assi', () => {
  const t = niceTicks(3.2, 17.9, 4);
  assert.deepEqual(t.ticks, [0, 5, 10, 15, 20]);
  const z = niceTicks(5, 5);
  assert.ok(z.max > z.min);
});

test('serie dei modelli: scarta quelli senza dati', () => {
  const m = makeModels();
  m.hourly.temperature_2m_gfs_seamless = m.hourly.temperature_2m_gfs_seamless.map(() => null);
  const s = modelSeries(m, 'temperature_2m');
  assert.equal(s.length, 4);
  assert.ok(!s.some((x) => x.id === 'gfs_seamless'));
});

test('sensazione di umidità e colore della temperatura', async () => {
  const { humidityFeel, tempColor } = await import('../js/insights.js');
  assert.equal(humidityFeel(91, 8.6), 'Aria molto umida');
  assert.equal(humidityFeel(60, 21), 'Afosa');
  assert.equal(humidityFeel(30, -2), 'Aria secca');
  assert.equal(tempColor(-20), 'rgb(59 76 192)');
  assert.equal(tempColor(40), 'rgb(215 48 58)');
  assert.equal(tempColor(10), 'rgb(73 176 181)');
});
