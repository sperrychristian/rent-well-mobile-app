import { View, Text, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from './PrimaryButton';
import { COLORS, SPACING, TYPE, RADIUS } from '../constants/theme';
import { themedStyles } from '../util/themedStyles';

// assignment 14: the inline note when the camera, the photo library, or location is turned down
// it says why the app wants it and what still works, and when the phone won't ask again it adds Open Settings
// props: message, show_settings, onDismiss (optional, adds a Got it button), testID
function PermissionNotice(props) {
  if (!props.message) {
    return null;
  }

  // once the phone stops asking, the app can't show the system prompt again, so the only way back is the
  // app's own page in Settings. I only offer this then, since before that the next tap just asks again
  function openSettings() {
    Linking.openSettings().catch((error) => console.log('Could not open Settings', error.message));
  }

  // an alert with a polite live region, so VoiceOver and TalkBack read the reason out when it shows up
  return (
    <View
      style={styles.box}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={props.testID}
    >
      <View style={styles.text_row}>
        <Ionicons name="information-circle-outline" size={20} color={COLORS.warning_text} />
        <Text style={styles.text}>{props.message}</Text>
      </View>
      {props.show_settings || props.onDismiss ? (
        <View style={styles.button_row}>
          {props.show_settings ? (
            <PrimaryButton
              title="Open Settings"
              icon="settings-outline"
              variant="secondary"
              size="small"
              onPress={openSettings}
              style={styles.button}
            />
          ) : null}
          {props.onDismiss ? (
            <PrimaryButton
              title="Got it"
              variant="tertiary"
              size="small"
              onPress={props.onDismiss}
              style={styles.button}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default PermissionNotice;

const styles = themedStyles((COLORS) => ({
  box: {
    backgroundColor: COLORS.warning_tint,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  text_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'flex-start',
  },
  text: {
    ...TYPE.body_small,
    color: COLORS.warning_text,
    flex: 1,
  },
  button_row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  button: {
    marginHorizontal: 0,
  },
}));
