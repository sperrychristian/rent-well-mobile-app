import {
  fetchWeather,
  normalizeWeather,
  describeWeatherCode,
  demoWeather,
  weatherUrl,
  weather_timeout_ms,
} from './weather';

// util/weather.js with fetch mocked: the exact Open-Meteo query, the normalized shape, and every way it fails
// (HTTP error, timeout, no network, a body that isn't JSON, a body in the wrong shape, no coordinates)

// a trimmed copy of a real Open-Meteo answer, two days is enough to check the mapping
const sample_body = {
  current: { temperature_2m: 61.7, weather_code: 3, wind_speed_10m: 9.4 },
  daily: {
    time: ['2026-12-07', '2026-12-08'],
    weather_code: [61, 0],
    temperature_2m_max: [63.4, 58.6],
    temperature_2m_min: [48.2, 41.5],
    precipitation_probability_max: [80, 5],
  },
};

// a fetch answer with a status and a json() that gives back the body (or throws, for a broken body)
function answer(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    json: async () => {
      if (body instanceof Error) {
        throw body;
      }
      return body;
    },
  };
}

const saved_fetch = global.fetch;

afterEach(() => {
  global.fetch = saved_fetch;
  jest.useRealTimers();
});

test('the url asks Open-Meteo for exactly the fields, units, and five days the card shows', () => {
  expect(weatherUrl(39.79847, -89.64406)).toBe(
    'https://api.open-meteo.com/v1/forecast?latitude=39.79847&longitude=-89.64406' +
      '&current=temperature_2m,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=5',
  );
});

test('a good answer becomes { current, days } in the plain shape', async () => {
  global.fetch = jest.fn(async () => answer(200, sample_body));
  const weather = await fetchWeather(39.79847, -89.64406);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toBe(weatherUrl(39.79847, -89.64406));
  expect(weather).toEqual({
    current: { temperature: 62, wind_mph: 9, label: 'Overcast', icon: 'cloudy-outline' },
    days: [
      {
        date: '2026-12-07',
        label: 'Rain',
        icon: 'rainy-outline',
        high: 63,
        low: 48,
        rain_chance: 80,
      },
      {
        date: '2026-12-08',
        label: 'Clear',
        icon: 'sunny-outline',
        high: 59,
        low: 42,
        rain_chance: 5,
      },
    ],
  });
});

test('an HTTP error gives a readable WeatherError with the status', async () => {
  global.fetch = jest.fn(async () => answer(503, { reason: 'down' }));
  await expect(fetchWeather(1, 2)).rejects.toMatchObject({
    name: 'WeatherError',
    code: 'HTTP_ERROR',
    message: expect.stringContaining('503'),
  });
});

test('no answer within 8 seconds is a timeout, and the request is aborted', async () => {
  jest.useFakeTimers();
  let signal;
  global.fetch = jest.fn(
    (url, init) =>
      new Promise((resolve, reject) => {
        signal = init.signal;
        init.signal.addEventListener('abort', () => {
          const error = new Error('Aborted');
          error.name = 'AbortError';
          reject(error);
        });
      }),
  );
  const pending = fetchWeather(1, 2);
  jest.advanceTimersByTime(weather_timeout_ms);
  await expect(pending).rejects.toMatchObject({ code: 'TIMEOUT' });
  expect(signal.aborted).toBe(true);
});

test('no network is its own plain message', async () => {
  global.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  });
  await expect(fetchWeather(1, 2)).rejects.toMatchObject({
    code: 'NETWORK_ERROR',
    message: expect.stringMatching(/connection/),
  });
});

test('a body that is not JSON, or JSON in the wrong shape, is a BAD_RESPONSE', async () => {
  global.fetch = jest.fn(async () => answer(200, new SyntaxError('Unexpected token <')));
  await expect(fetchWeather(1, 2)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  global.fetch = jest.fn(async () => answer(200, { current: {}, daily: null }));
  await expect(fetchWeather(1, 2)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  expect(() => normalizeWeather(null)).toThrow(/shape/);
});

test('no coordinates never makes a request', async () => {
  global.fetch = jest.fn();
  await expect(fetchWeather(null, null)).rejects.toMatchObject({ code: 'NO_LOCATION' });
  await expect(fetchWeather(undefined, -89.6)).rejects.toMatchObject({ code: 'NO_LOCATION' });
  expect(global.fetch).not.toHaveBeenCalled();
});

test('weather codes map to words and outline icons, with a fallback for an unknown code', () => {
  expect(describeWeatherCode(0)).toEqual({ label: 'Clear', icon: 'sunny-outline' });
  expect(describeWeatherCode(2)).toEqual({ label: 'Partly cloudy', icon: 'partly-sunny-outline' });
  expect(describeWeatherCode(45)).toEqual({ label: 'Fog', icon: 'cloud-outline' });
  expect(describeWeatherCode(53).label).toBe('Drizzle');
  expect(describeWeatherCode(82).label).toBe('Rain');
  expect(describeWeatherCode(75).label).toBe('Snow');
  expect(describeWeatherCode(99).label).toBe('Thunderstorms');
  expect(describeWeatherCode(1234)).toEqual({ label: 'Unknown', icon: 'help-circle-outline' });
});

test('the demo weather is the same five days every time, dated from the day given', () => {
  const first = demoWeather(new Date(2026, 11, 7));
  const second = demoWeather(new Date(2026, 11, 7));
  expect(first).toEqual(second);
  expect(first.days.map((day) => day.date)).toEqual([
    '2026-12-07',
    '2026-12-08',
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
  ]);
  expect(first.current.temperature).toBe(62);
});
