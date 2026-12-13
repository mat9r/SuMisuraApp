// Preferenze locali (localStorage): modalità, unità, luoghi salvati, ultimo luogo.

import { DEFAULT_UNITS } from './format.js';

const KEY = 'sumisura-meteo:v1';

const DEFAULTS = {
  mode: 'simple', // 'simple' | 'pro'
  units: { ...DEFAULT_UNITS },
  favorites: [],
  last: null,
  theme: 'auto',
};

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULTS, ...raw, units: { ...DEFAULTS.units, ...(raw.units || {}) } };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

let state = read();

export const store = {
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* modalità privata */ }
    return state;
  },
  isFavorite(place) {
    return state.favorites.some((f) => samePlace(f, place));
  },
  toggleFavorite(place) {
    const favs = store.isFavorite(place)
      ? state.favorites.filter((f) => !samePlace(f, place))
      : [...state.favorites, pick(place)].slice(-12);
    store.set({ favorites: favs });
    return store.isFavorite(place);
  },
};

function pick({ name, region, lat, lon }) { return { name, region, lat, lon }; }

export function samePlace(a, b) {
  return a && b && Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;
}
