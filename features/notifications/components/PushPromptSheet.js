import { useContext } from 'react';
import { Modal, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaInsetsContext, initialWindowMetrics } from 'react-native-safe-area-context';
import { SheetHandle, sheet_styles } from '../../../components/ui/sheet';
import Button from '../../../components/ui/Button';
import { useReduceMotion } from '../../../components/ui/useReduceMotion';
import { COLORS, SPACING, TYPE, SIZES } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import { modal_orientations } from '../../../util/orientation';

// Phase 5: the short "why" before the system's notification prompt, shown once per account after sign in
// the system prompt only comes up if Turn On is tapped, Not Now leaves it for Settings, Notifications
// props: visible, role, onAllow, onLater
function PushPromptSheet(props) {
  const reduce_motion = useReduceMotion();
  // it's drawn next to the navigator, outside its safe area, so it falls back to the window's insets
  const insets = useContext(SafeAreaInsetsContext) ||
    (initialWindowMetrics && initialWindowMetrics.insets) || { bottom: 0 };
  const reasons =
    props.role === 'tenant'
      ? 'New messages from your landlord, updates on your repair requests, rent reminders, and when a payment goes through or fails.'
      : 'New messages and repair requests from tenants, rent that comes in or runs late, and lease end dates.';
  return (
    <Modal
      visible={props.visible}
      supportedOrientations={modal_orientations}
      transparent
      animationType={reduce_motion ? 'none' : 'slide'}
      onRequestClose={props.onLater}
    >
      <View style={sheet_styles.backdrop}>
        <View style={styles.spacer} />
        <View style={[sheet_styles.sheet, { paddingBottom: insets.bottom + SPACING.md }]}>
          <SheetHandle />
          <Ionicons
            name="notifications-outline"
            size={SIZES.row_icon}
            color={COLORS.cta}
            style={styles.icon}
          />
          <Text style={styles.title} accessibilityRole="header">
            Turn on notifications?
          </Text>
          <Text style={styles.body}>{reasons}</Text>
          <Text style={styles.detail}>
            You pick which ones in Settings, Notifications. Nothing comes between 9pm and 8am unless
            it&apos;s urgent.
          </Text>
          <Button title="Turn On" onPress={props.onAllow} style={styles.button} />
          <Button
            variant="secondary"
            title="Not Now"
            onPress={props.onLater}
            style={styles.button}
          />
        </View>
      </View>
    </Modal>
  );
}

export default PushPromptSheet;

const styles = themedStyles((COLORS) => ({
  spacer: {
    flex: 1,
  },
  icon: {
    marginTop: SPACING.sm,
  },
  title: {
    ...TYPE.heading,
    color: COLORS.text,
    marginTop: SPACING.sm,
  },
  body: {
    ...TYPE.body,
    color: COLORS.text,
    marginTop: SPACING.sm,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginTop: SPACING.sm,
  },
  button: {
    marginTop: SPACING.md,
  },
}));
