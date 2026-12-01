import { Pressable, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SIZES, RADIUS, SPACING, TYPE } from '../../constants/theme';
import { themedStyles } from '../../util/themedStyles';

// Phase 3: the "Continue with Google" button, the same height and pill as the Apple button above it
// props: onPress, disabled
function GoogleButton(props) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      accessibilityState={{ disabled: !!props.disabled }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Ionicons name="logo-google" size={SIZES.icon} color={styles.text.color} />
      <Text style={styles.text}>Continue with Google</Text>
    </Pressable>
  );
}

export default GoogleButton;

const styles = themedStyles((COLORS) => ({
  button: {
    height: SIZES.button_medium,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: COLORS.border_strong,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  pressed: {
    backgroundColor: COLORS.surface_raised,
  },
  text: {
    ...TYPE.button,
    color: COLORS.text,
  },
}));
