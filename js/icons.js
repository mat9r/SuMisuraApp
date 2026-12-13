// Icone a tratto (24×24). Il sole usa --sun, le gocce --rain, il resto currentColor.

const SUN = '<circle cx="12" cy="12" r="4.2" class="i-sun"/><g class="i-sun-ray"><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g>';
const MOON = '<path class="i-moon" d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z"/>';
const CLOUD = (y = 0) => `<path class="i-cloud" transform="translate(0 ${y})" d="M7.2 18.5h10a3.8 3.8 0 0 0 .4-7.6 5.6 5.6 0 0 0-10.8 1.1A3.3 3.3 0 0 0 7.2 18.5z"/>`;
const SMALL_SUN = '<g transform="translate(-2.5 -3) scale(.62)"><circle cx="12" cy="12" r="4.2" class="i-sun"/><path class="i-sun-ray" d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4l1.4-1.4M17 7l1.4-1.4"/></g>';
const SMALL_MOON = '<g transform="translate(-1.5 -2.5) scale(.6)"><path class="i-moon" d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z"/></g>';
const DROPS = '<path class="i-rain" d="M8.5 20l-1 2.2M12.5 20l-1 2.2M16.5 20l-1 2.2"/>';
const DRIZZLE = '<path class="i-rain" d="M9 20.6v.6M12.5 20.6v.6M16 20.6v.6"/>';
const FLAKES = '<g class="i-snow"><path d="M8.5 20.2v2.4M7.3 21.4h2.4M15.5 20.2v2.4M14.3 21.4h2.4M12 21v2.2M10.9 22.1h2.2"/></g>';
const BOLT = '<path class="i-bolt" d="M12.8 15.5l-2.3 3.6h2.6l-1.6 3.4"/>';

const WEATHER = {
  clear: (night) => (night ? MOON : SUN),
  partly: (night) => (night ? SMALL_MOON : SMALL_SUN) + CLOUD(1.5),
  cloud: () => CLOUD(0),
  fog: () => '<path d="M4 9.5h16M6 13h12M4 16.5h16M7 20h10"/>',
  drizzle: () => CLOUD(-2.5) + DRIZZLE,
  rain: () => CLOUD(-2.5) + DROPS,
  showers: (night) => (night ? SMALL_MOON : SMALL_SUN) + CLOUD(-1) + DROPS,
  sleet: () => CLOUD(-2.5) + '<path class="i-rain" d="M8.5 20l-1 2.2"/><path class="i-snow" d="M12 20.3v2.3M10.85 21.45h2.3"/><path class="i-rain" d="M16.5 20l-1 2.2"/>',
  snow: () => CLOUD(-2.5) + FLAKES,
  thunder: () => CLOUD(-2.5) + BOLT,
};

const UI = {
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.5a2 2 0 0 1-4 0"/><path d="M12 3v-.5"/>',
  coat: '<path d="M9 3l3 3 3-3 4.5 2.5L18 10l-1.5-.6V21h-9V9.4L6 10 4.5 5.5z"/><path d="M12 6v15"/>',
  heat: '<path d="M10 13.5V5a2 2 0 0 1 4 0v8.5a4 4 0 1 1-4 0z"/><path d="M12 10v6"/><path d="M18 5h2M18 8.5h2"/>',
  sun: SUN,
  wind: '<path d="M3 8.5h11a2.8 2.8 0 1 0-2.8-2.8"/><path d="M3 12.5h15a3 3 0 1 1-3 3"/><path d="M3 16.5h7"/>',
  ice: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6"/><path d="M9.5 3.8L12 6.3l2.5-2.5M9.5 20.2l2.5-2.5 2.5 2.5"/>',
  snow: FLAKES.replace('i-snow', 'i-snow-big'),
  pollen: '<circle cx="12" cy="12" r="2.4"/><circle cx="12" cy="5.5" r="2.2"/><circle cx="12" cy="18.5" r="2.2"/><circle cx="5.5" cy="12" r="2.2"/><circle cx="18.5" cy="12" r="2.2"/>',
  mask: '<path d="M4 9c3-1 5-2 8-2s5 1 8 2v4c0 3-4 6-8 6s-8-3-8-6z"/><path d="M8 11.5h8M8.5 14.5h7"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16.3 9.4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/>',
  locate: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="8"/><path d="M12 1.5V4M12 20v2.5M1.5 12H4M20 12h2.5"/>',
  star: '<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  alert: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sunrise: '<path d="M4 18h16M7.5 18a4.5 4.5 0 0 1 9 0"/><path d="M12 4v6M9.5 6.5L12 4l2.5 2.5"/>',
  sunset: '<path d="M4 18h16M7.5 18a4.5 4.5 0 0 1 9 0"/><path d="M12 4v6M9.5 7.5L12 10l2.5-2.5"/>',
  drop: '<path d="M12 3.5s6 6.6 6 10.8a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5z"/>',
  gauge: '<path d="M4.2 17a8.5 8.5 0 1 1 15.6 0"/><path d="M12 13l3.5-4"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};

function svg(inner, cls = '', label = '') {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${inner}</svg>`;
}

export function weatherIcon(name, { night = false, cls = '', label = '' } = {}) {
  const f = WEATHER[name] || WEATHER.cloud;
  return svg(f(night), `wx ${cls}`, label);
}

export function uiIcon(name, cls = '') {
  return svg(UI[name] || '', cls);
}

// Freccia del vento: punta verso dove il vento VA (direzione di provenienza + 180°).
export function windArrow(deg, size = 18) {
  if (deg == null) return '';
  return `<svg class="wind-arrow" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${deg + 180}deg)"><path d="M12 3l5 15-5-3.5L7 18z" fill="currentColor"/></svg>`;
}
