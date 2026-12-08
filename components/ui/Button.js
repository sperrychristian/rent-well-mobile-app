import { Text, StyleSheet, Pressable, ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, TYPE, RADIUS, BORDER, OPACITY, SIZES, themed } from '../../constants/theme';
import { lineIcon } from './lineIcon';

// the one button for the whole app, every look comes from a variant so screens don't style their own
// variants: primary (amber, the main action), secondary (outlined), tertiary (text only), destructive (red),
//   (the fintech pass made primary the indigo brand color, amber is only for warnings now)
//   and plain (the steel blue PrimaryButton has always had, screens recolor it with style)
// sizes: small, medium (default), large, every one is at least 44 tall with the hitSlop
// props: title, icon, variant, size, loading, disabled, onPress, style, text_color, accessibilityLabel, accessibilityHint
// the Hearth pass: every button is a full pill, primary is the forest green with white text, secondary is
// a see-through pill with a warm outline, tertiary is green text only, and destructive is terracotta words
// in a terracotta outline (never a filled red block), plain looks like primary now
const variants = themed((COLORS) => ({
  primary: {
    fill: COLORS.cta,
    text: COLORS.on_cta,
    border: COLORS.cta,
    pressed: COLORS.cta_pressed,
  },
  secondary: {
    fill: 'transparent',
    text: COLORS.text,
    border: COLORS.border_strong,
    pressed: COLORS.surface_raised,
  },
  tertiary: {
    fill: 'transparent',
    text: COLORS.cta,
    border: 'transparent',
    pressed: COLORS.surface_raised,
  },
  destructive: {
    fill: 'transparent',
    text: COLORS.danger_text,
    border: COLORS.danger_text,
    pressed: COLORS.danger_tint,
  },
  // the fintech pass: plain is the indigo with white text now, screens that recolor it keep white text on top
  plain: { fill: COLORS.primary, text: COLORS.text_light, border: COLORS.primary, pressed: null },
}));

const heights = {
  small: SIZES.button_small,
  medium: SIZES.button_medium,
  large: SIZES.button_large,
};

// phone bugs 3: how wide each letter of the DM Sans label is as a share of the font size, rounded up a bit.
// the hero number guess in fitFontSize is for Fraunces digits and runs too wide for these words
const label_ratios = { narrow: 0.32, lower: 0.56, upper: 0.68, wide: 0.85 };
const narrow_characters = " .,/'ijlftr!:;|()";
const wide_characters = 'mwMW';

// about how wide a label is in points at a font size
export function estimateLabelWidth(text, font_size) {
  let ems = 0;
  for (const character of String(text || '')) {
    if (narrow_characters.includes(character)) {
      ems += label_ratios.narrow;
    } else if (wide_characters.includes(character)) {
      ems += label_ratios.wide;
    } else if (character !== character.toLowerCase()) {
      ems += label_ratios.upper;
    } else {
      ems += label_ratios.lower;
    }
  }
  return ems * font_size;
}

// phone bugs 3: about how wide a button wants to be with the given label on one line, at the phone's text
// size (Button text grows with it), so ButtonRow can tell when a row of them no longer fits side by side.
// it's the side padding, the icon and its gap, the label, and the outline. size and icon are the props
export function buttonNaturalWidth(title, size, has_icon, font_scale) {
  const is_small = size === 'small';
  const scale = font_scale > 0 ? font_scale : 1;
  const font_size = (is_small ? TYPE.body_small.fontSize : TYPE.button.fontSize) * scale;
  const padding = is_small ? (SPACING.sm + SPACING.xs) * 2 : SPACING.lg * 2;
  const icon = has_icon ? (is_small ? 18 : 22) + SPACING.sm : 0;
  return Math.ceil(padding + icon + estimateLabelWidth(title, font_size) + BORDER.hairline * 2);
}

// phone bugs 3: the label already wraps between words, so the part that gets cut off is a single word wider
// than the button. this is the width the button needs for its longest word
export function buttonWordWidth(title, size, has_icon, font_scale) {
  const words = String(title || '').split(/\s+/);
  return Math.max(...words.map((word) => buttonNaturalWidth(word, size, has_icon, font_scale)));
}

// the one pill button every screen uses, with its variant colors, sizes, and a spinner while loading
function Button(props) {
  const look = variants[props.variant] || variants.primary;
  const size = props.size || 'medium';
  const is_disabled = !!props.disabled || !!props.loading;
  const label_color = props.text_color || look.text;
  // the small one is under 44 tall, so it gets the rest of the tap area as hitSlop
  const slop = size === 'small' ? (SIZES.touch - SIZES.button_small) / 2 : 0;

  return (
    <Pressable
      onPress={is_disabled ? undefined : props.onPress}
      disabled={is_disabled}
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel || props.title}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={{ disabled: is_disabled, busy: !!props.loading }}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: heights[size] || heights.medium,
          backgroundColor: look.fill,
          borderColor: look.border,
        },
        size === 'small' && styles.small,
        size === 'large' && styles.large,
        props.style,
        pressed && !is_disabled && styles.pressed,
        pressed && !is_disabled && look.pressed && { backgroundColor: look.pressed },
        is_disabled && styles.disabled,
      ]}
    >
      {props.loading ? (
        <ActivityIndicator color={label_color} style={styles.icon} />
      ) : props.icon ? (
        // only draw the icon if one was passed in
        <Ionicons
          name={lineIcon(props.icon)}
          size={size === 'small' ? 18 : 22}
          color={label_color}
          style={styles.icon}
        />
      ) : null}
      <View style={styles.label_wrap}>
        <Text
          style={[styles.label, size === 'small' && styles.label_small, { color: label_color }]}
        >
          {props.title}
        </Text>
      </View>
    </Pressable>
  );
}

export default Button;

const styles = StyleSheet.create({
  button: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.button,
    borderWidth: BORDER.hairline,
    marginHorizontal: SPACING.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    // phone bugs 3: never wider than what holds it, so a long label at a big text size wraps instead of
    // running off the edge and getting cut off
    maxWidth: '100%',
  },
  small: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm + SPACING.xs,
  },
  large: {
    paddingVertical: SPACING.sm + SPACING.xs,
    borderRadius: RADIUS.button,
  },
  // a little dim and shrink so a tap feels like a press, it doesn't move anything so reduce motion is fine
  // (the variants with a pressed color darken instead of fading)
  pressed: {
    opacity: OPACITY.subtle,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: OPACITY.disabled,
  },
  icon: {
    marginRight: SPACING.sm,
  },
  // flexShrink lets a long title wrap instead of running off the button at big font sizes
  label_wrap: {
    flexShrink: 1,
  },
  label: {
    ...TYPE.button,
    textAlign: 'center',
  },
  label_small: {
    fontSize: TYPE.body_small.fontSize,
    lineHeight: TYPE.body_small.lineHeight,
  },
});
