import { useState, useRef } from 'react';
import { Modal, View, Text, ScrollView, Alert } from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import TextField from '../../../components/TextField';
import ChoiceChips from '../../../components/forms/ChoiceChips';
import { checkPlace, unitSuggestions, placeLabel } from '../utils/tenantHelpers';
import { SPACING, TYPE } from '../../../constants/theme';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';
import ButtonRow from '../../../components/ui/ButtonRow';

// picks a property and a unit for Move or Assign, then asks before doing it
// props: visible, title, confirm_word ('Move' or 'Assign'), tenant, moving_tenancy (null for assign),
// properties, invites, onConfirm (gets property_id and unit_label, gives back a promise), onClose
// the screen gives it a new key each time it opens, so it starts fresh without an effect
function PlaceModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  const properties = props.properties || [];
  const [property_id, setPropertyId] = useState(properties.length > 0 ? properties[0].id : null);
  const [unit_label, setUnitLabel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const suggestions = unitSuggestions(properties, props.invites || [], property_id);
  const picked = properties.find((property) => property.id === property_id);

  // checks the property and unit first, then asks before moving or assigning
  function handleConfirm() {
    const problem = checkPlace(props.tenant, property_id, unit_label, props.moving_tenancy);
    setError(problem || '');
    if (problem) {
      return;
    }
    const place = placeLabel(picked.name, unit_label.trim());
    const message = props.moving_tenancy
      ? 'Move ' +
        props.tenant.name +
        ' from ' +
        placeLabel(props.moving_tenancy.property_name, props.moving_tenancy.unit_label) +
        ' to ' +
        place +
        '? Their current tenancy ends today.'
      : 'Add ' + props.tenant.name + ' at ' + place + '?';
    Alert.alert(props.title + '?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: props.confirm_word, onPress: runConfirm },
    ]);
  }

  // moves or assigns the tenant, and keeps the sheet open with the message if it fails
  async function runConfirm() {
    setBusy(true);
    try {
      await props.onConfirm(property_id, unit_label.trim());
    } catch (request_error) {
      console.log('Could not save the tenancy', request_error.message);
      setError(request_error.message);
    }
    setBusy(false);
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
              <Text style={styles.heading}>{props.title}</Text>
              {props.tenant && <Text style={styles.helper}>{props.tenant.name}</Text>}

              <Text style={styles.label}>Property</Text>
              {properties.length === 0 ? (
                <Text style={styles.helper}>Add a property first from the Properties screen.</Text>
              ) : (
                <ChoiceChips
                  accessibilityLabel="Property"
                  options={properties.map((property) => ({
                    key: property.id,
                    label: property.name,
                  }))}
                  selected={property_id}
                  onSelect={setPropertyId}
                  style={styles.choice_group}
                />
              )}

              {suggestions.length > 0 && (
                <View>
                  <Text style={styles.label}>Units in use</Text>
                  <ChoiceChips
                    accessibilityLabel="Units in use"
                    options={suggestions.map((label) => ({ key: label, label: label }))}
                    selected={unit_label}
                    onSelect={setUnitLabel}
                    style={styles.choice_group}
                  />
                </View>
              )}
              <TextField
                label="Unit (optional)"
                value={unit_label}
                onChangeText={setUnitLabel}
                placeholder="e.g. Unit 2B, or leave blank"
              />
              <Text style={styles.helper}>
                Roommates can share a unit. Leave it blank for a property without units.
              </Text>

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
                  title={busy ? 'Saving...' : props.confirm_word}
                  loading={busy}
                  onPress={busy || properties.length === 0 ? undefined : handleConfirm}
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

export default PlaceModal;

const styles = themedStyles((COLORS) => ({
  root: {
    flex: 1,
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
    marginBottom: SPACING.xs,
  },
  label: {
    ...TYPE.label,
    color: COLORS.text,
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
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
  choice_group: {
    marginBottom: SPACING.sm,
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
