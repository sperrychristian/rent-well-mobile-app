import { useRef } from 'react';
import { Modal, View, Text, ScrollView } from 'react-native';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
// the pop-up forms share the sheet look from components/ui
import ModalCard from '../../../components/ui/ModalCard';
import Button from '../../../components/ui/Button';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';

// the frame every payments form sits in: a sheet over a dim backdrop, a title and a line under it,
// the fields, a form-level error, and Cancel on the left with the main action on the right
// props: visible, title, subtitle, children, error, submit_label, submit_icon, submit_variant, busy,
//   onSubmit, onClose
// (submit_disabled greys out the main action, the rent reminder sheet uses it when nothing can be sent)
function FormSheet(props) {
  const keyboard_scroll_ref = useRef(null);
  // with Reduce Motion on the sheet just appears, no slide
  const reduce_motion = useReduceMotion();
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
            <ModalCard>
              <Text style={styles.heading} accessibilityRole="header">
                {props.title}
              </Text>
              {props.subtitle ? <Text style={styles.subtitle}>{props.subtitle}</Text> : null}
              {props.children}
              {props.error ? (
                <Text style={styles.error} accessibilityLiveRegion="polite">
                  {props.error}
                </Text>
              ) : null}
              <View style={styles.button_row}>
                <Button
                  variant="secondary"
                  title="Cancel"
                  onPress={props.onClose}
                  style={styles.button}
                />
                <Button
                  variant={props.submit_variant || 'primary'}
                  title={props.submit_label}
                  icon={props.submit_icon}
                  loading={props.busy}
                  disabled={props.submit_disabled}
                  onPress={props.onSubmit}
                  style={styles.button}
                />
              </View>
            </ModalCard>
          </ScrollView>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

export default FormSheet;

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
  },
  subtitle: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginTop: SPACING.xxs,
    marginBottom: SPACING.md,
  },
  error: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.danger_text,
    marginTop: SPACING.xs,
  },
  button_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  button: {
    flex: 1,
    marginHorizontal: 0,
  },
}));
