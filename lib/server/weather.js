// Weather for the place and day someone is headed to.
// Claude reads the request for a place and dates; Open-Meteo (free, no key) gives the forecast.
import { askClaude, lastJson } from './ai';

const GEO = process.env.WEATHER_GEO_URL || 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = process.env.WEATHER_FORECAST_URL || 'https://api.open-meteo.com/v1/forecast';
const MAX_AHEAD_DAYS = 15; // Open-Meteo forecasts about 16 days out

// What each weather code means, plus which little icon to draw.
const CODES = [
  [[0], 'Clear', 'sun'],
  [[1], 'Mostly sunny', 'sun'],
  [[2], 'Partly cloudy', 'partly'],
  [[3], 'Cloudy', 'cloud'],
  [[45, 48], 'Foggy', 'fog'],
  [[51, 53, 55, 56, 57], 'Drizzle', 'rain'],
  [[61, 63, 80, 81], 'Rain', 'rain'],
  [[65, 82], 'Heavy rain', 'rain'],
  [[66, 67], 'Freezing rain', 'rain'],
  [[71, 73, 77, 85], 'Snow', 'snow'],
  [[75, 86], 'Heavy snow', 'snow'],
  [[95, 96, 99], 'Thunderstorms', 'storm'],
];
export function describe(code) {
  for (const [list, label, kind] of CODES) if (list.includes(code)) return { label, kind };
  return { label: 'Mixed', kind: 'partly' };
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayDiff = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);

// Reads "dinner at The Tavern in State College Friday night" into a place and dates.
// `trip` asks for a start and end date (packing lists); otherwise a single day and hour.
export async function readWhereWhen(ask, today, { trip = false, image = null } = {}) {
  const prompt = `Today is ${today} (${new Date(`${today}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}).
Someone typed this about where they're going: """${ask || '(nothing typed)'}"""${image ? '\nThey also attached a screenshot (an invite, flyer, post or message): use the place, date and time in it.' : ''}
Work out the town or city they'll be in and when. If they named a venue but not its town, give the town it is most likely in, or leave city empty if you can't tell.
${trip ? 'This is a trip: give the first and last day. If they gave a length but no dates, start tomorrow. If they gave nothing, assume 3 days starting tomorrow.' : 'If they gave no day, assume today. Give the hour (0-23) if they said a time of day (night = 19, morning = 9, afternoon = 14, lunch = 12, dinner = 19), else null.'}
Reply with ONLY JSON: {"city":"town name only, or empty","region":"state or region, or empty","country":"2-letter country code, or empty","start":"YYYY-MM-DD","end":"YYYY-MM-DD","hour":null}`;
  try {
    const data = await askClaude({ content: image ? [image, { type: 'text', text: prompt }] : prompt, maxTokens: 200, model: process.env.ANTHROPIC_PARSE_MODEL || 'claude-haiku-5-5' });
    const j = lastJson(data);
    let start = isDate(j.start) ? j.start : today;
    let end = isDate(j.end) ? j.end : start;
    if (dayDiff(start, end) < 0) end = start;
    if (dayDiff(start, end) > 13) end = addDays(start, 13);
    const hour = Number.isInteger(j.hour) && j.hour >= 0 && j.hour <= 23 ? j.hour : null;
    return {
      city: String(j.city || '').slice(0, 60).trim(),
      region: String(j.region || '').slice(0, 60).trim(),
      country: String(j.country || '').slice(0, 2).toUpperCase(),
      start,
      end,
      hour,
    };
  } catch (e) {
    console.error('[weather] could not read place/date', String(e?.message || e).slice(0, 200));
    return { city: '', region: '', country: '', start: today, end: today, hour: null };
  }
}

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

async function findPlace({ city, region, country }) {
  const data = await getJson(`${GEO}?name=${encodeURIComponent(city)}&count=10&language=en&format=json`);
  const list = data.results || [];
  if (!list.length) return null;
  const r = region.toLowerCase();
  const best =
    list.find((p) => (!country || p.country_code === country) && r && (p.admin1 || '').toLowerCase() === r) ||
    list.find((p) => (!country || p.country_code === country) && r && (p.admin1 || '').toLowerCase().includes(r)) ||
    list.find((p) => !country || p.country_code === country) ||
    list[0];
  const label = [best.name, best.country_code === 'US' ? best.admin1 : best.country].filter(Boolean).join(', ');
  return { lat: best.latitude, lon: best.longitude, label };
}

// Returns null when there's no place to look up, or {place, tooFar} / {place, days[], at} with temps in °F.
export async function weatherFor(where, coords) {
  const today = new Date().toISOString().slice(0, 10);
  let place = null;
  try {
    if (where.city) place = await findPlace(where);
    if (!place && coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)) {
      place = { lat: coords.lat, lon: coords.lon, label: 'Near you' };
    }
    if (!place) return null;
    if (dayDiff(today, where.start) > MAX_AHEAD_DAYS) return { place: place.label, start: where.start, end: where.end, tooFar: true };
    const start = dayDiff(today, where.start) < 0 ? today : where.start;
    let end = where.end;
    if (dayDiff(today, end) > MAX_AHEAD_DAYS) end = addDays(today, MAX_AHEAD_DAYS);
    if (dayDiff(start, end) < 0) end = start;

    const q = new URLSearchParams({
      latitude: String(place.lat),
      longitude: String(place.lon),
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
      hourly: 'temperature_2m,precipitation_probability,weather_code',
      temperature_unit: 'fahrenheit',
      wind_speed_unit: 'mph',
      timezone: 'auto',
      start_date: start,
      end_date: end,
    });
    const f = await getJson(`${FORECAST}?${q}`);
    const d = f.daily || {};
    const days = (d.time || []).map((date, n) => ({
      date,
      high: Math.round(d.temperature_2m_max[n]),
      low: Math.round(d.temperature_2m_min[n]),
      rain: d.precipitation_probability_max?.[n] ?? null,
      wind: d.wind_speed_10m_max?.[n] != null ? Math.round(d.wind_speed_10m_max[n]) : null,
      ...describe(d.weather_code[n]),
    }));
    let at = null;
    if (where.hour != null && f.hourly?.time) {
      const key = `${start}T${String(where.hour).padStart(2, '0')}:00`;
      const n = f.hourly.time.indexOf(key);
      if (n !== -1) {
        at = {
          hour: where.hour,
          temp: Math.round(f.hourly.temperature_2m[n]),
          rain: f.hourly.precipitation_probability?.[n] ?? null,
          ...describe(f.hourly.weather_code[n]),
        };
      }
    }
    return { place: place.label, start, end, days, at };
  } catch (e) {
    console.error('[weather] forecast failed', String(e?.message || e).slice(0, 200));
    return place ? { place: place.label, unavailable: true } : null;
  }
}

// One plain line for the stylist prompt.
export function weatherLine(w) {
  if (!w) return 'Weather: unknown (no place given). Dress for the season.';
  if (w.unavailable) return `Weather in ${w.place}: forecast unavailable right now. Dress for the season.`;
  if (w.tooFar) return `Weather in ${w.place}: too far ahead for a forecast. Dress for typical weather there in that season.`;
  const days = w.days.map((d) => `${d.date}: ${d.label}, high ${d.high}°F, low ${d.low}°F${d.rain != null ? `, ${d.rain}% chance of rain` : ''}${d.wind != null && d.wind >= 18 ? `, windy (${d.wind} mph)` : ''}`);
  const at = w.at ? ` At ${w.at.hour}:00 it will be about ${w.at.temp}°F and ${w.at.label.toLowerCase()}${w.at.rain != null ? ` (${w.at.rain}% rain)` : ''}.` : '';
  return `Weather forecast for ${w.place}: ${days.join('; ')}.${at}`;
}
