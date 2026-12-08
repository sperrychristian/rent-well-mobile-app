import { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  StyleSheet,
  Alert,
} from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
import { Ionicons } from '@expo/vector-icons';
import { pickPhotos } from '../../../util/photoPicker';
import PermissionNotice from '../../../components/PermissionNotice';
import ButtonRow from '../../../components/ui/ButtonRow';
import { maxReceipts, receiptDeniedMessage } from '../utils/expenseReceipts';
// the pop-up forms share the sheet look from components/ui, the JSX still says Card
import Card from '../../../components/ui/ModalCard';
import PrimaryButton from '../../../components/PrimaryButton';
import DateField from '../../../components/DateField';
import { COLORS, SPACING, TYPE, RADIUS, SIZES } from '../../../constants/theme';
import { useExpenses } from '../../../store/ExpensesContext';
import { todayString } from '../../../util/formatDate';
import { list_styles } from '../../../components/ui/listStyles';
import CurrencyInput from '../../../components/ui/CurrencyInput';
import ChoiceChips, { choicesFrom } from '../../../components/forms/ChoiceChips';
import SegmentedControl from '../../../components/ui/SegmentedControl';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import ReceiptImage from '../../../components/ReceiptImage';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';
import InlineSheet from '../../../components/ui/InlineSheet';
import { use_inline_sheets } from '../../../constants/features';

// milestone 3 follow-ups: the form draws inside the screen (InlineSheet) so the Android keyboard can push it
// up, or in a native Modal window when use_inline_sheets in constants/features.js is turned off
const SheetHost = use_inline_sheets ? InlineSheet : Modal;

const repeat_options = ['None', 'Monthly', 'Yearly'];

// props: visible, onSave, onClose, plus optional expense (edit mode), onDelete, default_property, property_names,
// initial_receipts (a receipt photo taken first), and allow_extras (shows repeat and split, only the Expenses screen turns it on)
function AddExpenseModal(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide or fade
  const reduce_motion = useReduceMotion();
  const expense_id = props.expense ? props.expense.id : null;
  const is_editing = !!props.expense;
  // real mode saves to the server, which has its own category and payment lists and no repeat or billback
  const expense_options = useExpenses();
  const is_remote = expense_options.is_remote;

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Repairs');
  const [date_text, setDateText] = useState(todayString());
  const [property, setProperty] = useState('');
  const [vendor, setVendor] = useState('');
  const [payment_method, setPaymentMethod] = useState('Card');
  const [is_capital, setIsCapital] = useState(false);
  const [billed_to_tenant, setBilledToTenant] = useState(false);
  const [recovered_text, setRecoveredText] = useState('');
  const [repeat, setRepeat] = useState('None');
  const [split_on, setSplitOn] = useState(false);
  const [split_properties, setSplitProperties] = useState([]);
  const [notes, setNotes] = useState('');
  const [receipts, setReceipts] = useState([]);
  // which receipt is open full size, null means none
  const [full_receipt, setFullReceipt] = useState(null);
  // final demo pass: the inline note when the camera or library is turned down, null when there's none
  const [photo_notice, setPhotoNotice] = useState(null);
  // the server keeps one receipt per expense, the demo keeps as many as you add
  const receipt_limit = maxReceipts(is_remote);

  // I fill the form each time it opens, with the expense being edited or with blank defaults
  useEffect(() => {
    if (!props.visible) {
      return;
    }
    const existing = props.expense;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filling or reloading state when this opens is the point, it runs once per open
    setAmount(existing ? String(existing.amount) : '');
    setCategory(existing ? existing.category : 'Repairs');
    setDateText(existing ? existing.date : todayString());
    setProperty(existing ? existing.property : props.default_property || '');
    setVendor(existing ? existing.vendor || '' : '');
    setPaymentMethod(existing ? existing.payment_method || 'Card' : 'Card');
    setIsCapital(existing ? !!existing.is_capital : false);
    setBilledToTenant(existing ? !!existing.billed_to_tenant : false);
    setRecoveredText(existing && existing.recovered ? String(existing.recovered) : '');
    setRepeat('None');
    setSplitOn(false);
    setSplitProperties([]);
    setNotes(existing ? existing.notes || '' : '');
    setReceipts(existing ? existing.receipts || [] : props.initial_receipts || []);
    setFullReceipt(null);
    setPhotoNotice(null);
  }, [props.visible, expense_id]);

  // final demo pass: util/photoPicker.js asks for the permission right before each picker opens, a cancel does
  // nothing, and a no shows the reason inline (with Open Settings once the phone won't ask again)
  function handlePicked(result) {
    if (result.status === 'denied') {
      setPhotoNotice({
        message: receiptDeniedMessage(result.source, result.can_ask_again),
        show_settings: !result.can_ask_again,
      });
      return [];
    }
    if (result.status === 'error') {
      setPhotoNotice({ message: result.message, show_settings: false });
      return [];
    }
    setPhotoNotice(null);
    return result.status === 'picked' ? result.assets.map((asset) => asset.uri) : [];
  }

  // adds picked photos up to the limit (one in real mode)
  function addReceipts(uris) {
    setReceipts((current) => [...current, ...uris].slice(0, receipt_limit));
  }

  // I have to ask for camera permission before the camera can open
  async function takePhoto() {
    addReceipts(handlePicked(await pickPhotos('camera', { quality: 0.7 })));
  }

  // the library lets me pick several receipts at once
  async function choosePhotos() {
    addReceipts(
      handlePicked(
        await pickPhotos('library', {
          mediaTypes: ['images'],
          allowsMultipleSelection: !is_remote,
          selectionLimit: is_remote ? 1 : 0,
          quality: 0.7,
        }),
      ),
    );
  }

  // takes one receipt photo off the form
  function removeReceipt(index) {
    setReceipts((current) => current.filter((uri, uri_index) => uri_index !== index));
  }

  // tapping a property in the split list adds it or takes it back out
  function toggleSplitProperty(name) {
    setSplitProperties((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name],
    );
  }

  // I check everything first so a bad amount or an empty property never gets saved
  function handleSave() {
    const use_split = props.allow_extras && !is_editing && split_on;

    const parsed_amount = parseFloat(amount);
    if (isNaN(parsed_amount) || parsed_amount <= 0) {
      Alert.alert('Enter an amount', 'Type a dollar amount greater than zero.');
      return;
    }
    if (use_split) {
      if (split_properties.length < 2) {
        Alert.alert('Pick two or more properties', 'A split needs at least two properties.');
        return;
      }
    } else if (property.trim() === '') {
      Alert.alert('Add a property', 'Pick a property or type one in.');
      return;
    }

    // recovered only counts when the expense is billed to a tenant, and it can't be more than the expense itself
    let parsed_recovered = 0;
    if (billed_to_tenant && !use_split && recovered_text.trim() !== '') {
      parsed_recovered = parseFloat(recovered_text);
      if (isNaN(parsed_recovered) || parsed_recovered < 0 || parsed_recovered > parsed_amount) {
        Alert.alert(
          'Check the recovered amount',
          'It has to be between zero and the expense amount.',
        );
        return;
      }
    }

    props.onSave({
      amount: parsed_amount,
      category: category,
      date: date_text,
      property: use_split ? '' : property.trim(),
      vendor: vendor.trim(),
      payment_method: payment_method,
      is_capital: is_capital,
      billed_to_tenant: use_split ? false : billed_to_tenant,
      recovered: parsed_recovered,
      notes: notes.trim(),
      receipts: receipts,
      repeat: props.allow_extras && !is_editing && !use_split ? repeat : 'None',
      split_properties: use_split ? split_properties : null,
    });
  }

  // Cancel just closes the form, nothing was saved yet
  function handleCancel() {
    props.onClose();
  }

  // on the server an expense belongs to one of the landlord's properties (or none), so those are the choices
  const property_names = is_remote ? expense_options.property_names : props.property_names || [];
  const show_extras = props.allow_extras && !is_editing;
  const splitting = show_extras && split_on;

  return (
    <SheetHost
      visible={props.visible}
      supportedOrientations={modal_orientations}
      transparent
      animationType={reduce_motion ? 'none' : 'slide'}
      onRequestClose={handleCancel}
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
              <Text style={styles.heading}>{is_editing ? 'Edit Expense' : 'Add Expense'}</Text>

              <Text style={styles.label}>Amount</Text>
              <CurrencyInput
                style={styles.input}
                placeholder="e.g. 45.00"
                value={amount}
                onChangeText={setAmount}
              />

              <Text style={styles.label}>Category</Text>
              {/* milestone 3 device fixes: the shared chips from the choice rule, outlined with a check */}
              <ChoiceChips
                accessibilityLabel="Category"
                options={choicesFrom(expense_options.categories)}
                selected={category}
                onSelect={setCategory}
                style={styles.choice_group}
                testID="expense-category"
              />

              {/* the server calls it tax deductible, which is the same switch the other way around */}
              {is_remote ? (
                <View style={styles.switch_row}>
                  <View style={styles.switch_text}>
                    <Text style={styles.label}>Tax deductible</Text>
                    <Text style={styles.helper}>
                      Turn this off for capital improvements like a new roof, which are usually
                      depreciated instead. Ask your accountant if you are not sure.
                    </Text>
                  </View>
                  <Switch
                    value={!is_capital}
                    onValueChange={(value) => setIsCapital(!value)}
                    trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                    accessibilityLabel="Tax deductible"
                  />
                </View>
              ) : (
                <View style={styles.switch_row}>
                  <View style={styles.switch_text}>
                    <Text style={styles.label}>Capital improvement</Text>
                    <Text style={styles.helper}>
                      Repairs are deducted the year they happen. Improvements like a new roof or
                      appliance are usually depreciated over several years. Ask your accountant if
                      you are not sure.
                    </Text>
                  </View>
                  <Switch
                    value={is_capital}
                    onValueChange={setIsCapital}
                    trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                  />
                </View>
              )}

              {show_extras && (
                <View style={styles.switch_row}>
                  <View style={styles.switch_text}>
                    <Text style={styles.label}>Split across properties</Text>
                    <Text style={styles.helper}>
                      Splits the amount equally. Each property gets its own expense.
                    </Text>
                  </View>
                  <Switch
                    value={split_on}
                    onValueChange={setSplitOn}
                    trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                  />
                </View>
              )}

              <Text style={styles.label}>
                {splitting ? 'Properties to split across' : 'Property'}
              </Text>
              {property_names.length > 0 &&
                (splitting ? (
                  <ChoiceChips
                    multiple
                    accessibilityLabel="Properties to split across"
                    options={choicesFrom(property_names)}
                    selected={split_properties}
                    onSelect={toggleSplitProperty}
                    style={styles.choice_group}
                    testID="expense-split-properties"
                  />
                ) : (
                  <ChoiceChips
                    accessibilityLabel="Property"
                    options={choicesFrom(property_names)}
                    selected={property}
                    onSelect={setProperty}
                    style={styles.choice_group}
                    testID="expense-property"
                  />
                ))}
              {!splitting && (
                <TextInput
                  style={[styles.input, styles.input_after_chips]}
                  placeholder="Pick one above or type a property"
                  placeholderTextColor={COLORS.text_muted}
                  value={property}
                  onChangeText={setProperty}
                />
              )}

              <Text style={[styles.label, styles.label_gap]}>Date</Text>
              <DateField value={date_text} onChange={setDateText} />

              {show_extras && !splitting && !is_remote && (
                <View>
                  <Text style={styles.label}>Repeat</Text>
                  {/* three options that rule each other out, so the outlined segmented box */}
                  <SegmentedControl
                    variant="choice"
                    label="Repeat"
                    options={repeat_options.map((option) => ({ value: option, label: option }))}
                    value={repeat}
                    onChange={setRepeat}
                    style={styles.segment_gap}
                    testID="expense-repeat"
                  />
                  {repeat !== 'None' && (
                    <Text style={styles.helper_block}>
                      This saves today&apos;s expense and adds the next ones on their own. You can
                      pause or delete it under Recurring.
                    </Text>
                  )}
                </View>
              )}

              <Text style={styles.label}>Vendor</Text>
              <TextInput
                style={styles.input}
                placeholder="Who was paid?"
                placeholderTextColor={COLORS.text_muted}
                value={vendor}
                onChangeText={setVendor}
              />

              <Text style={styles.label}>Payment method</Text>
              <ChoiceChips
                accessibilityLabel="Payment method"
                options={choicesFrom(expense_options.payment_methods)}
                selected={payment_method}
                onSelect={setPaymentMethod}
                style={styles.choice_group}
                testID="expense-payment-method"
              />

              {!splitting && !is_remote && (
                <View>
                  <View style={styles.switch_row}>
                    <View style={styles.switch_text}>
                      <Text style={styles.label}>Billed to tenant</Text>
                      <Text style={styles.helper}>
                        For damage or extra costs you charge to a tenant or their deposit.
                      </Text>
                    </View>
                    <Switch
                      value={billed_to_tenant}
                      onValueChange={setBilledToTenant}
                      trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                    />
                  </View>
                  {billed_to_tenant && (
                    <CurrencyInput
                      style={styles.input}
                      placeholder="Amount recovered so far (e.g. 50.00)"
                      value={recovered_text}
                      onChangeText={setRecoveredText}
                    />
                  )}
                </View>
              )}

              <Text style={[styles.label, styles.label_gap]}>Notes</Text>
              <TextInput
                style={[styles.input, styles.notes_input]}
                placeholder="What was it for?"
                placeholderTextColor={COLORS.text_muted}
                multiline
                value={notes}
                onChangeText={setNotes}
              />

              {/* receipt photos wait for Firebase Storage, so a Firebase landlord's form leaves them out */}
              {/* final demo pass: they're back in both modes, real mode uploads the one photo after the save */}
              <Text style={styles.label}>{is_remote ? 'Receipt photo' : 'Receipts'}</Text>
              {receipts.length > 0 && (
                <View style={styles.wrap_row}>
                  {receipts.map((uri, index) => (
                    <View key={uri + index} style={styles.receipt_wrap}>
                      <Pressable
                        onPress={() => setFullReceipt(uri)}
                        accessibilityRole="imagebutton"
                        accessibilityLabel="Open photo"
                      >
                        <ReceiptImage value={uri} style={styles.receipt_thumb} />
                      </Pressable>
                      <Pressable
                        style={styles.remove_button}
                        onPress={() => removeReceipt(index)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Remove receipt"
                      >
                        <Ionicons
                          name="close-circle-outline"
                          size={22}
                          color={COLORS.danger_text}
                        />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
              {/* ButtonRow stacks the two when the labels don't fit side by side (narrow phone, big text) */}
              {receipts.length < receipt_limit && (
                <ButtonRow style={styles.photo_buttons}>
                  <PrimaryButton
                    variant="secondary"
                    title="Take a photo"
                    icon="camera-outline"
                    onPress={takePhoto}
                    style={styles.small_button}
                  />
                  <PrimaryButton
                    variant="secondary"
                    title="Choose from library"
                    icon="image-outline"
                    onPress={choosePhotos}
                    style={styles.small_button}
                  />
                </ButtonRow>
              )}
              <PermissionNotice
                message={photo_notice ? photo_notice.message : ''}
                show_settings={photo_notice ? photo_notice.show_settings : false}
                onDismiss={() => setPhotoNotice(null)}
                testID="receipt-permission-notice"
              />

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
              {/* delete only shows when editing, and the screen offers an undo right after */}
              {is_editing && props.onDelete && (
                <View style={styles.button_row}>
                  <PrimaryButton
                    variant="destructive"
                    title="Delete Expense"
                    icon="trash-outline"
                    onPress={props.onDelete}
                    style={styles.delete_button}
                  />
                </View>
              )}
            </Card>
          </ScrollView>
        </KeyboardAvoider>
        {/* full size receipt sits on top of the form, tapping anywhere closes it */}
        {full_receipt && (
          <Pressable
            style={styles.full_overlay}
            onPress={() => setFullReceipt(null)}
            accessibilityRole="button"
            accessibilityLabel="Close photo"
          >
            <ReceiptImage value={full_receipt} style={styles.full_photo} resizeMode="contain" />
          </Pressable>
        )}
      </View>
    </SheetHost>
  );
}

export default AddExpenseModal;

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
  label_gap: {
    marginTop: SPACING.sm,
  },
  helper: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginRight: SPACING.sm,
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
  input_after_chips: {
    marginTop: SPACING.sm,
  },
  notes_input: {
    minHeight: SIZES.touch + SPACING.lg + SPACING.xs,
    textAlignVertical: 'top',
  },
  choice_group: {
    marginBottom: SPACING.sm,
  },
  segment_gap: {
    marginBottom: SPACING.sm,
  },
  wrap_row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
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
  },
  receipt_wrap: {
    position: 'relative',
  },
  receipt_thumb: {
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
  photo_buttons: {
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
  full_overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.photo_backdrop,
    justifyContent: 'center',
  },
  full_photo: {
    width: '100%',
    height: '100%',
  },
}));
