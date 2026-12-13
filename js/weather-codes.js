// Codici WMO 4677 (sottoinsieme usato dai modelli numerici).
// icon: nome dell'icona in icons.js; sky: famiglia per la tinta del cielo.

const CODES = {
  0: { text: 'Sereno', icon: 'clear', sky: 'clear' },
  1: { text: 'Prevalentemente sereno', icon: 'clear', sky: 'clear' },
  2: { text: 'Parzialmente nuvoloso', icon: 'partly', sky: 'partly' },
  3: { text: 'Coperto', icon: 'cloud', sky: 'overcast' },
  45: { text: 'Nebbia', icon: 'fog', sky: 'fog' },
  48: { text: 'Nebbia con brina', icon: 'fog', sky: 'fog' },
  51: { text: 'Pioviggine debole', icon: 'drizzle', sky: 'rain' },
  53: { text: 'Pioviggine', icon: 'drizzle', sky: 'rain' },
  55: { text: 'Pioviggine intensa', icon: 'drizzle', sky: 'rain' },
  56: { text: 'Pioviggine che gela', icon: 'sleet', sky: 'rain' },
  57: { text: 'Pioviggine che gela intensa', icon: 'sleet', sky: 'rain' },
  61: { text: 'Pioggia debole', icon: 'rain', sky: 'rain' },
  63: { text: 'Pioggia', icon: 'rain', sky: 'rain' },
  65: { text: 'Pioggia forte', icon: 'rain', sky: 'rain' },
  66: { text: 'Pioggia che gela', icon: 'sleet', sky: 'rain' },
  67: { text: 'Pioggia che gela forte', icon: 'sleet', sky: 'rain' },
  71: { text: 'Neve debole', icon: 'snow', sky: 'snow' },
  73: { text: 'Neve', icon: 'snow', sky: 'snow' },
  75: { text: 'Neve forte', icon: 'snow', sky: 'snow' },
  77: { text: 'Granuli di neve', icon: 'snow', sky: 'snow' },
  80: { text: 'Rovesci deboli', icon: 'showers', sky: 'rain' },
  81: { text: 'Rovesci', icon: 'showers', sky: 'rain' },
  82: { text: 'Rovesci violenti', icon: 'showers', sky: 'storm' },
  85: { text: 'Rovesci di neve', icon: 'snow', sky: 'snow' },
  86: { text: 'Forti rovesci di neve', icon: 'snow', sky: 'snow' },
  95: { text: 'Temporale', icon: 'thunder', sky: 'storm' },
  96: { text: 'Temporale con grandine', icon: 'thunder', sky: 'storm' },
  99: { text: 'Temporale con grandine forte', icon: 'thunder', sky: 'storm' },
};

export function describe(code) {
  return CODES[code] || { text: 'Dato non disponibile', icon: 'cloud', sky: 'overcast' };
}

export const isWet = (code) => code >= 51 && code !== 45 && code !== 48;
export const isSnow = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;
export const isStorm = (code) => code >= 95;
