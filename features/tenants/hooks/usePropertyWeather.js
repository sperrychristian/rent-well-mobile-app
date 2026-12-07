import { useState, useEffect, useMemo } from 'react';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { fetchWeather, demoWeather } from '../../../util/weather';
import { coordinatesOf } from '../utils/propertyLocation';

// milestone 3: the forecast for one property, for the weather card on Property Overview
// gives back { weather, is_loading, error, reload, has_location }. A property with no pin has nothing to show,
// the demo gets the same made-up forecast every time and never touches the network, and a real forecast is
// kept for 10 minutes per spot so going back and forth between screens doesn't ask Open-Meteo again

// how long a forecast stays good in memory
export const weather_cache_ms = 10 * 60 * 1000;
// "lat,lng" to { weather, saved_at }, shared by every card in the app while it runs (never saved to the phone)
const weather_cache = new Map();

// the cache key, rounded to 4 decimals (about 10 meters), so tiny differences in a saved pin share one forecast
export function weatherCacheKey(coordinates) {
  return coordinates.latitude.toFixed(4) + ',' + coordinates.longitude.toFixed(4);
}

// the saved forecast for a key while it's still fresh, or null
export function cachedWeather(key, now) {
  const saved = weather_cache.get(key);
  if (!saved || now - saved.saved_at > weather_cache_ms) {
    return null;
  }
  return saved.weather;
}

// for the tests, and for Retry, which should always ask again
export function forgetWeatherCache(key) {
  if (key) {
    weather_cache.delete(key);
  } else {
    weather_cache.clear();
  }
}

// I keep the last answer tagged with its key, so a different property never shows the one before it
export function usePropertyWeather(property) {
  const { demo_mode } = useWorkOrders();
  const spot = coordinatesOf(property);
  const key = spot ? weatherCacheKey(spot) : null;
  const latitude = spot ? spot.latitude : null;
  const longitude = spot ? spot.longitude : null;
  const [result, setResult] = useState({ key: null, weather: null, error: null });
  // goes up on Retry, so the effect asks again even though the key didn't change
  const [attempt, setAttempt] = useState(0);
  const demo_weather = useMemo(() => (demo_mode ? demoWeather() : null), [demo_mode]);

  useEffect(() => {
    if (demo_mode || key === null) {
      return undefined;
    }
    let active = true;
    // a fresh saved forecast goes through the same promise path, so the screen never asks Open-Meteo twice
    // in 10 minutes for the same spot, and the time check stays out of render
    const cached = cachedWeather(key, Date.now());
    const source = cached ? Promise.resolve(cached) : fetchWeather(latitude, longitude);
    source.then(
      (weather) => {
        if (!cached) {
          weather_cache.set(key, { weather: weather, saved_at: Date.now() });
        }
        if (active) {
          setResult({ key: key, weather: weather, error: null });
        }
      },
      (error) => {
        console.log('Could not load the weather', error.code || '', error.message);
        if (active) {
          setResult({
            key: key,
            weather: null,
            error: error.message || "Couldn't load the forecast.",
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [demo_mode, key, latitude, longitude, attempt]);

  // Retry: drop the saved forecast and the old error, then ask again
  function reload() {
    if (key !== null) {
      forgetWeatherCache(key);
    }
    setResult({ key: null, weather: null, error: null });
    setAttempt((current) => current + 1);
  }

  if (key === null) {
    return { weather: null, is_loading: false, error: null, reload: reload, has_location: false };
  }
  if (demo_mode) {
    return {
      weather: demo_weather,
      is_loading: false,
      error: null,
      reload: reload,
      has_location: true,
    };
  }
  const mine = result.key === key ? result : { weather: null, error: null };
  const weather = mine.weather;
  const error = weather ? null : mine.error;
  return {
    weather: weather,
    is_loading: !weather && !error,
    error: error,
    reload: reload,
    has_location: true,
  };
}
