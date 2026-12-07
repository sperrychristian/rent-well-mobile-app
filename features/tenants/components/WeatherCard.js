import { View, Text, ActivityIndicator, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Card from '../../../components/Card';
import InlineError from '../../../components/ui/InlineError';
import { COLORS, SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import { weather_credit_url } from '../../../util/weather';
import { usePropertyWeather } from '../hooks/usePropertyWeather';

// milestone 3: the weather at a property on Property Overview, from Open-Meteo (util/weather.js)
// the temperature right now with its icon and wind, then a five day strip. A spinner while it loads, a plain
// message with Retry when it fails, and nothing at all when the property has no pin yet
// props: property (with latitude and longitude, or both null)

// I turn a YYYY-MM-DD into a short weekday like "Tue", reading it as a local date so it never slips a day
function weekdayOf(date_text) {
  const [year, month, day] = date_text.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'short' });
}

// a temperature with the degree sign, or a dash when Open-Meteo left it out
function degrees(value) {
  return value === null || value === undefined ? '-' : value + '°';
}

// the card itself, it reads the forecast through usePropertyWeather so the demo never goes online
function WeatherCard(props) {
  const forecast = usePropertyWeather(props.property);
  if (!forecast.has_location) {
    return null;
  }

  return (
    <Card>
      <Text style={styles.heading}>Weather</Text>
      {forecast.is_loading ? (
        <View style={styles.loading} testID="weather-loading">
          <ActivityIndicator color={COLORS.text_muted} />
          <Text style={styles.detail}>Loading the forecast</Text>
        </View>
      ) : null}
      {forecast.error ? (
        <InlineError message={forecast.error} onRetry={forecast.reload} style={styles.error} />
      ) : null}
      {forecast.weather ? (
        <View testID="weather-card">
          <View
            style={styles.now_row}
            accessible
            accessibilityLabel={
              'Now ' +
              degrees(forecast.weather.current.temperature) +
              ', ' +
              forecast.weather.current.label +
              ', wind ' +
              forecast.weather.current.wind_mph +
              ' miles per hour'
            }
          >
            <Ionicons name={forecast.weather.current.icon} size={32} color={COLORS.cta} />
            <Text style={styles.temperature}>{degrees(forecast.weather.current.temperature)}</Text>
            <View style={styles.now_text}>
              <Text style={styles.body}>{forecast.weather.current.label}</Text>
              <Text style={styles.detail}>
                {'Wind ' + forecast.weather.current.wind_mph + ' mph'}
              </Text>
            </View>
          </View>
          <View style={styles.days_row}>
            {forecast.weather.days.map((day) => (
              <View
                key={day.date}
                style={styles.day}
                accessible
                accessibilityLabel={
                  weekdayOf(day.date) +
                  ', ' +
                  day.label +
                  ', high ' +
                  degrees(day.high) +
                  ', low ' +
                  degrees(day.low)
                }
              >
                <Text style={styles.day_name}>{weekdayOf(day.date)}</Text>
                <Ionicons name={day.icon} size={22} color={COLORS.text} />
                <Text style={styles.day_high}>{degrees(day.high)}</Text>
                <Text style={styles.detail}>{degrees(day.low)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {/* Open-Meteo's terms ask for credit with a link, so the line opens their site */}
      <Pressable
        onPress={() =>
          Linking.openURL(weather_credit_url).catch(() => console.log('Could not open Open-Meteo'))
        }
        accessibilityRole="link"
        accessibilityLabel="Weather by Open-Meteo, opens their website"
        hitSlop={{ top: 12, bottom: 12 }}
        style={styles.credit_button}
      >
        <Text style={styles.credit}>Weather by Open-Meteo</Text>
      </Pressable>
    </Card>
  );
}

export default WeatherCard;

const styles = themedStyles((COLORS) => ({
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  error: {
    marginTop: 0,
  },
  now_row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  temperature: {
    ...TYPE.number,
    color: COLORS.text,
  },
  now_text: {
    flex: 1,
  },
  body: {
    ...TYPE.body,
    color: COLORS.text,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
  },
  days_row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.hairline,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: SPACING.xxs,
  },
  day_name: {
    ...TYPE.caption,
    color: COLORS.text_muted,
  },
  day_high: {
    ...TYPE.body_small,
    color: COLORS.text,
  },
  credit_button: {
    alignSelf: 'flex-start',
    marginTop: SPACING.md,
  },
  credit: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    textDecorationLine: 'underline',
  },
}));
