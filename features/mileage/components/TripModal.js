import { useState, useEffect, useRef } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, Alert } from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import DateField from '../../../components/DateField';
import { COLORS, SPACING, TYPE } from '../../../constants/theme';
import { todayString } from '../../../util/formatDate';
import { list_styles } from '../../../components/ui/listStyles';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';

// props: visible, onSave, onClose, property_names, plus optional trip (edit mode), onDelete, default_property
function TripModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  const trip_id = props.trip ? props.trip.id : null;

  const [date_text, setDateText] = useState(todayString());
  const [property, setProperty] = useState('');
  const [miles, setMiles] = useState('');
  const [purpose, setPurpose] = useState('');

  // I fill the form each time it opens, with the trip being edited or with blank defaults
  useEffect(() => {
    if (!props.visible) {
      return;
    }
    const existing = props.trip;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filling or reloading state when this opens is the point, it runs once per open
    setDateText(existing ? existing.date : todayString());
    setProperty(existing ? existing.property : props.default_property || '');
    setMiles(existing ? String(existing.miles) : '');
    setPurpose(existing ? existing.purpose || '' : '');
  }, [props.visible, trip_id]);

  // I check the miles and property first so an empty trip never gets saved
  function handleSave() {
    const parsed_miles = parseFloat(miles);
    if (isNaN(parsed_miles) || parsed_miles <= 0) {
      Alert.alert('Enter the miles', 'Type the miles driven, greater than zero.');
      return;
    }
    if (property.trim() === '') {
      Alert.alert('Add a property', 'Pick a property or type one in.');
      return;
    }
    props.onSave({
      date: date_text,
      property: property.trim(),
      miles: parsed_miles,
      purpose: purpose.trim(),
    });
  }

  const property_names = props.property_names || [];

  return (
    <Modal
      visible={props.visible}
      supportedOrientations={modal_orientations}
      transparent
      animationType={reduce_motion ? 'none' : 'slide'}
      onRequestClose={props.onClose}
    >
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
            <Text style={styles.heading}>{props.trip ? 'Edit Trip' : 'Add Trip'}</Text>

            <Text style={styles.label}>Date</Text>
            <DateField value={date_text} onChange={setDateText} />

            <Text style={styles.label}>Property</Text>
            {property_names.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chip_row}
              >
                {property_names.map((name) => (
                  <Pressable
                    key={name}
                    onPress={() => setProperty(name)}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={[styles.chip, property === name && styles.chip_active]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: property === name }}
                  >
                    <Text style={styles.chip_text}>{name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
            <TextInput
              style={[styles.input, styles.input_after_chips]}
              placeholder="Pick one above or type a property"
              placeholderTextColor={COLORS.text_muted}
              value={property}
              onChangeText={setProperty}
            />

            <Text style={styles.label}>Miles driven</Text>
            <TextInput
              style={styles.input}
              placeholder="Round trip, e.g. 14.5"
              placeholderTextColor={COLORS.text_muted}
              keyboardType="decimal-pad"
              value={miles}
              onChangeText={setMiles}
            />

            <Text style={styles.label}>Purpose</Text>
            <TextInput
              style={styles.input}
              placeholder="Why did you go?"
              placeholderTextColor={COLORS.text_muted}
              value={purpose}
              onChangeText={setPurpose}
            />

            <View style={styles.button_row}>
              <PrimaryButton
                variant="secondary"
                title="Cancel"
                onPress={props.onClose}
                style={styles.cancel_button}
              />
              <PrimaryButton
                variant="primary"
                title="Save"
                onPress={handleSave}
                style={styles.save_button}
              />
            </View>
            {props.trip && props.onDelete && (
              <View style={styles.button_row}>
                <PrimaryButton
                  variant="destructive"
                  title="Delete Trip"
                  icon="trash-outline"
                  onPress={props.onDelete}
                  style={styles.delete_button}
                />
              </View>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoider>
    </Modal>
  );
}

export default TripModal;

const styles = themedStyles((COLORS) => ({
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
  label: {
    ...TYPE.label,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  input: {
    ...list_styles.field_input,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  input_after_chips: {
    marginTop: SPACING.sm,
  },
  chip_row: {
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  chip: {
    ...list_styles.chip,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  chip_active: {
    ...list_styles.chip_active,
  },
  chip_text: {
    ...list_styles.chip_text,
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
  delete_button: {
    flex: 1,
    marginHorizontal: 0,
  },
}));
