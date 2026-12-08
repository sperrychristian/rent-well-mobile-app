// milestone 3 device fixes: the map that can't take the app down
// the Android APK has no Google Maps key, and react-native-maps crashes in native code the moment a
// MapView draws without one (Expo Go has its own key, so it never showed up in dev). a JS error boundary
// can't catch that kind of crash, so I check for the key first and show a plain list instead
// props: everything MapView takes (style, initialRegion, children for the markers, testID, ...), plus
//   places: [{ id, label, address, coordinate: { latitude, longitude } }] for the fallback list,
//   map_ref (passed to the MapView as its ref), onOpenPlace(place) (optional, adds an Open Property button),
//   fallback_style (the fallback's own style, the map's style is often a small fixed box)
import { Component, useState } from 'react';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import MapView from 'react-native-maps';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import Button from '../ui/Button';
import { COLORS, SPACING, TYPE, SIZES } from '../../constants/theme';
import { themedStyles } from '../../util/themedStyles';

// the Android Google Maps key from the app config, or null when the build doesn't have one
export function googleMapsKey(constants) {
  const source = constants === undefined ? Constants : constants;
  const config = source && source.expoConfig;
  const key = config && config.android && config.android.config && config.android.config.googleMaps;
  return key && typeof key.apiKey === 'string' && key.apiKey.trim() ? key.apiKey : null;
}

// iOS always has Apple Maps, Android only draws a map when the build has a Google Maps key
export function canShowNativeMap(os, api_key) {
  const platform = os === undefined ? Platform.OS : os;
  if (platform === 'android') {
    return !!(api_key === undefined ? googleMapsKey() : api_key);
  }
  return true;
}

// the link that opens the phone's own maps app on a spot with a label: geo: on Android, Apple Maps on iOS
export function mapsUrlFor(os, coordinate, label) {
  const spot = coordinate.latitude + ',' + coordinate.longitude;
  const name = encodeURIComponent(label || 'Property');
  if (os === 'ios') {
    return 'https://maps.apple.com/?ll=' + spot + '&q=' + name;
  }
  return 'geo:' + spot + '?q=' + spot + '(' + name + ')';
}

// "41.73770, -111.83030", five places is about a meter, plenty for a house
export function coordinateText(coordinate) {
  return coordinate.latitude.toFixed(5) + ', ' + coordinate.longitude.toFixed(5);
}

// catches an error thrown while the map renders and shows the list instead, Retry draws the map again
class MapErrorBoundary extends Component {
  // the boundary starts with no error
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  // React calls this when something inside threw, so I flip to the fallback
  static getDerivedStateFromError() {
    return { failed: true };
  }

  // the error goes to the console so it still shows up in the logs
  componentDidCatch(error) {
    console.log('The map could not be drawn', error);
  }

  // draws the map, or the fallback with the message and Retry once it failed
  render() {
    if (this.state.failed) {
      return this.props.renderFallback(() => this.setState({ failed: false }));
    }
    return this.props.children;
  }
}

// one place in the fallback list: the name, address, coordinates, and the buttons
function FallbackRow(props) {
  const [opening, setOpening] = useState(false);
  const place = props.place;

  // opens the phone's maps app on this place, and says so if nothing could open it
  async function openInMaps() {
    setOpening(true);
    try {
      await Linking.openURL(mapsUrlFor(Platform.OS, place.coordinate, place.label));
      props.onError('');
    } catch {
      props.onError("Couldn't open a maps app on this phone.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <View style={styles.row} testID={'map-fallback-' + place.id}>
      <Ionicons name="location-outline" size={SIZES.icon} color={COLORS.cta} />
      <View style={styles.row_text}>
        <Text style={styles.name}>{place.label}</Text>
        {place.address ? <Text style={styles.detail}>{place.address}</Text> : null}
        <Text style={styles.detail}>{coordinateText(place.coordinate)}</Text>
        <View style={styles.buttons}>
          <Button
            title="Open in Maps"
            icon="navigate-outline"
            variant="secondary"
            size="small"
            loading={opening}
            onPress={openInMaps}
            accessibilityLabel={'Open ' + place.label + ' in Maps'}
            style={styles.button}
          />
          {props.onOpenPlace ? (
            <Button
              title="Open Property"
              icon="home-outline"
              variant="tertiary"
              size="small"
              onPress={() => props.onOpenPlace(place)}
              accessibilityLabel={'Open ' + place.label}
              style={styles.button}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

// the card that stands in for the map: a short note, then every place with an Open in Maps button
export function MapFallback(props) {
  const [error, setError] = useState('');
  const places = props.places || [];
  return (
    <View style={[styles.fallback, props.style]} testID="map-fallback">
      <Text style={styles.note}>
        {props.message ||
          'The map is not available on this phone, so your properties are listed here.'}
      </Text>
      {props.onRetry ? (
        <Button
          title="Retry"
          icon="refresh-outline"
          variant="secondary"
          size="small"
          onPress={props.onRetry}
          style={styles.retry}
        />
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {places.length === 0 ? (
        <Text style={styles.detail}>No properties have a location yet.</Text>
      ) : (
        <ScrollView style={styles.list} nestedScrollEnabled>
          {places.map((place) => (
            <FallbackRow
              key={place.id}
              place={place}
              onOpenPlace={props.onOpenPlace}
              onError={setError}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// I draw the real map where the phone can, and the list where it can't or the map throws
function SafeMap(props) {
  const { places, map_ref, onOpenPlace, fallback_style, children, ...map_props } = props;

  if (!canShowNativeMap()) {
    return <MapFallback places={places} onOpenPlace={onOpenPlace} style={fallback_style} />;
  }
  return (
    <MapErrorBoundary
      renderFallback={(retry) => (
        <MapFallback
          places={places}
          onOpenPlace={onOpenPlace}
          style={fallback_style}
          message="The map had a problem loading. Your properties are listed here."
          onRetry={retry}
        />
      )}
    >
      <MapView ref={map_ref} {...map_props}>
        {children}
      </MapView>
    </MapErrorBoundary>
  );
}

export default SafeMap;

const styles = themedStyles((COLORS) => ({
  fallback: {
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  note: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
  },
  retry: {
    alignSelf: 'flex-start',
    marginHorizontal: 0,
  },
  error: {
    ...TYPE.caption,
    color: COLORS.danger_text,
  },
  list: {
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.hairline,
  },
  row_text: {
    flex: 1,
    gap: SPACING.xxs,
  },
  name: {
    ...TYPE.body,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.text,
  },
  detail: {
    ...TYPE.caption,
    color: COLORS.text_muted,
  },
  // phone bugs 3: the two buttons didn't fit next to the icon on a 360 point phone and Open Property got
  // cut off, so the row wraps and the second one drops under the first when there's no room
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACING.sm,
    rowGap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  // the Button's own side margin would push the pair wider than the row, the gap spaces them instead
  button: {
    marginHorizontal: 0,
  },
}));
