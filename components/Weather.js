'use client';

// Weather shown with an outfit or a packing list. Temperatures arrive in °F from the server.

const dayName = (iso, long) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', long ? { weekday: 'long', month: 'short', day: 'numeric' } : { weekday: 'short' });
const hourName = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);

export function WeatherIcon({ kind, size = 34 }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
  const cloud = <path {...s} d="M7 18h10.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7.3 10 4 4 0 0 0 7 18z" />;
  return (
    <svg className={`wxIcon wx-${kind}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {kind === 'sun' && (
        <>
          <circle {...s} cx="12" cy="12" r="4.2" />
          <path {...s} d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </>
      )}
      {kind === 'partly' && (
        <>
          <path {...s} d="M8.5 4.2v1.4M3.7 9H5M5.1 5.6l1 1M12 5.6l-1 1" />
          <path {...s} d="M5.6 11.3A3.5 3.5 0 0 1 11.5 8" />
          <path {...s} d="M8 19h9.5a3 3 0 0 0 .3-6A4.8 4.8 0 0 0 8.6 12 3.5 3.5 0 0 0 8 19z" />
        </>
      )}
      {kind === 'cloud' && cloud}
      {kind === 'fog' && <path {...s} d="M4 9h16M3 13h18M5 17h14" />}
      {kind === 'rain' && (
        <>
          <path {...s} d="M7 15h10.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7.3 7 4 4 0 0 0 7 15z" />
          <path {...s} d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5" />
        </>
      )}
      {kind === 'snow' && (
        <>
          <path {...s} d="M7 14h10.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7.3 6 4 4 0 0 0 7 14z" />
          <path {...s} d="M8 18h.01M12 20h.01M16 18h.01M10 21.5h.01M14 21.5h.01" strokeWidth="2.6" />
        </>
      )}
      {kind === 'storm' && (
        <>
          <path {...s} d="M7 14h10.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7.3 6 4 4 0 0 0 7 14z" />
          <path {...s} d="M12.5 14l-2 3.5h3l-2 4" />
        </>
      )}
    </svg>
  );
}

// One day (Dress me). Falls back to a short note when there's no forecast.
export function WeatherCard({ w }) {
  if (!w) return null;
  if (w.tooFar || w.unavailable) {
    return (
      <div className="wxCard muted">
        <p className="wxPlace">{w.place}</p>
        <p className="wxNote">{w.tooFar ? 'Too far out for a forecast yet, so these are picked for the season.' : 'Couldn’t get the forecast right now.'}</p>
      </div>
    );
  }
  const d = w.days?.[0];
  if (!d) return null;
  const now = w.at;
  return (
    <div className={`wxCard wxk-${(now || d).kind}`}>
      <WeatherIcon kind={(now || d).kind} size={44} />
      <div className="wxMain">
        <p className="wxPlace">{w.place} · {dayName(d.date, true)}{now ? ` · ${hourName(now.hour)}` : ''}</p>
        <p className="wxTemp">
          <strong>{now ? now.temp : d.high}°</strong>
          <span>{(now || d).label}</span>
        </p>
        <p className="wxMeta">
          High {d.high}° · Low {d.low}°
          {(now?.rain ?? d.rain) != null ? ` · ${now?.rain ?? d.rain}% rain` : ''}
          {d.wind != null && d.wind >= 18 ? ` · Windy` : ''}
        </p>
      </div>
    </div>
  );
}

// Several days (packing list).
export function WeatherStrip({ w }) {
  if (!w) return null;
  if (w.tooFar || w.unavailable || !w.days?.length) return <WeatherCard w={w} />;
  return (
    <div className="wxStrip" aria-label={`Weather in ${w.place}`}>
      <p className="wxPlace">{w.place}</p>
      <div className="wxDays">
        {w.days.map((d) => (
          <div key={d.date} className="wxDay">
            <span className="wxDayName">{dayName(d.date)}</span>
            <WeatherIcon kind={d.kind} size={28} />
            <span className="wxHi">{d.high}°</span>
            <span className="wxLo">{d.low}°</span>
            {d.rain != null && d.rain >= 30 && <span className="wxRain">{d.rain}%</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

// Location only if the person already allowed it; never pops a prompt by itself.
export async function knownCoords() {
  try {
    if (!navigator.geolocation || !navigator.permissions) return null;
    const p = await navigator.permissions.query({ name: 'geolocation' });
    if (p.state !== 'granted') return null;
    return await askCoords();
  } catch {
    return null;
  }
}

// Asks for location (shows the browser prompt).
export function askCoords() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: Math.round(pos.coords.latitude * 100) / 100, lon: Math.round(pos.coords.longitude * 100) / 100 }),
      () => resolve(null),
      { timeout: 6000, maximumAge: 30 * 60 * 1000 }
    );
  });
}
