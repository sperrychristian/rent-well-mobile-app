// the choice rule (milestone 3 device fixes), one place for how a choice looks in Rent Well:
// - 2 to 4 short options that rule each other out (Repeat: None, Monthly, Yearly, a Yes/No): a
//   SegmentedControl with variant="choice". equal widths in one outlined box, the picked one filled
//   with the brand green and its words in on_cta.
// - a longer single choice (category, payment method, property): these ChoiceChips. every chip has
//   a visible 1 point outline, the picked one fills and gets a check (never color alone), even gaps,
//   left-aligned rows of equal-width chips, never an orphan chip alone on the last row when it can be
//   helped, and at least 44 points to tap (36 drawn plus the hitSlop).
// - a multi choice (split with): ChoiceChips with multiple, the same chips, each one checks on its own.
// - all of them: chips never stretch past half again their natural width (landscape), the dark palette
//   comes from the same tokens, text grows to 1.3 with the system size and wraps to two lines instead of
//   clipping, and every option has a role, accessibilityState.selected, and a label.
// filter bars over a list (All, Open, Resolved) stay underline tabs (SegmentedControl's default look) or
// a scrolling row of Chip, they filter a list instead of filling in a form.
import { useState } from 'react';
import { View, Text, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, TYPE, SIZES, BORDER } from '../../constants/theme';
import Chip, { chip_icon_size, chip_max_font_scale } from '../ui/Chip';
import { estimateTextWidth } from '../../util/fitFontSize';
import { themedStyles } from '../../util/themedStyles';

// the room between chips, across and down
export const chip_gap = SPACING.sm;
// a chip never gets wider than this times what its longest label needs, so a short list in landscape
// doesn't turn into three giant pills
export const chip_max_stretch = 1.5;

// how wide the widest chip has to be: its label at the font size, the side padding, the check, the outline
export function chipMinWidth(labels, font_size) {
  const widest = labels.reduce(
    (most, label) => Math.max(most, estimateTextWidth(label, font_size)),
    0,
  );
  const padding = (SPACING.md - SPACING.xxs) * 2;
  return Math.ceil(widest + padding + chip_icon_size + SPACING.xs + BORDER.hairline * 2);
}

// how many columns to use: as many as fit, but one fewer (or more fewer) when that would leave a single
// chip alone on the last row, and never more columns than options
export function chipColumns(count, max_columns) {
  if (count <= 0 || max_columns <= 1) {
    return 1;
  }
  const most = Math.min(count, max_columns);
  for (let columns = most; columns >= 2; columns--) {
    if (count % columns !== 1) {
      return columns;
    }
  }
  return most;
}

// the column count and the chip width for a measured row width (0 means not measured yet)
export function chipGrid(labels, row_width, font_size) {
  if (!row_width || row_width <= 0) {
    return null;
  }
  const min_width = chipMinWidth(labels, font_size);
  const max_columns = Math.max(1, Math.floor((row_width + chip_gap) / (min_width + chip_gap)));
  const columns = chipColumns(labels.length, max_columns);
  const even_width = (row_width - chip_gap * (columns - 1)) / columns;
  return {
    columns: columns,
    chip_width: Math.floor(Math.min(even_width, Math.max(min_width, min_width * chip_max_stretch))),
  };
}

// turns plain option names into the { key, label } shape these chips want, the picked value stays the name
export function choicesFrom(names) {
  return names.map((name) => ({ key: name, label: name }));
}

// a labeled row of chips where one can be picked, with the same inline error the Input shows
// props: label, options ([{ key, label, spoken }]), selected (a key), onSelect(key), invalid, errorText,
//   helperText, disabled (shows the choice but it can't change), style
// milestone 3 device fixes: multiple (selected is then a list of keys and onSelect toggles one),
//   testID, and the chips sit in an even grid instead of wrapping wherever they land
//   accessibilityLabel names the group when the screen draws its own label above it
function ChoiceChips(props) {
  const [row_width, setRowWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const font_scale = Math.min(fontScale > 0 ? fontScale : 1, chip_max_font_scale);
  const labels = props.options.map((option) => option.label);
  const grid = chipGrid(labels, row_width, TYPE.label.fontSize * font_scale);
  const is_multiple = !!props.multiple;

  // true when this option is picked (in the list for a multi choice)
  function isPicked(key) {
    return is_multiple
      ? Array.isArray(props.selected) && props.selected.includes(key)
      : props.selected === key;
  }

  // measures the row so the chips can be laid out in even columns
  function onRowLayout(event) {
    const next_width = Math.floor(event.nativeEvent.layout.width);
    if (next_width !== row_width) {
      setRowWidth(next_width);
    }
  }

  return (
    <View style={[styles.field, props.style]} testID={props.testID}>
      {props.label ? (
        <Text
          style={[styles.label, props.invalid && styles.invalid_label]}
          accessibilityRole="header"
        >
          {props.label}
        </Text>
      ) : null}
      <View
        style={styles.chip_wrap}
        onLayout={onRowLayout}
        accessibilityRole={is_multiple ? undefined : 'radiogroup'}
        accessibilityLabel={props.label || props.accessibilityLabel}
      >
        {props.options.map((option) => (
          <Chip
            key={option.key}
            label={option.label}
            selected={isPicked(option.key)}
            onPress={() => props.onSelect(option.key)}
            disabled={props.disabled}
            invalid={props.invalid}
            role={is_multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={option.spoken || option.label}
            accessibilityHint={props.errorText || undefined}
            style={grid ? { width: grid.chip_width } : null}
          />
        ))}
      </View>
      {props.errorText ? (
        <View style={styles.error_row}>
          <Ionicons
            name="alert-circle-outline"
            size={SIZES.icon_small}
            color={COLORS.danger_text}
          />
          <Text style={styles.error_text} accessibilityLiveRegion="polite">
            {props.errorText}
          </Text>
        </View>
      ) : props.helperText ? (
        <Text style={styles.helper}>{props.helperText}</Text>
      ) : null}
    </View>
  );
}

export default ChoiceChips;

const styles = themedStyles((COLORS) => ({
  field: {
    marginBottom: SPACING.md,
  },
  label: {
    ...TYPE.label,
    color: COLORS.text_muted,
    marginBottom: SPACING.xs + SPACING.xxs,
  },
  invalid_label: {
    color: COLORS.danger_text,
  },
  // left-aligned rows, the chips' own widths (from chipGrid) make the columns line up
  chip_wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: chip_gap,
  },
  error_row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  error_text: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.danger_text,
    flexShrink: 1,
  },
  helper: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginTop: SPACING.xs,
  },
}));
