import fs from 'fs';
import path from 'path';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, within } from '@testing-library/react-native';
import Chip, { chip_min_height, chip_hit_slop, chip_max_font_scale } from '../components/ui/Chip';
import ChoiceChips, {
  chipColumns,
  chipGrid,
  chipMinWidth,
  chip_max_stretch,
  choicesFrom,
} from '../components/forms/ChoiceChips';
import SegmentedControl from '../components/ui/SegmentedControl';
import { COLORS, LIGHT_COLORS, DARK_COLORS, SIZES, BORDER, TYPE } from '../constants/theme';
import { meetsAA } from '../util/contrast';

// milestone 3 device fixes: the choice rule (top of components/forms/ChoiceChips.js and docs/DESIGN.md),
// checked on the shared pieces, plus a guard so features don't go back to hand-rolled chips

let mock_window = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mock_window,
}));

// the flat style of a pressable as it draws when it isn't pressed
function styleOf(element) {
  const style = element.props.style;
  return StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style);
}

// a group View isn't an accessible element on its own (that would hide its chips), so it's found by its role prop
function groupWith(role) {
  return screen.UNSAFE_getByProps({ accessibilityRole: role });
}

// true when a picked chip or segment draws the check icon
function hasCheck(element) {
  return within(element).UNSAFE_queryAllByProps({ name: 'checkmark-outline' }).length > 0;
}

describe('Chip', () => {
  test('an unpicked chip has a 1 point outline and no fill', () => {
    render(<Chip label="Card" onPress={() => {}} />);
    const chip = screen.getByRole('button', { name: 'Card' });
    const style = styleOf(chip);
    expect(style.borderWidth).toBe(BORDER.hairline);
    expect(style.borderColor).toBe(COLORS.border_strong);
    expect(style.backgroundColor).toBe('transparent');
    expect(hasCheck(chip)).toBe(false);
  });

  test('a picked chip fills with the brand green and shows a check', () => {
    render(<Chip label="Card" selected role="radio" onPress={() => {}} />);
    const chip = screen.getByRole('radio', { name: 'Card' });
    expect(styleOf(chip).backgroundColor).toBe(COLORS.cta);
    expect(hasCheck(chip)).toBe(true);
    expect(chip.props.accessibilityState).toMatchObject({ selected: true, checked: true });
  });

  test('the tap area is at least 44 points tall', () => {
    expect(chip_min_height + chip_hit_slop.top + chip_hit_slop.bottom).toBeGreaterThanOrEqual(
      SIZES.touch,
    );
    render(<Chip label="Card" onPress={() => {}} />);
    const chip = screen.getByRole('button', { name: 'Card' });
    expect(styleOf(chip).minHeight).toBe(chip_min_height);
    expect(chip.props.hitSlop).toEqual(chip_hit_slop);
  });

  test('text grows to 1.3 with the system size and wraps to two lines instead of clipping', () => {
    render(<Chip label="Bank transfer" onPress={() => {}} />);
    const text = screen.getByText('Bank transfer');
    expect(text.props.maxFontSizeMultiplier).toBe(chip_max_font_scale);
    expect(text.props.numberOfLines).toBe(2);
  });

  test('a disabled chip says so and does nothing', () => {
    const onPress = jest.fn();
    render(<Chip label="Card" disabled onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Card' });
    fireEvent.press(chip);
    expect(onPress).not.toHaveBeenCalled();
    expect(chip.props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('ChoiceChips', () => {
  const methods = ['Card', 'Cash', 'Check', 'Bank transfer', 'Other'];

  test('a single choice is a radio group of radio chips', () => {
    const onSelect = jest.fn();
    render(
      <ChoiceChips
        label="Payment method"
        options={choicesFrom(methods)}
        selected="Cash"
        onSelect={onSelect}
      />,
    );
    expect(groupWith('radiogroup')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(methods.length);
    const cash = screen.getByRole('radio', { name: 'Cash' });
    expect(cash.props.accessibilityState).toMatchObject({ selected: true, checked: true });
    expect(hasCheck(cash)).toBe(true);
    fireEvent.press(screen.getByRole('radio', { name: 'Check' }));
    expect(onSelect).toHaveBeenCalledWith('Check');
  });

  test('a multi choice is checkboxes, each checked on its own', () => {
    render(
      <ChoiceChips
        multiple
        accessibilityLabel="Split with"
        options={choicesFrom(['12 Oak St', '48 Cedar Ave', '9 Elm Ct'])}
        selected={['12 Oak St', '9 Elm Ct']}
        onSelect={() => {}}
      />,
    );
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((box) => box.props.accessibilityState.checked)).toEqual([true, false, true]);
  });

  test('the group takes a spoken name when the screen draws its own label', () => {
    render(
      <ChoiceChips
        accessibilityLabel="Category"
        options={choicesFrom(['Repairs'])}
        selected="Repairs"
        onSelect={() => {}}
      />,
    );
    expect(groupWith('radiogroup').props.accessibilityLabel).toBe('Category');
  });

  test('the chips line up in even columns once the row is measured', () => {
    render(
      <ChoiceChips
        accessibilityLabel="Payment method"
        options={choicesFrom(methods)}
        selected="Card"
        onSelect={() => {}}
      />,
    );
    fireEvent(groupWith('radiogroup'), 'layout', {
      nativeEvent: { layout: { width: 342, height: 100 } },
    });
    const widths = screen.getAllByRole('radio').map((chip) => styleOf(chip).width);
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBeGreaterThan(0);
  });

  test('no single chip is left alone on the last row when another column count avoids it', () => {
    expect(chipColumns(5, 4)).toBe(3);
    expect(chipColumns(9, 4)).toBe(3);
    expect(chipColumns(4, 3)).toBe(2);
    expect(chipColumns(6, 4)).toBe(4);
    expect(chipColumns(3, 5)).toBe(3);
  });

  test('landscape: short chips never stretch past half again their natural width', () => {
    const labels = ['None', 'Monthly', 'Yearly'];
    const font_size = TYPE.label.fontSize;
    const grid = chipGrid(labels, 800, font_size);
    expect(grid.chip_width).toBeLessThanOrEqual(chipMinWidth(labels, font_size) * chip_max_stretch);
  });

  test('at font scale 1.3 the chips are wider and still fit the row', () => {
    const labels = methods;
    const normal = chipGrid(labels, 342, TYPE.label.fontSize);
    const large = chipGrid(labels, 342, TYPE.label.fontSize * 1.3);
    expect(large.columns).toBeLessThanOrEqual(normal.columns);
    expect(large.chip_width * large.columns).toBeLessThanOrEqual(342);
  });
});

describe('SegmentedControl choice variant', () => {
  const repeat = ['None', 'Monthly', 'Yearly'].map((option) => ({ value: option, label: option }));

  test('one outlined box of equal segments, the picked one filled', () => {
    render(
      <SegmentedControl
        variant="choice"
        label="Repeat"
        options={repeat}
        value="Monthly"
        onChange={() => {}}
      />,
    );
    const group = groupWith('radiogroup');
    const track = StyleSheet.flatten(group.props.style);
    expect(track.borderWidth).toBe(BORDER.hairline);
    expect(track.borderColor).toBe(COLORS.border_strong);
    const segments = screen.getAllByRole('radio');
    expect(segments.map((segment) => styleOf(segment).flex)).toEqual([1, 1, 1]);
    segments.forEach((segment) => {
      expect(styleOf(segment).minHeight).toBeGreaterThanOrEqual(SIZES.touch);
    });
    const picked = screen.getByRole('radio', { name: 'Monthly' });
    expect(styleOf(picked).backgroundColor).toBe(COLORS.cta);
    expect(picked.props.accessibilityState).toMatchObject({ selected: true, checked: true });
    expect(screen.getByText('Monthly').props.maxFontSizeMultiplier).toBe(1.3);
  });

  test('the default look is still the filter tabs', () => {
    render(<SegmentedControl options={repeat} value="None" onChange={() => {}} />);
    expect(groupWith('tablist')).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });
});

describe('the picked fill reads in both palettes', () => {
  test.each([
    ['light', LIGHT_COLORS],
    ['dark', DARK_COLORS],
  ])('%s: on_cta on cta, and ink chip text on the page', (name, palette) => {
    expect(meetsAA(palette.on_cta, palette.cta)).toBe(true);
    expect(meetsAA(palette.text, palette.background)).toBe(true);
    expect(meetsAA(palette.text, palette.surface)).toBe(true);
  });
});

// the static guard: features use the shared chips instead of their own
const root = path.join(__dirname, '..');

// files that keep their own chips on purpose, with the reason
const allowed = {
  // the condition chips fill with their condition's own tint (green, amber, red) to make a room's state
  // easy to spot, which the shared green fill can't show. they have the outline, a check, and radio roles
  'features/checklist/components/ChecklistItemModal.js': 'condition tints',
};

// every .js file under a folder, tests left out
function sourceFiles(folder) {
  const found = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      found.push(...sourceFiles(full));
    } else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) {
      found.push(full);
    }
  }
  return found;
}

// the names of style blocks that wrap their children (flexWrap: 'wrap')
function wrapStyleNames(source) {
  const names = [];
  const block = /\n {2}(\w+): \{\n((?: {4}[^\n]*\n)*?) {2}\},/g;
  let match = block.exec(source);
  while (match) {
    if (match[2].includes("flexWrap: 'wrap'")) {
      names.push(match[1]);
    }
    match = block.exec(source);
  }
  return names;
}

describe('the choice guard', () => {
  const files = sourceFiles(path.join(root, 'features')).map((file) => ({
    name: path.relative(root, file).split(path.sep).join('/'),
    source: fs.readFileSync(file, 'utf8'),
  }));

  test('no feature defines its own chip or chip_active style', () => {
    const offenders = files
      .filter((file) => !allowed[file.name])
      .filter((file) => /\n {2}chip(_active)?: \{/.test(file.source))
      .map((file) => file.name);
    expect(offenders).toEqual([]);
  });

  test('no feature borrows the shared chip look for a Pressable of its own', () => {
    const offenders = files
      .filter((file) => !allowed[file.name])
      .filter((file) => /list_styles\.chip(_active|_text)?\b|chip_styles\./.test(file.source))
      .map((file) => file.name);
    expect(offenders).toEqual([]);
  });

  test('no feature maps a list into Pressables inside a wrapping row', () => {
    const offenders = [];
    files
      .filter((file) => !allowed[file.name])
      .forEach((file) => {
        wrapStyleNames(file.source).forEach((style_name) => {
          const opener = new RegExp('<View style=\\{\\[?styles\\.' + style_name + '\\b[^>]*>', 'g');
          let match = opener.exec(file.source);
          while (match) {
            const inside = file.source.slice(match.index, match.index + 700);
            // receipt and photo thumbnails wrap too, they hold an image instead of a choice
            if (
              /\.map\(/.test(inside) &&
              /<Pressable/.test(inside) &&
              !/Image|photo/i.test(inside)
            ) {
              offenders.push(file.name + ' (' + style_name + ')');
            }
            match = opener.exec(file.source);
          }
        });
      });
    expect(offenders).toEqual([]);
  });

  test('every allowed file still exists, so the list never goes stale', () => {
    Object.keys(allowed).forEach((name) => {
      expect(fs.existsSync(path.join(root, name))).toBe(true);
    });
  });
});
