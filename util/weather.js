// milestone 3: the weather at a property from Open-Meteo (https://open-meteo.com), a free forecast API with no key
// it's the app's one outside API besides my own backend, so it gets its own small module here instead of going
// through util/api.js (no token, no refresh, a different host). The demo never calls this, it uses demoWeather
// every failure becomes a WeatherError with a plain message the card can show next to Retry

export const weather_base_url = 'https://api.open-meteo.com/v1/forecast';
// Open-Meteo asks apps to credit them with a link, the card's "Weather by Open-Meteo" opens this
export const weather_credit_url = 'https://open-meteo.com/';
// a forecast that takes longer than this is treated as down, so the card never spins forever
export const weather_timeout_ms = 8000;

// one kind of error for everything that can go wrong, with a code the tests and the card can tell apart
export class WeatherError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'WeatherError';
    this.code = code;
  }
}

// I build the url in one place so the request and the tests always agree on the exact query
export function weatherUrl(latitude, longitude) {
  const query = [
    'latitude=' + encodeURIComponent(latitude),
    'longitude=' + encodeURIComponent(longitude),
    'current=temperature_2m,weather_code,wind_speed_10m',
    'daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    'temperature_unit=fahrenheit',
    'wind_speed_unit=mph',
    'timezone=auto',
    'forecast_days=5',
  ];
  return weather_base_url + '?' + query.join('&');
}

// the WMO weather codes Open-Meteo sends, grouped into the words and outline icons the card shows
const weather_codes = [
  { codes: [0], label: 'Clear', icon: 'sunny-outline' },
  { codes: [1, 2], label: 'Partly cloudy', icon: 'partly-sunny-outline' },
  { codes: [3], label: 'Overcast', icon: 'cloudy-outline' },
  { codes: [45, 48], label: 'Fog', icon: 'cloud-outline' },
  { codes: [51, 53, 55, 56, 57], label: 'Drizzle', icon: 'water-outline' },
  { codes: [61, 63, 65, 66, 67, 80, 81, 82], label: 'Rain', icon: 'rainy-outline' },
  { codes: [71, 73, 75, 77, 85, 86], label: 'Snow', icon: 'snow-outline' },
  { codes: [95, 96, 99], label: 'Thunderstorms', icon: 'thunderstorm-outline' },
];

// a WMO code to { label, icon }, and a plain fallback for a code I don't know so the card never shows nothing
export function describeWeatherCode(code) {
  const match = weather_codes.find((group) => group.codes.includes(Number(code)));
  return match
    ? { label: match.label, icon: match.icon }
    : { label: 'Unknown', icon: 'help-circle-outline' };
}

// a whole number for the screen, or null when Open-Meteo left the value out
function roundOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
}

// Open-Meteo's answer to { current, days } in the app's own plain shape, so the card never reads the raw arrays
// throws a WeatherError when the body isn't the shape I asked for, instead of drawing half a card
export function normalizeWeather(raw) {
  const current = raw && raw.current;
  const daily = raw && raw.daily;
  if (
    !current ||
    typeof current.temperature_2m !== 'number' ||
    !daily ||
    !Array.isArray(daily.time) ||
    !Array.isArray(daily.weather_code)
  ) {
    throw new WeatherError('BAD_RESPONSE', "The forecast came back in a shape I couldn't read.");
  }
  const days = daily.time.map((date, index) => ({
    date: date,
    ...describeWeatherCode(daily.weather_code[index]),
    high: roundOrNull(daily.temperature_2m_max && daily.temperature_2m_max[index]),
    low: roundOrNull(daily.temperature_2m_min && daily.temperature_2m_min[index]),
    rain_chance: roundOrNull(
      daily.precipitation_probability_max && daily.precipitation_probability_max[index],
    ),
  }));
  return {
    current: {
      temperature: roundOrNull(current.temperature_2m),
      wind_mph: roundOrNull(current.wind_speed_10m),
      ...describeWeatherCode(current.weather_code),
    },
    days: days,
  };
}

// GET the forecast for one spot, with an 8 second limit, and hand back the normalized { current, days }
// I check response.ok myself because fetch only throws when the network is down, not on a 500
export async function fetchWeather(latitude, longitude) {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    throw new WeatherError('NO_LOCATION', 'This property has no location yet.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), weather_timeout_ms);
  let response;
  try {
    response = await fetch(weatherUrl(latitude, longitude), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted || (error && error.name === 'AbortError')) {
      throw new WeatherError('TIMEOUT', 'The forecast took too long to load. Try again.');
    }
    throw new WeatherError('NETWORK_ERROR', "Couldn't reach the forecast. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    throw new WeatherError(
      'HTTP_ERROR',
      'The forecast service had a problem (' + response.status + '). Try again later.',
    );
  }
  let raw;
  try {
    raw = await response.json();
  } catch {
    throw new WeatherError('BAD_RESPONSE', "The forecast came back in a shape I couldn't read.");
  }
  return normalizeWeather(raw);
}

// the demo's weather: the same five days every time, dated from today, so the demo stays offline and the
// card looks the same in every recording
export function demoWeather(today) {
  const start = today ? new Date(today) : new Date();
  const pattern = [
    { code: 1, high: 68, low: 51, rain: 10 },
    { code: 3, high: 64, low: 49, rain: 20 },
    { code: 61, high: 59, low: 47, rain: 70 },
    { code: 0, high: 66, low: 45, rain: 0 },
    { code: 2, high: 70, low: 52, rain: 10 },
  ];
  const days = pattern.map((day, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const text =
      date.getFullYear() +
      '-' +
      String(date.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(date.getDate()).padStart(2, '0');
    return {
      date: text,
      ...describeWeatherCode(day.code),
      high: day.high,
      low: day.low,
      rain_chance: day.rain,
    };
  });
  return {
    current: { temperature: 62, wind_mph: 8, ...describeWeatherCode(1) },
    days: days,
  };
}
