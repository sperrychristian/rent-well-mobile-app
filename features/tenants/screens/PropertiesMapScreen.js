import { useState, useEffect, useRef } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Marker } from 'react-native-maps';
import SafeMap, { canShowNativeMap } from '../../../components/maps/SafeMap';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PrimaryButton from '../../../components/PrimaryButton';
import EmptyState from '../../../components/ui/EmptyState';
import { useTenants } from '../../../store/TenantsContext';
import { COLORS, SPACING, TYPE, RADIUS, SIZES } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { withDataScreen } from '../../../components/ui/DataScreen';
import { mappableProperties, regionFor, mapCoverageLine } from '../utils/propertyLocation';
import { locationAlreadyAllowed } from '../utils/deviceLocation';

// how much room the markers get from the edges when the map fits them all
// the top leaves room for the coverage line and the bottom is big because the property card sits over the map
const fit_padding = { top: 64, right: 48, bottom: 220, left: 48 };

// assignment 14: every property that has a location, one pin each, from the same tenants data as the list
// (the demo's local copy or the server's). Tapping a pin shows its name and address with a button to open it.
// The blue "you are here" dot only shows when location was already allowed, this screen never asks for it
function PropertiesMapScreen(props) {
  useRefreshOnFocus(props.navigation, ['tenants']);
  const insets = useSafeAreaInsets();
  const { properties } = useTenants();
  const map_ref = useRef(null);
  const [selected_id, setSelectedId] = useState(null);
  const [show_me, setShowMe] = useState(false);

  // a property with no saved spot just isn't a pin, so the map works the same with 0, some, or all pinned
  const pins = mappableProperties(properties);
  const selected = pins.find((pin) => pin.property.id === selected_id);
  // the "2 of 3 properties are on the map" line, empty when every one is pinned, so a missing pin never
  // looks like a lost property
  const coverage_line = mapCoverageLine(properties.length, pins.length);
  // milestone 3 device fixes: an Android build with no Google Maps key gets the list instead of the map,
  // so the pin card and the floating coverage box only show over a real map
  const native_map = canShowNativeMap();
  const places = pins.map((pin) => ({
    id: pin.property.id,
    label: pin.property.name,
    address: pin.property.address,
    coordinate: pin.coordinate,
  }));

  useEffect(() => {
    let alive = true;
    locationAlreadyAllowed().then((allowed) => {
      if (alive) {
        setShowMe(allowed);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // one pin just centers on it (initialRegion does that), more get fit so they're all on screen
  function fitAll() {
    if (pins.length > 1 && map_ref.current) {
      map_ref.current.fitToCoordinates(
        pins.map((pin) => pin.coordinate),
        { edgePadding: fit_padding, animated: false },
      );
    }
  }

  if (pins.length === 0) {
    return (
      <View style={[styles.container, styles.empty]}>
        <EmptyState
          icon="map-outline"
          title="No properties on the map yet"
          message={
            properties.length === 0
              ? 'Add a property first. Then edit it and tap Use my current location or Find address on map.'
              : 'Edit a property and tap Use my current location or Find address on map to pin it here.'
          }
          action_label="Go to Properties"
          action_icon="business-outline"
          onAction={() => props.navigation.navigate('Properties')}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {!native_map && coverage_line ? (
        <Text style={[styles.coverage_text, styles.coverage_inline]}>{coverage_line}</Text>
      ) : null}
      <SafeMap
        map_ref={map_ref}
        places={places}
        onOpenPlace={(place) =>
          props.navigation.navigate('PropertyDetail', { propertyId: place.id })
        }
        fallback_style={[
          styles.map,
          {
            paddingBottom: insets.bottom + SPACING.md,
            paddingLeft: SIZES.screen_padding + insets.left,
            paddingRight: SIZES.screen_padding + insets.right,
          },
        ]}
        style={styles.map}
        initialRegion={regionFor(pins.map((pin) => pin.coordinate))}
        onMapReady={fitAll}
        showsUserLocation={show_me}
        showsMyLocationButton={show_me}
        accessibilityLabel={'Map of ' + pins.length + ' properties'}
        testID="properties-map"
      >
        {pins.map((pin) => (
          <Marker
            key={pin.property.id}
            identifier={pin.property.id}
            coordinate={pin.coordinate}
            title={pin.property.name}
            description={pin.property.address}
            pinColor={COLORS.cta}
            onPress={() => setSelectedId(pin.property.id)}
            testID={'marker-' + pin.property.id}
          />
        ))}
      </SafeMap>

      {native_map && coverage_line ? (
        <View style={styles.coverage_box}>
          <Text style={styles.coverage_text}>{coverage_line}</Text>
        </View>
      ) : null}

      {/* the map itself runs edge to edge in either orientation, the card keeps clear of the notch */}
      {native_map ? (
        <View
          style={[
            styles.panel,
            {
              paddingBottom: insets.bottom + SPACING.md,
              paddingLeft: SIZES.screen_padding + insets.left,
              paddingRight: SIZES.screen_padding + insets.right,
            },
          ]}
        >
          {selected ? (
            <>
              <View style={styles.panel_top}>
                <View style={styles.panel_text}>
                  <Text style={styles.name}>{selected.property.name}</Text>
                  <Text style={styles.detail}>{selected.property.address}</Text>
                  <Text style={styles.detail}>
                    {selected.property.tenancies.length === 0
                      ? 'Nobody lives here right now'
                      : selected.property.tenancies.length +
                        (selected.property.tenancies.length === 1
                          ? ' current tenant'
                          : ' current tenants')}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSelectedId(null)}
                  hitSlop={8}
                  style={styles.close_button}
                  accessibilityRole="button"
                  accessibilityLabel="Close property card"
                >
                  <Ionicons name="close-outline" size={24} color={COLORS.text_muted} />
                </Pressable>
              </View>
              <PrimaryButton
                title="Open Property"
                icon="home-outline"
                variant="primary"
                onPress={() =>
                  props.navigation.navigate('PropertyDetail', { propertyId: selected.property.id })
                }
                style={styles.open_button}
              />
            </>
          ) : (
            <Text style={styles.detail}>
              {pins.length === 1
                ? 'Tap the pin to see the property.'
                : 'Tap a pin to see that property. ' + pins.length + ' properties on the map.'}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

// never blank while the data loads: a spinner, then the error with Try Again
export default withDataScreen(PropertiesMapScreen, {
  stores: ['tenants'],
  label: 'Loading your properties',
});

const styles = themedStyles((COLORS) => ({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  empty: {
    justifyContent: 'center',
    paddingHorizontal: SIZES.screen_padding,
  },
  map: {
    flex: 1,
  },
  coverage_box: {
    position: 'absolute',
    top: SPACING.sm,
    left: SPACING.md,
    right: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  coverage_inline: {
    paddingHorizontal: SIZES.screen_padding,
    paddingTop: SPACING.sm,
  },
  coverage_text: {
    ...TYPE.caption,
    color: COLORS.text,
  },
  panel: {
    backgroundColor: COLORS.surface,
    paddingTop: SPACING.md,
    paddingHorizontal: SIZES.screen_padding,
    borderTopWidth: 1,
    borderTopColor: COLORS.hairline,
  },
  panel_top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  panel_text: {
    flex: 1,
  },
  name: {
    ...TYPE.subheading,
    color: COLORS.text,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginTop: SPACING.xxs,
  },
  close_button: {
    width: SIZES.touch,
    height: SIZES.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  open_button: {
    marginHorizontal: 0,
    marginTop: SPACING.md,
  },
}));
