import { useState, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  Image,
  StyleSheet,
  Alert,
} from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
import { Ionicons } from '@expo/vector-icons';
import { ImagePicker } from '../../../util/systemPickers';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import { conditions } from '../data/checklistTemplates';
import { itemGotWorse } from '../utils/checklistHelpers';
import { getPhotoUri, saveChecklistPhoto, deleteChecklistPhoto } from '../utils/checklistPhotos';
import {
  COLORS,
  SPACING,
  FONTS,
  TYPE,
  RADIUS,
  BORDER,
  SIZES,
  themed,
} from '../../../constants/theme';
import { list_styles } from '../../../components/ui/listStyles';
import { chip_icon_size } from '../../../components/ui/Chip';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';

const max_photos = 3;

// one color per condition so they're easy to spot
// (the fintech pass: soft tints, the picked chip also gets its condition's darker border and ink text)
const condition_colors = themed((COLORS) => ({
  Good: COLORS.success_tint,
  Fair: COLORS.warning_tint,
  Poor: COLORS.danger_tint,
}));
const condition_borders = themed((COLORS) => ({
  Good: COLORS.success,
  Fair: COLORS.warning,
  Poor: COLORS.danger,
}));

// props: visible, item, locked, in_demo, onSave, onDelete, onClose
// onSave gets the changed fields, a locked (signed) checklist only shows the item and can't change it
function ChecklistItemModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  // the screen gives it a new key each time it opens, so these start from the item without an effect
  const [done, setDone] = useState(props.item ? props.item.done : false);
  const [condition, setCondition] = useState(props.item ? props.item.condition : null);
  const [note, setNote] = useState(props.item ? props.item.note || '' : '');
  const [photos, setPhotos] = useState(props.item ? props.item.photos || [] : []);
  const [full_photo, setFullPhoto] = useState(null);
  // photos copied in while the modal is open, they get deleted again if it's cancelled
  const added_photos = useRef([]);

  if (!props.item) {
    return null;
  }

  const locked = props.locked;
  const has_move_in = !!(props.item.move_in_condition || props.item.move_in_note);
  const got_worse = itemGotWorse({ move_in_condition: props.item.move_in_condition, condition });

  // tapping the chosen condition again clears it, meters and keys don't need one
  function chooseCondition(option) {
    setCondition(condition === option ? null : option);
  }

  // saves the picked photo into the checklist folder and remembers it was new, so Cancel can delete it
  async function keepPhoto(asset) {
    try {
      const stored_name = await saveChecklistPhoto(asset.uri, props.in_demo);
      added_photos.current.push(stored_name);
      setPhotos((current) => [...current, stored_name]);
    } catch (error) {
      console.log('Could not save checklist photo', error);
      Alert.alert('Could not save the photo', 'The photo could not be copied into the app.');
    }
  }

  // I have to ask for camera permission before the camera can open
  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera access needed', 'Allow camera access in settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled) {
      await keepPhoto(result.assets[0]);
    }
  }

  // the library only lets me pick as many as there's room for
  async function choosePhotos() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: max_photos - photos.length,
      quality: 0.7,
    });
    if (result.canceled) {
      return;
    }
    for (const asset of result.assets.slice(0, max_photos - photos.length)) {
      await keepPhoto(asset);
    }
  }

  // takes a photo off the item, the file itself goes when the item is saved
  function removePhoto(stored_name) {
    setPhotos((current) => current.filter((name) => name !== stored_name));
  }

  // photos added this time get deleted, the saved ones stay since nothing changed
  function handleCancel() {
    added_photos.current.forEach((stored_name) => deleteChecklistPhoto(stored_name, props.in_demo));
    added_photos.current = [];
    props.onClose();
  }

  // any photo that was on the item before and got removed is deleted for good now
  function handleSave() {
    (props.item.photos || [])
      .filter((stored_name) => !photos.includes(stored_name))
      .forEach((stored_name) => deleteChecklistPhoto(stored_name, props.in_demo));
    // a photo added and then removed before saving goes too
    added_photos.current
      .filter((stored_name) => !photos.includes(stored_name))
      .forEach((stored_name) => deleteChecklistPhoto(stored_name, props.in_demo));
    added_photos.current = [];
    props.onSave({ done: done, condition: condition, note: note.trim(), photos: photos });
  }

  // I ask before deleting, since the item's photos go with it
  function confirmDelete() {
    Alert.alert('Delete item?', 'This removes "' + props.item.name + '" and its photos.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          // the context deletes the saved photos, I only clean up ones added this time
          added_photos.current.forEach((stored_name) =>
            deleteChecklistPhoto(stored_name, props.in_demo),
          );
          added_photos.current = [];
          props.onDelete();
        },
      },
    ]);
  }

  return (
    <Modal
      visible={props.visible}
      supportedOrientations={modal_orientations}
      transparent
      animationType={reduce_motion ? 'none' : 'slide'}
      onRequestClose={locked ? props.onClose : handleCancel}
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
              <Text style={styles.heading}>{props.item.name}</Text>
              {got_worse && (
                <View style={styles.worse_tag}>
                  <Ionicons name="trending-down-outline" size={14} color={COLORS.danger_text} />
                  <Text style={styles.worse_text}>Changed since move-in</Text>
                </View>
              )}

              {/* side by side so the move-in and the move-out can be compared at a glance */}
              {has_move_in && (
                <View style={styles.compare_row}>
                  <View style={styles.compare_box}>
                    <Text style={styles.label}>Move-in</Text>
                    <Text style={styles.compare_value}>
                      {props.item.move_in_condition || 'No condition'}
                    </Text>
                    {props.item.move_in_note ? (
                      <Text style={styles.helper}>{props.item.move_in_note}</Text>
                    ) : null}
                  </View>
                  <View style={styles.compare_box}>
                    <Text style={styles.label}>Now</Text>
                    <Text style={[styles.compare_value, got_worse && styles.worse_value]}>
                      {condition || 'Not set'}
                    </Text>
                    {note.trim() !== '' && <Text style={styles.helper}>{note.trim()}</Text>}
                  </View>
                </View>
              )}

              <View style={styles.switch_row}>
                <Text style={[styles.label, styles.switch_text]}>Done</Text>
                <Switch
                  value={done}
                  onValueChange={setDone}
                  trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                  disabled={locked}
                />
              </View>

              <Text style={styles.label}>Condition</Text>
              <View style={styles.wrap_row} accessibilityRole="radiogroup">
                {conditions.map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => chooseCondition(option)}
                    disabled={locked}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={[
                      styles.chip,
                      condition === option && {
                        backgroundColor: condition_colors[option],
                        borderColor: condition_borders[option],
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityLabel={option + ' condition'}
                    accessibilityState={{
                      selected: condition === option,
                      checked: condition === option,
                      disabled: locked,
                    }}
                  >
                    {/* milestone 3 device fixes: the picked condition gets a check too, so it isn't color only */}
                    {condition === option && (
                      <Ionicons
                        name="checkmark-outline"
                        size={chip_icon_size}
                        color={option === 'Fair' ? COLORS.on_light : COLORS.text}
                        style={styles.chip_check}
                      />
                    )}
                    <Text
                      style={[
                        styles.chip_text,
                        condition === option && styles.chip_text_active,
                        // Fair fills orange, so its words go dark to stay readable
                        condition === option && option === 'Fair' && styles.chip_text_on_light,
                      ]}
                    >
                      {option}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Note</Text>
              <TextInput
                style={[styles.input, styles.notes_input]}
                placeholder="Damage, reading, key count, anything worth noting"
                placeholderTextColor={COLORS.text_muted}
                multiline
                editable={!locked}
                value={note}
                onChangeText={setNote}
              />

              {/* milestone 2: photos wait for Firebase Storage, so a Firebase checklist leaves them out */}
              {!props.hide_photos && (
                <Text style={styles.label}>
                  Photos ({photos.length} of {max_photos})
                </Text>
              )}
              {!props.hide_photos && photos.length > 0 && (
                <View style={styles.wrap_row}>
                  {photos.map((stored_name) => (
                    <View key={stored_name} style={styles.photo_wrap}>
                      <Pressable
                        onPress={() => setFullPhoto(stored_name)}
                        accessibilityLabel="View photo"
                        accessibilityRole="button"
                      >
                        <Image
                          source={{ uri: getPhotoUri(stored_name, props.in_demo) }}
                          style={styles.photo_thumb}
                        />
                      </Pressable>
                      {!locked && (
                        <Pressable
                          style={styles.remove_button}
                          onPress={() => removePhoto(stored_name)}
                          hitSlop={12}
                          accessibilityRole="button"
                          accessibilityLabel="Remove photo"
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={22}
                            color={COLORS.danger_text}
                          />
                        </Pressable>
                      )}
                    </View>
                  ))}
                </View>
              )}
              {!props.hide_photos && !locked && photos.length < max_photos && (
                <View style={styles.button_row}>
                  <PrimaryButton
                    variant="secondary"
                    title="Camera"
                    icon="camera-outline"
                    onPress={takePhoto}
                    style={styles.small_button}
                  />
                  <PrimaryButton
                    variant="secondary"
                    title="Library"
                    icon="image-outline"
                    onPress={choosePhotos}
                    style={styles.small_button}
                  />
                </View>
              )}

              {locked ? (
                <View style={styles.button_row}>
                  <PrimaryButton
                    variant="secondary"
                    title="Close"
                    onPress={props.onClose}
                    style={styles.cancel_button}
                  />
                </View>
              ) : (
                <View>
                  <View style={styles.button_row}>
                    <PrimaryButton
                      variant="secondary"
                      title="Cancel"
                      onPress={handleCancel}
                      style={styles.cancel_button}
                    />
                    <PrimaryButton
                      variant="primary"
                      title="Save"
                      onPress={handleSave}
                      style={styles.save_button}
                    />
                  </View>
                  <PrimaryButton
                    variant="destructive"
                    title="Delete Item"
                    icon="trash-outline"
                    onPress={confirmDelete}
                    style={styles.delete_button}
                  />
                </View>
              )}
            </Card>
          </ScrollView>
        </KeyboardAvoider>

        {/* the full size photo sits on top of the form instead of opening a second modal */}
        {full_photo && (
          <Pressable
            style={styles.full_backdrop}
            onPress={() => setFullPhoto(null)}
            accessibilityRole="button"
            accessibilityLabel="Close photo"
          >
            <Image
              source={{ uri: getPhotoUri(full_photo, props.in_demo) }}
              style={styles.full_image}
              resizeMode="contain"
            />
            <Text style={styles.full_hint}>Tap to close</Text>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

export default ChecklistItemModal;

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
    marginBottom: SPACING.sm,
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
  worse_tag: {
    // the Hearth pass: terracotta words in a terracotta outline, no red block
    backgroundColor: 'transparent',
    borderWidth: BORDER.hairline,
    borderColor: COLORS.danger_text,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  worse_text: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    // terracotta like the outline (it was white on the see-through tag, so it didn't show)
    color: COLORS.danger_text,
  },
  compare_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  compare_box: {
    backgroundColor: COLORS.surface_sunken,
    borderRadius: RADIUS.md,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border,
    flex: 1,
    padding: SPACING.sm,
  },
  compare_value: {
    ...TYPE.subheading,
    fontFamily: TYPE.heading.fontFamily,
    color: COLORS.text,
    marginBottom: SPACING.xxs,
  },
  worse_value: {
    color: COLORS.danger_text,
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
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip_check: {
    marginRight: SPACING.xs,
  },
  chip_text: {
    ...list_styles.chip_text,
  },
  chip_text_active: {
    color: COLORS.text,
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
  photo_wrap: {
    position: 'relative',
  },
  photo_thumb: {
    borderRadius: RADIUS.md,
    width: 72,
    height: 72,
  },
  remove_button: {
    backgroundColor: COLORS.surface_raised,
    borderRadius: RADIUS.pill,
    position: 'absolute',
    top: -SPACING.sm,
    right: -SPACING.sm,
  },
  button_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  small_button: {
    flex: 1,
    marginHorizontal: 0,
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
    marginHorizontal: 0,
    marginTop: SPACING.sm,
  },
  full_backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.photo_backdrop,
    justifyContent: 'center',
    alignItems: 'center',
  },
  full_image: {
    width: '100%',
    height: '80%',
  },
  full_hint: {
    color: COLORS.on_photo,
    fontFamily: FONTS.body,
    marginTop: SPACING.sm,
  },
  chip_text_on_light: {
    color: COLORS.on_light,
  },
}));
