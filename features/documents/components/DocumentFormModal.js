import { useState, useEffect, useRef } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, Switch, Alert } from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
import { Ionicons } from '@expo/vector-icons';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import DateField from '../../../components/DateField';
import { COLORS, SPACING, FONTS, TYPE, RADIUS, BORDER, SIZES } from '../../../constants/theme';
import { document_categories, dated_categories } from '../../../data/documentOptions';
import { todayString } from '../../../util/formatDate';
import { addPeriod } from '../../../util/recurring';
import { pickDocument } from '../utils/documentFiles';
import { nameFromFile, iconFor, formatSize } from '../utils/documentHelpers';
import { list_styles } from '../../../components/ui/listStyles';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';

// props: visible, onSave, onClose, plus optional document (edit mode), initial_file (a scan taken first),
// default_name, default_category, default_property, and property_names
// onSave gets the document fields and the newly picked file, which is null when the file didn't change
function DocumentFormModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  const document_id = props.document ? props.document.id : null;
  const is_editing = !!props.document;

  const [new_file, setNewFile] = useState(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Lease');
  const [property, setProperty] = useState('');
  const [tenant, setTenant] = useState('');
  const [has_end_date, setHasEndDate] = useState(true);
  const [expires_on, setExpiresOn] = useState(todayString());
  const [notes, setNotes] = useState('');
  const [shared_with_tenant, setSharedWithTenant] = useState(false);

  // I fill the form each time it opens, with the document being edited or with blank defaults
  useEffect(() => {
    if (!props.visible) {
      return;
    }
    const existing = props.document;
    const start_file = existing ? null : props.initial_file || null;
    const start_category = existing ? existing.category : props.default_category || 'Lease';
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filling or reloading state when this opens is the point, it runs once per open
    setNewFile(start_file);
    setName(
      existing
        ? existing.name
        : props.default_name || (start_file ? nameFromFile(start_file.file_name) : ''),
    );
    setCategory(start_category);
    setProperty(existing ? existing.property : props.default_property || '');
    setTenant(existing ? existing.tenant || '' : '');
    // leases start with an end date on, addendums start with it off
    setHasEndDate(existing ? !!existing.expires_on : start_category === 'Lease');
    setExpiresOn(
      existing && existing.expires_on ? existing.expires_on : addPeriod(todayString(), 'Yearly'),
    );
    setNotes(existing ? existing.notes || '' : '');
    setSharedWithTenant(existing ? !!existing.shared_with_tenant : false);
  }, [props.visible, document_id]);

  // switching to Lease turns the end date on and switching to Addendum turns it off, picking the same one again changes nothing
  function chooseCategory(option) {
    if (option === category) {
      return;
    }
    setCategory(option);
    if (option === 'Lease') {
      setHasEndDate(true);
    } else if (option === 'Addendum') {
      setHasEndDate(false);
    }
  }

  // picks a file to attach, and a cancel just keeps what was there
  async function chooseFile() {
    try {
      const picked = await pickDocument();
      if (!picked) {
        return;
      }
      setNewFile(picked);
      // the file name is a good starting name, but I don't overwrite one that's already typed
      if (name.trim() === '') {
        setName(nameFromFile(picked.file_name));
      }
    } catch (error) {
      console.log('Could not pick a file', error);
      Alert.alert('Could not open files', 'The file picker could not be opened.');
    }
  }

  // I check everything first so a document never gets saved without a file, name, or property
  function handleSave() {
    if (!is_editing && !new_file && !props.records_only) {
      Alert.alert('Pick a file', 'Choose the file this document is for.');
      return;
    }
    if (name.trim() === '') {
      Alert.alert('Add a name', 'Give the document a short name, like Lease, Unit 2.');
      return;
    }
    if (property.trim() === '') {
      Alert.alert('Add a property', 'Pick a property or type one in.');
      return;
    }
    const uses_end_date = dated_categories.includes(category) && has_end_date;
    props.onSave(
      {
        name: name.trim(),
        category: category,
        property: property.trim(),
        tenant: tenant.trim(),
        expires_on: uses_end_date ? expires_on : null,
        notes: notes.trim(),
        shared_with_tenant: shared_with_tenant,
      },
      new_file,
    );
  }

  const property_names = props.property_names || [];
  // the file row shows the new pick if there is one, otherwise the file already on the document
  const shown_file = new_file || (props.document && !props.document.sample ? props.document : null);
  const is_sample = is_editing && props.document.sample && !new_file;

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
          {/* scroll view keeps Save reachable when the form is taller than the screen or the keyboard is open */}
          <ScrollView
            ref={keyboard_scroll_ref}
            contentContainerStyle={styles.scroll_content}
            keyboardShouldPersistTaps="handled"
          >
            <Card>
              <Text style={styles.heading}>{is_editing ? 'Edit Document' : 'Add Document'}</Text>

              {/* milestone 2: a Firebase landlord saves the record only, files wait for Firebase Storage */}
              {props.records_only ? (
                <Text style={styles.helper_block}>
                  Saved as a record. Files can be attached once the server can store documents.
                </Text>
              ) : null}
              {!props.records_only && <Text style={styles.label}>File</Text>}
              {!props.records_only && shown_file && (
                <View style={styles.file_row}>
                  <Ionicons name={iconFor(shown_file.mime_type)} size={22} color={COLORS.text} />
                  <View style={styles.file_text}>
                    <Text style={styles.file_name} numberOfLines={1}>
                      {shown_file.file_name}
                    </Text>
                    <Text style={styles.helper}>{formatSize(shown_file.size)}</Text>
                  </View>
                </View>
              )}
              {!props.records_only && is_sample && (
                <Text style={styles.helper_block}>
                  Sample document, pick a file to attach a real one.
                </Text>
              )}
              {!props.records_only && (
                <PrimaryButton
                  variant="secondary"
                  title={shown_file ? 'Replace File' : 'Choose File'}
                  icon="folder-open-outline"
                  onPress={chooseFile}
                  style={styles.file_button}
                />
              )}
              {!props.records_only && (
                <Text style={styles.helper_block}>PDF, image, or Word file, up to 25 MB.</Text>
              )}

              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Lease, Unit 2"
                placeholderTextColor={COLORS.text_muted}
                value={name}
                onChangeText={setName}
              />

              <Text style={styles.label}>Category</Text>
              <View style={styles.wrap_row}>
                {document_categories.map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => chooseCategory(option)}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={[styles.chip, category === option && styles.chip_active]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: category === option }}
                  >
                    <Text style={styles.chip_text}>{option}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Property</Text>
              {property_names.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.chip_scroll}
                  contentContainerStyle={styles.chip_row}
                >
                  {property_names.map((option) => (
                    <Pressable
                      key={option}
                      onPress={() => setProperty(option)}
                      hitSlop={{ top: 8, bottom: 8 }}
                      style={[styles.chip, property === option && styles.chip_active]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: property === option }}
                    >
                      <Text style={styles.chip_text}>{option}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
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

              {/* only leases and addendums run out, so only they get an end date */}
              {dated_categories.includes(category) && (
                <View>
                  <View style={styles.switch_row}>
                    <Text style={[styles.label, styles.switch_text]}>Has an end date</Text>
                    <Switch
                      value={has_end_date}
                      onValueChange={setHasEndDate}
                      trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                    />
                  </View>
                  {has_end_date && <DateField value={expires_on} onChange={setExpiresOn} />}
                </View>
              )}

              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, styles.notes_input]}
                placeholder="Anything worth remembering"
                placeholderTextColor={COLORS.text_muted}
                multiline
                value={notes}
                onChangeText={setNotes}
              />

              {/* just a flag for now, the tenant side will read it later */}
              <View style={styles.switch_row}>
                <Text style={[styles.label, styles.switch_text]}>Share with tenant</Text>
                <Switch
                  value={shared_with_tenant}
                  onValueChange={setSharedWithTenant}
                  trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                />
              </View>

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
            </Card>
          </ScrollView>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

export default DocumentFormModal;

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
    marginBottom: SPACING.md,
  },
  label: {
    ...TYPE.label,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  helper: {
    ...TYPE.caption,
    color: COLORS.text_muted,
  },
  helper_block: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginBottom: SPACING.sm,
  },
  file_row: {
    backgroundColor: COLORS.surface_sunken,
    borderRadius: RADIUS.md,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  file_text: {
    flex: 1,
  },
  file_name: {
    color: COLORS.text,
    fontFamily: FONTS.body_bold,
    fontSize: TYPE.body_small.fontSize,
  },
  file_button: {
    marginHorizontal: 0,
    marginBottom: SPACING.sm,
  },
  input: {
    ...list_styles.field_input,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  notes_input: {
    minHeight: SIZES.touch + SPACING.lg + SPACING.xs,
    textAlignVertical: 'top',
  },
  // without this the horizontal list grows to fill the spare height and the chips stretch with it
  chip_scroll: {
    flexGrow: 0,
  },
  chip_row: {
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  wrap_row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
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
  switch_row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  switch_text: {
    ...TYPE.body_small,
    color: COLORS.text,
    flex: 1,
    marginBottom: 0,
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
