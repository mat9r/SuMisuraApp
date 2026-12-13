// Dati sintetici con la stessa forma delle risposte Open-Meteo.
// Servono ai test e alle anteprime senza rete. NON sono dati reali.

const pad = (n) => String(n).padStart(2, '0');

function isoHours(startDate, days) {
  const out = [];
  const [y, m, d] = startDate.split('-').map(Number);
  for (let k = 0; k < days * 24; k++) {
    const t = new Date(Date.UTC(y, m - 1, d, k));
    out.push(`${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:00`);
  }
  return out;
}

function isoDays(startDate, days) {
  return isoHours(startDate, days).filter((t) => t.endsWith('T00:00')).map((t) => t.slice(0, 10));
}

// nowIso: ora "attuale" del luogo, es. '2026-12-13T10:15'
export function makeForecast({ nowIso = '2026-12-13T10:15', days = 11 } = {}) {
  const today = nowIso.slice(0, 10);
  const [y, m, d] = today.split('-').map(Number);
  const yd = new Date(Date.UTC(y, m - 1, d - 1));
  const start = `${yd.getUTCFullYear()}-${pad(yd.getUTCMonth() + 1)}-${pad(yd.getUTCDate())}`;
  const time = isoHours(start, days);
  const n = time.length;
  const nowIdx = time.indexOf(nowIso.slice(0, 13) + ':00');

  const H = {}; const put = (k, f) => { H[k] = time.map((t, i) => f(i, Number(t.slice(11, 13)))); };
  put('temperature_2m', (i, hh) => +(8 + 5 * Math.sin(((hh - 9) / 24) * 2 * Math.PI) + (i / n) * 3 - (i > nowIdx + 20 && i < nowIdx + 40 ? 3 : 0)).toFixed(1));
  put('dew_point_2m', (i) => +(H.temperature_2m[i] - 3 - 2 * Math.cos(i / 9)).toFixed(1));
  put('relative_humidity_2m', (i) => Math.round(100 * Math.exp((17.6 * H.dew_point_2m[i]) / (243 + H.dew_point_2m[i]) - (17.6 * H.temperature_2m[i]) / (243 + H.temperature_2m[i]))));
  put('apparent_temperature', (i) => +(H.temperature_2m[i] - 2.5).toFixed(1));
  const rainy = (i) => i >= nowIdx + 4 && i <= nowIdx + 11;
  const stormy = (i) => i >= nowIdx + 30 && i <= nowIdx + 34;
  put('precipitation', (i) => (rainy(i) ? +(0.4 + 1.8 * Math.sin(((i - nowIdx - 4) / 7) * Math.PI)).toFixed(1) : stormy(i) ? 6.5 : 0));
  put('rain', (i) => H.precipitation[i]);
  put('showers', () => 0);
  put('snowfall', () => 0);
  put('snow_depth', () => 0);
  put('precipitation_probability', (i) => (rainy(i) ? 75 : stormy(i) ? 60 : i % 7 === 0 ? 15 : 5));
  put('weather_code', (i, hh) => (rainy(i) ? 63 : stormy(i) ? 95 : hh < 8 ? 45 : i % 5 === 0 ? 3 : 2));
  put('is_day', (i, hh) => (hh >= 7 && hh < 17 ? 1 : 0));
  put('pressure_msl', (i) => +(1018 - 9 * Math.sin((i - nowIdx + 6) / 16) - (stormy(i) ? 4 : 0)).toFixed(1));
  put('cloud_cover_low', (i) => (rainy(i) ? 90 : Math.round(30 + 30 * Math.sin(i / 5))));
  put('cloud_cover_mid', (i) => (rainy(i) ? 80 : Math.round(20 + 20 * Math.cos(i / 7))));
  put('cloud_cover_high', (i) => Math.round(Math.max(0, 50 * Math.sin(i / 11))));
  put('cloud_cover', (i) => Math.max(H.cloud_cover_low[i], H.cloud_cover_mid[i], H.cloud_cover_high[i]));
  put('visibility', (i, hh) => (hh < 8 ? 800 : 24000));
  put('wind_speed_10m', (i) => +(10 + 8 * Math.sin(i / 6) + (i > nowIdx + 24 && i < nowIdx + 36 ? 38 : 0)).toFixed(1));
  put('wind_gusts_10m', (i) => +(H.wind_speed_10m[i] * 1.7).toFixed(1));
  put('wind_speed_80m', (i) => +(H.wind_speed_10m[i] * 1.35).toFixed(1));
  put('wind_speed_120m', (i) => +(H.wind_speed_10m[i] * 1.5).toFixed(1));
  put('wind_speed_180m', (i) => +(H.wind_speed_10m[i] * 1.65).toFixed(1));
  put('wind_direction_10m', (i) => Math.round((200 + i * 4) % 360));
  put('uv_index', (i, hh) => (hh >= 9 && hh <= 15 ? +(2.4 * Math.sin(((hh - 8) / 8) * Math.PI)).toFixed(2) : 0));
  put('cape', (i) => (stormy(i) ? 1600 : Math.round(Math.max(0, 120 * Math.sin(i / 8)))));
  put('lifted_index', (i) => (stormy(i) ? -4.2 : +(3 + 2 * Math.cos(i / 10)).toFixed(1)));
  put('convective_inhibition', (i) => Math.round(20 + 10 * Math.sin(i / 4)));
  put('freezing_level_height', (i) => Math.round(1900 + 400 * Math.sin(i / 20)));
  put('boundary_layer_height', (i, hh) => (hh >= 10 && hh <= 16 ? 900 : 250));
  put('shortwave_radiation', (i, hh) => (H.is_day[i] ? Math.round(300 * Math.sin(((hh - 7) / 10) * Math.PI)) : 0));
  put('et0_fao_evapotranspiration', (i) => (H.is_day[i] ? 0.08 : 0.01));
  put('temperature_850hPa', (i) => +(1 + 3 * Math.sin(i / 18)).toFixed(1));
  put('geopotential_height_500hPa', (i) => Math.round(5560 + 60 * Math.sin(i / 30)));
  put('sunshine_duration', (i) => (H.is_day[i] && !rainy(i) ? 2400 : 0));

  const dayList = isoDays(start, days);
  const D = { time: dayList };
  const byDay = (k, agg) => dayList.map((day) => agg(time.map((t, i) => (t.startsWith(day) ? H[k][i] : null)).filter((v) => v != null)));
  const sum = (a) => +a.reduce((x, y) => x + y, 0).toFixed(1);
  D.weather_code = dayList.map((day) => Math.max(...time.map((t, i) => (t.startsWith(day) ? H.weather_code[i] : 0)).filter((c) => c !== 45)));
  D.temperature_2m_max = byDay('temperature_2m', (a) => Math.max(...a));
  D.temperature_2m_min = byDay('temperature_2m', (a) => Math.min(...a));
  D.apparent_temperature_max = byDay('apparent_temperature', (a) => Math.max(...a));
  D.apparent_temperature_min = byDay('apparent_temperature', (a) => Math.min(...a));
  D.sunrise = dayList.map((day) => `${day}T07:31`);
  D.sunset = dayList.map((day) => `${day}T16:42`);
  D.daylight_duration = dayList.map((_, k) => 33060 - k * 30);
  D.sunshine_duration = byDay('sunshine_duration', sum);
  D.uv_index_max = byDay('uv_index', (a) => Math.max(...a));
  D.precipitation_sum = byDay('precipitation', sum);
  D.snowfall_sum = dayList.map(() => 0);
  D.precipitation_hours = byDay('precipitation', (a) => a.filter((v) => v > 0).length);
  D.precipitation_probability_max = byDay('precipitation_probability', (a) => Math.max(...a));
  D.wind_speed_10m_max = byDay('wind_speed_10m', (a) => Math.max(...a));
  D.wind_gusts_10m_max = byDay('wind_gusts_10m', (a) => Math.max(...a));
  D.wind_direction_10m_dominant = byDay('wind_direction_10m', (a) => a[12] ?? a[0]);
  D.shortwave_radiation_sum = dayList.map(() => 4.2);
  D.et0_fao_evapotranspiration = byDay('et0_fao_evapotranspiration', sum);

  const C = { time: nowIso, interval: 900 };
  for (const k of ['temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation', 'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'dew_point_2m', 'visibility', 'uv_index']) C[k] = H[k][nowIdx];

  // pioggia ogni 15 minuti
  const m15 = [];
  for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) m15.push(time[i].slice(0, 14) + pad(q * 15));
  const minutely = { time: m15, precipitation: m15.map((_, k) => +(H.precipitation[Math.floor(k / 4)] / 4).toFixed(2)) };

  return {
    latitude: 45.46, longitude: 9.18, elevation: 120, timezone: 'Europe/Rome', utc_offset_seconds: 3600,
    current: C, hourly: { time, ...H }, daily: D, minutely_15: minutely,
  };
}

export function makeAirQuality({ nowIso = '2026-12-13T10:15' } = {}) {
  const fc = makeForecast({ nowIso, days: 4 });
  const time = fc.hourly.time;
  const f = (g) => time.map((_, i) => g(i));
  return {
    current: { time: nowIso, european_aqi: 47, pm10: 31.2, pm2_5: 22.4, nitrogen_dioxide: 28.1, ozone: 41, sulphur_dioxide: 2.1 },
    hourly: {
      time,
      european_aqi: f((i) => 40 + (i % 12)), pm2_5: f(() => 20), pm10: f(() => 30), ozone: f(() => 40), nitrogen_dioxide: f(() => 25),
      grass_pollen: f(() => 0), birch_pollen: f(() => 0), alder_pollen: f((i) => (i % 24) + 4), olive_pollen: f(() => 0),
      ragweed_pollen: f(() => 0), mugwort_pollen: f(() => 0),
    },
  };
}

export function makeModels({ nowIso = '2026-12-13T10:15' } = {}) {
  const fc = makeForecast({ nowIso, days: 8 });
  const { time } = fc.hourly;
  const ids = ['ecmwf_ifs025', 'icon_seamless', 'gfs_seamless', 'meteofrance_seamless', 'italia_meteo_arpae_icon_2i'];
  const hourly = { time };
  ids.forEach((id, k) => {
    const drift = (i) => (i / time.length) * (k - 2) * 2.2;
    hourly[`temperature_2m_${id}`] = fc.hourly.temperature_2m.map((v, i) => +(v + drift(i) + Math.sin(i / 5 + k) * 0.6).toFixed(1));
    hourly[`precipitation_${id}`] = fc.hourly.precipitation.map((v, i) => +(v * (0.6 + 0.2 * k) + (k === 2 && i % 29 === 0 ? 1.2 : 0)).toFixed(1));
    hourly[`wind_gusts_10m_${id}`] = fc.hourly.wind_gusts_10m.map((v, i) => +(v * (0.85 + 0.07 * k)).toFixed(1));
    // ICON-2I ha un orizzonte più corto (~72 h)
    if (id === 'italia_meteo_arpae_icon_2i') for (const v of ['temperature_2m', 'precipitation', 'wind_gusts_10m']) hourly[`${v}_${id}`] = hourly[`${v}_${id}`].map((x, i) => (i < 24 + 10 + 72 ? x : null));
  });
  return { hourly };
}
