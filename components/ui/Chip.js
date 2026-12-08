import { Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, TYPE, RADIUS, BORDER, OPACITY } from '../../constants/theme';
import { themedStyles } from '../../util/themedStyles';

// a filter or choice chip, selected ones fill with the steel blue and get a check so it's not color only
// (the fintech pass: white with a hairline border, and a soft indigo tint with an indigo border when picked,
// so the screens' ink chip text stays readable whether it's picked or not)
// props: label, selected, onPress, icon, style, accessibilityLabel
// chips are short, so they get vertical hitSlop to reach the 44pt tap height
// milestone 3 device fixes (the choice rule in components/forms/ChoiceChips.js): every chip has a visible
// 1 point outline, the picked one fills with the brand green and gets a check, and the text never wraps
// past two lines. more props: role (button, radio, or checkbox, button by default), disabled, invalid,
// accessibilityHint, numberOfLines
function Chip(props) {
  const role = props.role || 'button';
  const state = { selected: !!props.selected, disabled: !!props.disabled };
  if (role === 'radio' || role === 'checkbox') {
    state.checked = !!props.selected;
  }
  return (
    <Pressable
      onPress={props.disabled ? undefined : props.onPress}
      disabled={props.disabled}
      hitSlop={chip_hit_slop}
      accessibilityRole={role}
      accessibilityLabel={props.accessibilityLabel || props.label}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={state}
      style={({ pressed }) => [
        styles.chip,
        props.selected && styles.selected,
        props.invalid && !props.selected && styles.invalid,
        props.disabled && styles.disabled,
        props.style,
        pressed && !props.selected && styles.pressed,
      ]}
    >
      {props.selected ? (
        <Ionicons
          name="checkmark-outline"
          size={chip_icon_size}
          color={COLORS.on_cta}
          style={styles.icon}
        />
      ) : props.icon ? (
        <Ionicons name={props.icon} size={chip_icon_size} color={COLORS.text} style={styles.icon} />
      ) : null}
      <Text
        style={[styles.text, props.selected && styles.selected_text]}
        numberOfLines={props.numberOfLines || 2}
        maxFontSizeMultiplier={chip_max_font_scale}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export default Chip;

// the chip's drawn height, and the vertical hitSlop that takes the tap area past 44
export const chip_min_height = 36;
export const chip_hit_slop = { top: 8, bottom: 8 };
export const chip_icon_size = 14;
// chips can grow with the system text size, up to this much (the rule says 1.3)
export const chip_max_font_scale = 1.3;

// the same look as a plain object, for screens whose chips are still their own Pressables
export const chip_styles = themedStyles((COLORS) => ({
  chip: {
    minHeight: chip_min_height,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md - SPACING.xxs,
    borderRadius: RADIUS.pill,
    backgroundColor: 'transparent',
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border_strong,
  },
  // the Hearth pass: see-through chips, the picked one gets a green edge and green words, no fill
  // milestone 3 device fixes: the picked one fills now, so it reads as picked at a glance (with the check)
  chip_active: {
    backgroundColor: COLORS.cta,
    borderColor: COLORS.cta,
  },
  chip_text: {
    ...TYPE.label,
    color: COLORS.text,
  },
  chip_text_active: {
    color: COLORS.on_cta,
  },
}));

const styles = themedStyles((COLORS) => ({
  chip: {
    ...chip_styles.chip,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: {
    ...chip_styles.chip_active,
  },
  invalid: {
    borderColor: COLORS.danger_text,
  },
  disabled: {
    opacity: OPACITY.disabled,
  },
  pressed: {
    backgroundColor: COLORS.surface_raised,
  },
  icon: {
    marginRight: SPACING.xs,
  },
  text: {
    ...chip_styles.chip_text,
    flexShrink: 1,
    textAlign: 'center',
  },
  selected_text: {
    ...chip_styles.chip_text_active,
  },
}));
