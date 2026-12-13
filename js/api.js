// Accesso ai dati: Open-Meteo (previsioni, qualità dell'aria, geocodifica),
// gratuito e senza chiave per uso non commerciale. https://open-meteo.com

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

export const HOURLY_VARS = [
  'temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature',
  'precipitation_probability', 'precipitation', 'rain', 'showers', 'snowfall', 'snow_depth',
  'weather_code', 'pressure_msl', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid',
  'cloud_cover_high', 'visibility', 'wind_speed_10m', 'wind_speed_80m', 'wind_speed_120m',
  'wind_speed_180m', 'wind_direction_10m', 'wind_gusts_10m', 'uv_index', 'is_day',
  'cape', 'lifted_index', 'convective_inhibition', 'freezing_level_height',
  'boundary_layer_height', 'shortwave_radiation', 'et0_fao_evapotranspiration',
  'temperature_850hPa', 'geopotential_height_500hPa', 'sunshine_duration',
];

export const DAILY_VARS = [
  'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'apparent_temperature_max',
  'apparent_temperature_min', 'sunrise', 'sunset', 'daylight_duration', 'sunshine_duration',
  'uv_index_max', 'precipitation_sum', 'snowfall_sum', 'precipitation_hours',
  'precipitation_probability_max', 'wind_speed_10m_max', 'wind_gusts_10m_max',
  'wind_direction_10m_dominant', 'shortwave_radiation_sum', 'et0_fao_evapotranspiration',
];

export const CURRENT_VARS = [
  'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation',
  'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m',
  'wind_gusts_10m', 'dew_point_2m', 'visibility', 'uv_index',
];

// Modelli per il confronto. ICON-2I (ItaliaMeteo/ARPAE) copre solo l'area italiana.
export const MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS', note: 'Centro europeo, 25 km' },
  { id: 'icon_seamless', name: 'DWD ICON', note: 'Servizio tedesco, 2–11 km' },
  { id: 'gfs_seamless', name: 'NOAA GFS', note: 'Servizio USA, 13–25 km' },
  { id: 'meteofrance_seamless', name: 'Météo-France', note: 'ARPEGE/AROME, 1–25 km' },
  { id: 'italia_meteo_arpae_icon_2i', name: 'ICON-2I', note: 'ItaliaMeteo, 2 km' },
];

function qs(params) {
  return Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`)
    .join('&');
}

async function getJSON(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    let reason = '';
    try { reason = (await res.json()).reason || ''; } catch { /* ignore */ }
    throw new Error(`Il servizio meteo ha risposto ${res.status}${reason ? `: ${reason}` : ''}`);
  }
  return res.json();
}

export function fetchForecast({ lat, lon }, signal) {
  const url = `${FORECAST}?${qs({
    latitude: lat, longitude: lon, timezone: 'auto',
    current: CURRENT_VARS, hourly: HOURLY_VARS, daily: DAILY_VARS,
    minutely_15: ['precipitation'],
    forecast_days: 10, past_days: 1,
  })}`;
  return getJSON(url, signal);
}

export function fetchModels({ lat, lon }, signal) {
  const url = `${FORECAST}?${qs({
    latitude: lat, longitude: lon, timezone: 'auto',
    hourly: ['temperature_2m', 'precipitation', 'wind_gusts_10m'],
    models: MODELS.map((m) => m.id), forecast_days: 7,
  })}`;
  return getJSON(url, signal);
}

export function fetchAirQuality({ lat, lon }, signal) {
  const url = `${AIR}?${qs({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 3, past_days: 1,
    current: ['european_aqi', 'pm10', 'pm2_5', 'nitrogen_dioxide', 'ozone', 'sulphur_dioxide'],
    hourly: ['european_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide',
      'grass_pollen', 'birch_pollen', 'alder_pollen', 'olive_pollen', 'ragweed_pollen', 'mugwort_pollen'],
  })}`;
  return getJSON(url, signal);
}

export async function searchPlaces(name, signal) {
  if (!name || name.trim().length < 2) return [];
  const data = await getJSON(`${GEO}?${qs({ name: name.trim(), count: 8, language: 'it', format: 'json' })}`, signal);
  return (data.results || []).map((r) => ({
    id: r.id, name: r.name, lat: r.latitude, lon: r.longitude, elevation: r.elevation,
    region: [r.admin1, r.country].filter(Boolean).join(', '), country: r.country_code,
  }));
}

export async function reverseGeocode(lat, lon) {
  try {
    const d = await getJSON(`${REVERSE}?${qs({ latitude: lat, longitude: lon, localityLanguage: 'it' })}`);
    const name = d.city || d.locality || d.principalSubdivision;
    return name ? { name, region: [d.principalSubdivision, d.countryName].filter(Boolean).join(', ') } : null;
  } catch {
    return null;
  }
}

// Estrae dalla risposta multi-modello le serie di una variabile per ciascun modello.
export function modelSeries(data, variable) {
  return MODELS.map((m) => {
    const values = data.hourly?.[`${variable}_${m.id}`];
    const has = Array.isArray(values) && values.some((v) => v != null);
    return { ...m, values: has ? values : null };
  }).filter((s) => s.values);
}
