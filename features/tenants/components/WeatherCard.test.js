import { render, screen, fireEvent, act } from '@testing-library/react-native';
import WeatherCard from './WeatherCard';
import { forgetWeatherCache } from '../hooks/usePropertyWeather';

// the weather card with fetch mocked: hidden with no pin, the demo never asks Open-Meteo, a spinner then the
// forecast, an error with Retry that works, and a second visit within 10 minutes uses the saved forecast

// the card only needs to know whether the demo is on
let mock_demo_mode = false;
jest.mock('../../../store/WorkOrdersContext', () => ({
  useWorkOrders: () => ({ demo_mode: mock_demo_mode }),
}));

const pinned = { id: 'p1', name: '12 Maple St', latitude: 39.79847, longitude: -89.64406 };
const no_pin = { id: 'p2', name: '9 Birch Ln', latitude: null, longitude: null };

const good_body = {
  current: { temperature_2m: 70.2, weather_code: 0, wind_speed_10m: 5 },
  daily: {
    time: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'],
    weather_code: [0, 1, 3, 61, 71],
    temperature_2m_max: [71, 69, 65, 60, 40],
    temperature_2m_min: [50, 49, 47, 45, 30],
    precipitation_probability_max: [0, 10, 20, 80, 60],
  },
};

const saved_fetch = global.fetch;

// lets the mocked fetch and the state updates after it finish
async function settle() {
  for (let index = 0; index < 4; index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

beforeEach(() => {
  mock_demo_mode = false;
  forgetWeatherCache();
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => good_body }));
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  global.fetch = saved_fetch;
  jest.restoreAllMocks();
});

test('a property with no pin shows no card and makes no request', async () => {
  render(<WeatherCard property={no_pin} />);
  await settle();
  expect(screen.queryByText('Weather')).toBeNull();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('the demo shows its own forecast and never calls Open-Meteo', async () => {
  mock_demo_mode = true;
  render(<WeatherCard property={pinned} />);
  await settle();
  expect(screen.getByTestId('weather-card')).toBeTruthy();
  expect(screen.getByText('62°')).toBeTruthy();
  expect(screen.getByText('Weather by Open-Meteo')).toBeTruthy();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('real mode shows a spinner, then the temperature, wind, and five days', async () => {
  render(<WeatherCard property={pinned} />);
  expect(screen.getByTestId('weather-loading')).toBeTruthy();
  await settle();
  expect(screen.queryByTestId('weather-loading')).toBeNull();
  expect(screen.getByText('70°')).toBeTruthy();
  expect(screen.getByText('Wind 5 mph')).toBeTruthy();
  expect(screen.getByText('Clear')).toBeTruthy();
  expect(screen.getAllByText(/°$/).length).toBeGreaterThanOrEqual(11);
  expect(String(global.fetch.mock.calls[0][0])).toContain('api.open-meteo.com');
});

test('a failed forecast shows a plain message, and Retry asks again', async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
    .mockResolvedValue({ ok: true, status: 200, json: async () => good_body });
  render(<WeatherCard property={pinned} />);
  await settle();
  expect(screen.getByText(/forecast service had a problem/)).toBeTruthy();
  fireEvent.press(screen.getByText('Retry'));
  await settle();
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByText('70°')).toBeTruthy();
});

test('coming back to the same property within 10 minutes uses the saved forecast', async () => {
  const first = render(<WeatherCard property={pinned} />);
  await settle();
  first.unmount();
  render(<WeatherCard property={pinned} />);
  await settle();
  expect(screen.getByText('70°')).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
