import { useState, useRef } from 'react';
import { Modal, View, Text, TextInput, ScrollView, Alert } from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import { checklist_types } from '../data/checklistTemplates';
import { COLORS, SPACING, TYPE } from '../../../constants/theme';
import { list_styles } from '../../../components/ui/listStyles';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';
import ChoiceChips, { choicesFrom } from '../../../components/forms/ChoiceChips';
import SegmentedControl from '../../../components/ui/SegmentedControl';

// props: visible, property_names, move_ins (signed move-in checklists), onCreate, onClose
// onCreate gets property, type, tenant, and move_in_id (null for a blank template)
// the screen gives it a new key each time it opens, so it starts as a blank form without an effect
// the Start from chips need a key for the blank template, move-in ids never look like this
const blank_key = '__blank__';

function NewChecklistModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  const [type, setType] = useState('Move-In');
  const [property, setProperty] = useState('');
  const [tenant, setTenant] = useState('');
  const [move_in_id, setMoveInId] = useState(null);

  // picks Move-In or Move-Out, and a move-in clears the starting move-in since it can't have one
  function chooseType(option) {
    setType(option);
    // a move-in can't start from another move-in
    if (option === 'Move-In') {
      setMoveInId(null);
    }
  }

  // picking a move-in fills in its property and tenant so they match
  function chooseMoveIn(move_in) {
    if (move_in === null) {
      setMoveInId(null);
      return;
    }
    setMoveInId(move_in.id);
    setProperty(move_in.property);
    setTenant(move_in.tenant || '');
  }

  // the Start from chips hand back a key, so this turns it back into the move-in (or the blank template)
  function chooseStart(key) {
    chooseMoveIn(key === blank_key ? null : move_ins.find((move_in) => move_in.id === key) || null);
  }

  // makes the checklist once a property is picked or typed in
  function handleCreate() {
    if (property.trim() === '') {
      Alert.alert('Add a property', 'Pick a property or type one in.');
      return;
    }
    props.onCreate({
      property: property.trim(),
      type: type,
      tenant: tenant.trim(),
      move_in_id: type === 'Move-Out' ? move_in_id : null,
    });
  }

  const property_names = props.property_names || [];
  const move_ins = props.move_ins || [];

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
              <Text style={styles.heading}>New Checklist</Text>

              <Text style={styles.label}>Type</Text>
              {/* two options that rule each other out, so the outlined segmented box from the choice rule */}
              <SegmentedControl
                variant="choice"
                label="Type"
                options={checklist_types.map((option) => ({ value: option, label: option }))}
                value={type}
                onChange={chooseType}
                style={styles.choice_group}
              />

              {/* a move-out can copy a signed move-in so the conditions can be compared */}
              {type === 'Move-Out' && (
                <View>
                  <Text style={styles.label}>Start from</Text>
                  <ChoiceChips
                    accessibilityLabel="Start from"
                    options={[
                      { key: blank_key, label: 'Blank template' },
                      ...move_ins.map((move_in) => ({
                        key: move_in.id,
                        label:
                          'Move-in, ' +
                          move_in.property +
                          (move_in.tenant ? ', ' + move_in.tenant : '') +
                          ', ' +
                          move_in.signed_on,
                      })),
                    ]}
                    selected={move_in_id === null ? blank_key : move_in_id}
                    onSelect={chooseStart}
                    style={styles.choice_group}
                  />
                  {move_ins.length === 0 && (
                    <Text style={styles.helper_block}>
                      Sign a move-in checklist first to compare against it.
                    </Text>
                  )}
                </View>
              )}

              <Text style={styles.label}>Property</Text>
              {property_names.length > 0 && (
                <ChoiceChips
                  accessibilityLabel="Property"
                  options={choicesFrom(property_names)}
                  selected={property}
                  onSelect={setProperty}
                  style={styles.choice_group}
                />
              )}
              <TextInput
                style={styles.input}
                placeholder="Pick one above or type an address"
                placeholderTextColor={COLORS.text_muted}
                value={property}
                onChangeText={setProperty}
              />

              <Text style={styles.label}>Tenant (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Tenant name"
                placeholderTextColor={COLORS.text_muted}
                value={tenant}
                onChangeText={setTenant}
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
                  title="Create"
                  onPress={handleCreate}
                  style={styles.save_button}
                />
              </View>
            </Card>
          </ScrollView>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

export default NewChecklistModal;

const styles = themedStyles((COLORS) => ({
  choice_group: {
    marginBottom: SPACING.sm,
  },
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
    marginBottom: SPACING.md,
  },
  label: {
    ...TYPE.label,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  helper_block: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginBottom: SPACING.sm,
  },
  input: {
    ...list_styles.field_input,
    padding: SPACING.sm,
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
