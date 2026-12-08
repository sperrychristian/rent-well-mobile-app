import { useState } from 'react';
import { Text, ScrollView, View, Platform } from 'react-native';
import { Marker } from 'react-native-maps';
import SafeMap, { canShowNativeMap } from '../../../components/maps/SafeMap';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../../../components/Card';
import PrimaryButton from '../../../components/PrimaryButton';
import { useTenants } from '../../../store/TenantsContext';
import { useLedger } from '../../../store/LedgerContext';
import InstructionsModal from '../../payments/components/InstructionsModal';
import { useToast } from '../../../components/ui/Toast';
import { COLORS, SPACING, TYPE, SIZES, RADIUS } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { withDataScreen } from '../../../components/ui/DataScreen';
import { coordinatesOf, coordinateLabel } from '../utils/propertyLocation';
import WeatherCard from '../components/WeatherCard';

// stub for the assignment: it gets only the property's id and looks the property up in the shared tenants data
// (the demo's local copy or the server's), and if it isn't there it just shows the id instead of crashing
function PropertyDetailScreen(props) {
  // Firebase has no live updates, so this screen reloads quietly when it comes back into view
  useRefreshOnFocus(props.navigation, ['tenants', 'ledger']);
  const insets = useSafeAreaInsets();
  const { properties } = useTenants();
  const property_id =
    props.route.params && props.route.params.propertyId ? props.route.params.propertyId : null;
  const property = properties.find((item) => item.id === property_id);
  // how tenants here should pay, they see it on their Payments screen
  const ledger_store = useLedger();
  const toast = useToast();
  const from_ledger = ledger_store.instructionsFor(property_id);
  const instructions =
    from_ledger !== undefined ? from_ledger : (property && property.payment_instructions) || '';
  const [editing_instructions, setEditingInstructions] = useState(false);
  // assignment 14: where it is, null until the owner pins it in the property form
  const spot = coordinatesOf(property);

  // saves the payment instructions for this property
  async function saveInstructions(text) {
    await ledger_store.setPaymentInstructions(property_id, text);
    setEditingInstructions(false);
    toast.show('Payment instructions saved');
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: SPACING.md,
        paddingHorizontal: SPACING.md,
        paddingBottom: insets.bottom + SPACING.lg,
      }}
    >
      <Text style={styles.name_line}>{property ? property.name : 'Property'}</Text>
      <Card>
        {property ? (
          <>
            <Text style={styles.body}>{property.address}</Text>
            <Text style={styles.detail}>
              {property.tenancies.length === 0
                ? 'Nobody lives here right now'
                : property.tenancies.length +
                  (property.tenancies.length === 1 ? ' current tenant' : ' current tenants')}
            </Text>
          </>
        ) : (
          <Text style={styles.body}>
            {"This property isn't in your list (it may have been deleted)."}
          </Text>
        )}
        <Text style={styles.detail}>Property ID: {property_id || 'none'}</Text>
      </Card>

      {/* assignment 14: a small still map with one pin, the full map is Properties Map */}
      {property ? (
        <Card>
          <Text style={styles.heading}>Location</Text>
          {spot ? (
            <>
              {/* gestures are off so the map can't steal the page's scroll, and Android's lite mode draws a
                  still picture, which is lighter inside a scrolling screen. This never asks for location */}
              {/* milestone 3 device fixes: SafeMap draws the list with Open in Maps when the Android build has no
                  Google Maps key, the fixed-height frame only fits the real map */}
              <View style={canShowNativeMap() ? styles.map_frame : null}>
                <SafeMap
                  places={[
                    {
                      id: property.id,
                      label: property.name,
                      address: property.address,
                      coordinate: spot,
                    },
                  ]}
                  fallback_style={styles.map_fallback}
                  style={styles.map}
                  initialRegion={{ ...spot, latitudeDelta: 0.008, longitudeDelta: 0.008 }}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                  liteMode={Platform.OS === 'android'}
                  accessibilityLabel={'Map showing ' + property.name}
                  testID="property-map"
                >
                  <Marker coordinate={spot} title={property.name} pinColor={COLORS.cta} />
                </SafeMap>
              </View>
              <Text style={styles.detail}>{'Pinned at ' + coordinateLabel(spot)}</Text>
              <PrimaryButton
                title="Properties Map"
                icon="map-outline"
                variant="secondary"
                onPress={() => props.navigation.navigate('PropertiesMap')}
                style={styles.instructions_button}
              />
            </>
          ) : (
            <Text style={styles.detail}>
              Not on the map yet. Edit it on Properties and tap Use my current location or Find
              address on map.
            </Text>
          )}
        </Card>
      ) : null}

      {/* milestone 3: the forecast at the property, it hides itself when there's no pin */}
      {property ? <WeatherCard property={property} /> : null}

      {property ? (
        <Card>
          <Text style={styles.heading}>Payment instructions</Text>
          <Text style={instructions ? styles.body : styles.detail}>
            {instructions ||
              'None yet. Tell tenants how to pay you (Zelle, check, where to drop it off). The app never takes payments itself.'}
          </Text>
          <PrimaryButton
            title={instructions ? 'Edit Instructions' : 'Add Instructions'}
            icon="create-outline"
            variant="secondary"
            onPress={() => setEditingInstructions(true)}
            style={styles.instructions_button}
          />
        </Card>
      ) : null}

      <Card>
        <Text style={styles.heading}>What&apos;s planned</Text>
        <Text style={styles.body}>
          Units, rent per unit, the property&apos;s documents and checklists, and its expenses in
          one place.
        </Text>
      </Card>

      <PrimaryButton
        title="Tenants Here"
        icon="people-outline"
        variant="secondary"
        onPress={() => props.navigation.navigate('Tenants', { propertyId: property_id })}
        style={styles.button}
      />
      <PrimaryButton
        title="Work Orders Here"
        icon="construct-outline"
        variant="secondary"
        onPress={() => props.navigation.navigate('WorkOrders', { propertyId: property_id })}
        style={styles.button}
      />
      {editing_instructions ? (
        <InstructionsModal
          visible
          property_name={property ? property.name : 'this property'}
          value={instructions}
          onSubmit={saveInstructions}
          onClose={() => setEditingInstructions(false)}
        />
      ) : null}
    </ScrollView>
  );
}

// never blank while the Firebase data loads: a spinner, then the error with Try Again, or a banner
export default withDataScreen(PropertyDetailScreen, {
  stores: ['tenants', 'ledger'],
  label: 'Loading the property',
});

const styles = themedStyles((COLORS) => ({
  // the header has the screen's title now, so the name gets its own plain line instead of the big card
  name_line: {
    ...TYPE.title,
    color: COLORS.title,
    textAlign: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  body: {
    ...TYPE.body,
    color: COLORS.text,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginTop: SPACING.xs,
  },
  map_frame: {
    height: 160,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  map_fallback: {
    flex: 1,
    padding: 0,
    backgroundColor: 'transparent',
  },
  map: {
    flex: 1,
  },
  instructions_button: {
    marginHorizontal: 0,
    marginTop: SPACING.md,
  },
  button: {
    width: '100%',
    maxWidth: SIZES.content_max_width,
    alignSelf: 'center',
    marginHorizontal: 0,
    marginBottom: SPACING.sm,
  },
}));
