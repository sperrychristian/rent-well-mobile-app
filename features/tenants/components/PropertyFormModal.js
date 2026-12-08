import { useState, useRef } from 'react';
import { Modal, View, Text, ScrollView } from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import TextField from '../../../components/TextField';
import PermissionNotice from '../../../components/PermissionNotice';
import { coordinatesOf, coordinateLabel } from '../utils/propertyLocation';
import {
  currentCoordinates,
  addressAt,
  coordinatesForAddress,
  location_messages,
} from '../utils/deviceLocation';
import { SPACING, TYPE, SIZES } from '../../../constants/theme';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';
import ButtonRow from '../../../components/ui/ButtonRow';

// adds a property, or edits the name and address of one (property is null for a new one)
// props: visible, property, onSave (gets name and address, gives back a promise), onClose
// the real-backend pass: it also edits the payment instructions tenants see (props.instructions is the
// current text), and onSave gets them as a third argument
// the screen gives it a new key each time it opens, so the boxes start fresh without an effect
// assignment 14: it also pins the property on the map (Use my current location, or Find address on map),
// and onSave gets the spot as a fourth argument, { latitude, longitude } or null
function PropertyFormModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  const existing = props.property;
  const [name, setName] = useState(existing ? existing.name : '');
  const [address, setAddress] = useState(existing ? existing.address : '');
  const [instructions, setInstructions] = useState(props.instructions || '');
  const [field_errors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // assignment 14: the property's spot on the map, and what the location buttons last said
  const [coordinates, setCoordinates] = useState(coordinatesOf(existing));
  const [location_note, setLocationNote] = useState('');
  const [location_notice, setLocationNotice] = useState(null);
  const [locating, setLocating] = useState(false);
  const [finding, setFinding] = useState(false);

  // asks for location right before it's used, a no explains why and the address box still works
  async function pinCurrentLocation() {
    setLocating(true);
    setLocationNote('');
    setLocationNotice(null);
    const result = await currentCoordinates();
    if (result.status !== 'ok') {
      setLocationNotice({
        message: result.message,
        show_settings: result.status === 'denied' && !result.can_ask_again,
      });
      setLocating(false);
      return;
    }
    setCoordinates(result.coordinates);
    // only an empty address gets filled in, I never type over what the owner wrote
    if (address.trim() === '') {
      const suggested = await addressAt(result.coordinates);
      if (suggested) {
        setAddress(suggested);
        setLocationNote(
          'Pinned where you are. The address was filled in from it, check it before saving.',
        );
      } else {
        setLocationNote("Pinned where you are. Couldn't look up the address, so type it in.");
      }
    } else {
      setLocationNote('Pinned where you are. Your address was left as you typed it.');
    }
    setLocating(false);
  }

  // the typed address on the map, for when location is off or I'm not at the property
  // looking up an address doesn't need the location permission (it never reads where the phone is), so this
  // is the way around a no, it just needs a connection to the phone's map service
  async function findAddress() {
    setLocationNote('');
    setLocationNotice(null);
    if (address.trim() === '') {
      setLocationNotice({ message: 'Type the address first, then tap Find address on map.' });
      return;
    }
    setFinding(true);
    const found = await coordinatesForAddress(address);
    if (found) {
      setCoordinates(found);
      setLocationNote('Found it. The pin is at the address you typed.');
    } else {
      setLocationNotice({ message: location_messages.not_found });
    }
    setFinding(false);
  }

  // takes the pin off, it leaves the map once they save
  function removeLocation() {
    setCoordinates(null);
    setLocationNotice(null);
    setLocationNote('Location removed. It comes off the map when you save.');
  }

  // the same limits as the server: name up to 120, address up to 300
  async function handleSave() {
    const errors = {};
    if (name.trim() === '' || name.trim().length > 120) {
      errors.name = 'Enter a property name (up to 120 characters).';
    }
    if (address.trim() === '' || address.trim().length > 300) {
      errors.address = 'Enter the address (up to 300 characters).';
    }
    if (instructions.trim().length > 1000) {
      errors.instructions = 'Keep the payment instructions under 1000 characters.';
    }
    setFieldErrors(errors);
    setError('');
    if (Object.keys(errors).length > 0) {
      return;
    }
    setBusy(true);
    // assignment 14: with no pin yet, a new or changed address gets one quiet try on the map
    // nothing found just saves without a location, same as before
    // the pin is extra, the name and address are what the rest of the app needs, so a denied permission, no
    // signal, or an address the geocoder can't place should never block saving the property
    let spot = coordinates;
    if (!spot && (!existing || address.trim() !== (existing.address || '').trim())) {
      spot = await coordinatesForAddress(address.trim());
    }
    try {
      await props.onSave(name.trim(), address.trim(), instructions.trim(), spot);
    } catch (request_error) {
      console.log('Could not save the property', request_error.message);
      setFieldErrors(request_error.field_errors || {});
      setError(request_error.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      visible={props.visible}
      supportedOrientations={modal_orientations}
      transparent
      animationType={reduce_motion ? 'none' : 'slide'}
      onRequestClose={props.onClose}
    >
      <View style={styles.root}>
        {/* iOS needs padding to lift the form, Android already resizes the window so it uses height */}
        <KeyboardAvoider
          style={styles.backdrop}
          content_pads_inset={false}
          scroll_ref={keyboard_scroll_ref}
        >
          <ScrollView
            ref={keyboard_scroll_ref}
            contentContainerStyle={styles.scroll_content}
            keyboardShouldPersistTaps="handled"
          >
            <Card>
              <Text style={styles.heading}>{existing ? 'Edit Property' : 'Add Property'}</Text>
              <TextField
                label="Name"
                value={name}
                onChangeText={setName}
                error={field_errors.name}
                placeholder="e.g. Maple Court"
              />
              <TextField
                label="Address"
                value={address}
                onChangeText={setAddress}
                error={field_errors.address}
                placeholder="e.g. 12 Maple St, Springfield"
              />
              <View style={styles.location_box}>
                <Text style={styles.location_label}>Location on the map (optional)</Text>
                <Text style={styles.helper}>
                  {coordinates
                    ? 'Pinned at ' + coordinateLabel(coordinates)
                    : 'Not on the map yet. Pin it to see it on your Properties Map.'}
                </Text>
                <PrimaryButton
                  title={locating ? 'Finding you...' : 'Use my current location'}
                  icon="locate-outline"
                  variant="secondary"
                  size="small"
                  onPress={locating || finding ? undefined : pinCurrentLocation}
                  style={styles.location_button}
                />
                <View style={styles.location_links}>
                  <PrimaryButton
                    title={finding ? 'Looking...' : 'Find address on map'}
                    icon="search-outline"
                    variant="tertiary"
                    size="small"
                    onPress={locating || finding ? undefined : findAddress}
                    style={styles.location_button}
                  />
                  {coordinates ? (
                    <PrimaryButton
                      title="Remove location"
                      variant="tertiary"
                      size="small"
                      onPress={removeLocation}
                      style={styles.location_button}
                    />
                  ) : null}
                </View>
                {location_note ? <Text style={styles.location_note}>{location_note}</Text> : null}
                <PermissionNotice
                  message={location_notice ? location_notice.message : ''}
                  show_settings={location_notice ? location_notice.show_settings : false}
                  testID="location-permission-notice"
                />
              </View>
              <TextField
                label="Payment instructions (optional)"
                value={instructions}
                onChangeText={setInstructions}
                error={field_errors.instructions || field_errors.paymentInstructions}
                helper="Tenants here see this on their Payments screen, like how to Zelle you."
                placeholder="e.g. Zelle to rent@example.com with your unit in the memo"
                multiline
                maxLength={1000}
                style={styles.instructions_input}
              />
              {existing && (
                <Text style={styles.helper}>
                  The new name also shows on past tenancies and work orders here.
                </Text>
              )}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <ButtonRow style={styles.button_row}>
                <PrimaryButton
                  variant="secondary"
                  title="Cancel"
                  onPress={props.onClose}
                  style={styles.cancel_button}
                />
                <PrimaryButton
                  variant="primary"
                  title={busy ? 'Saving...' : 'Save'}
                  loading={busy}
                  onPress={busy ? undefined : handleSave}
                  style={styles.save_button}
                />
              </ButtonRow>
            </Card>
          </ScrollView>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

export default PropertyFormModal;

const styles = themedStyles((COLORS) => ({
  root: {
    flex: 1,
  },
  instructions_input: {
    minHeight: SIZES.touch + SPACING.lg + SPACING.xs,
    textAlignVertical: 'top',
  },
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.backdrop,
    justifyContent: 'center',
  },
  scroll_content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: SPACING.lg,
  },
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
  helper: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginBottom: SPACING.sm,
  },
  error: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.danger_text,
    marginBottom: SPACING.sm,
  },
  // assignment 14: the location part sits under the address it belongs to
  location_box: {
    marginBottom: SPACING.md,
  },
  location_label: {
    ...TYPE.label,
    color: COLORS.text_muted,
    marginBottom: SPACING.xs,
  },
  location_button: {
    marginHorizontal: 0,
    alignSelf: 'flex-start',
  },
  location_links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  location_note: {
    ...TYPE.caption,
    color: COLORS.success_text,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  button_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  cancel_button: {
    flex: 1,
    marginHorizontal: 0,
  },
  save_button: {
    flex: 1,
    marginHorizontal: 0,
  },
}));
