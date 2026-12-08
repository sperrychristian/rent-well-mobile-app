import { View, Text, Pressable } from 'react-native';
import { SPACING, TYPE, BORDER, SIZES, NUMBERS, RADIUS } from '../../constants/theme';
import { themedStyles } from '../../util/themedStyles';

// a row of tabs in a gray track where the picked one sits on a white pill, for filters that act like tabs
// props: options (a list of { value, label, count }), value (the picked value), onChange, style, label (for screen readers)
// milestone 3 device fixes: variant="choice" is the form control from the choice rule in
// components/forms/ChoiceChips.js (2 to 4 options that rule each other out): one outlined box, equal
// widths, the picked segment filled with the brand green. the default stays the underline tabs for filters
const segment_max_font_scale = 1.3;

// the tabs or the choice box, the picked option marked for screen readers too
function SegmentedControl(props) {
  const is_choice = props.variant === 'choice';
  return (
    <View
      style={[styles.track, is_choice && styles.choice_track, props.style]}
      accessibilityRole={is_choice ? 'radiogroup' : 'tablist'}
      accessibilityLabel={props.label}
      testID={props.testID}
    >
      {props.options.map((option, index) => {
        const selected = option.value === props.value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => props.onChange(option.value)}
            accessibilityRole={is_choice ? 'radio' : 'tab'}
            accessibilityState={
              is_choice ? { selected: selected, checked: selected } : { selected: selected }
            }
            accessibilityLabel={
              option.label + (option.count !== undefined ? ', ' + option.count : '')
            }
            style={({ pressed }) =>
              is_choice
                ? [
                    styles.choice_option,
                    index > 0 && styles.choice_divider,
                    selected && styles.choice_selected,
                    pressed && !selected && styles.pressed,
                  ]
                : [
                    styles.option,
                    selected && styles.option_selected,
                    pressed && !selected && styles.pressed,
                  ]
            }
          >
            <Text
              style={
                is_choice
                  ? [styles.choice_text, selected && styles.choice_text_selected]
                  : [styles.text, selected && styles.text_selected]
              }
              numberOfLines={is_choice ? 2 : 1}
              maxFontSizeMultiplier={is_choice ? segment_max_font_scale : undefined}
            >
              {option.label}
              {option.count !== undefined ? (
                <Text style={[styles.count, NUMBERS]}>{'  ' + option.count}</Text>
              ) : null}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default SegmentedControl;

const styles = themedStyles((COLORS) => ({
  // the Hearth pass: plain tabs on a hairline, the picked one gets a green underline and green words
  track: {
    flexDirection: 'row',
    borderBottomWidth: BORDER.hairline,
    borderBottomColor: COLORS.hairline,
    gap: SPACING.xs,
  },
  option: {
    flex: 1,
    minHeight: SIZES.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    borderBottomWidth: BORDER.thick,
    borderBottomColor: 'transparent',
    marginBottom: -BORDER.hairline,
  },
  option_selected: {
    borderBottomColor: COLORS.cta,
  },
  pressed: {
    backgroundColor: COLORS.surface_raised,
  },
  text: {
    ...TYPE.label,
    color: COLORS.text_muted,
  },
  text_selected: {
    color: COLORS.cta,
    fontFamily: TYPE.heading.fontFamily,
  },
  count: {
    color: COLORS.text_muted,
  },
  // the choice box: one outline around equal segments, thin lines between them
  choice_track: {
    borderBottomWidth: BORDER.hairline,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border_strong,
    borderBottomColor: COLORS.border_strong,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    gap: 0,
  },
  choice_option: {
    flex: 1,
    minHeight: SIZES.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  choice_divider: {
    borderLeftWidth: BORDER.hairline,
    borderLeftColor: COLORS.border_strong,
  },
  choice_selected: {
    backgroundColor: COLORS.cta,
  },
  choice_text: {
    ...TYPE.label,
    color: COLORS.text,
    textAlign: 'center',
  },
  choice_text_selected: {
    color: COLORS.on_cta,
  },
}));
