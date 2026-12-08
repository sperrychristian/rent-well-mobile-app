import { render, screen, fireEvent } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import Button, { buttonNaturalWidth, buttonWordWidth } from './Button';
import ButtonRow, { fitsSideBySide } from './ButtonRow';
import { MapFallback } from '../maps/SafeMap';
import { SPACING, SIZES } from '../../constants/theme';

// phone bugs 3: on a 360 point Android phone with the text size turned up, button words got cut off.
// these tests pretend to be that phone: 360 wide and font scale 1.3

const mock_window = { width: 360, height: 780, scale: 3, fontScale: 1.3 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mock_window,
}));

// the width a row gets on the 360 phone: the screen less its padding on both sides
const screen_row_width = 360 - SIZES.screen_padding * 2;

// tells the row how wide it came out, like the phone does after layout
function layOut(row, width) {
  fireEvent(row, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: width, height: 52 } } });
}

// a row with the given buttons, measured at the given width
function renderRow(titles, width) {
  render(
    <ButtonRow testID="row">
      {titles.map((title) => (
        <Button key={title} title={title} icon="add-circle-outline" onPress={() => {}} />
      ))}
    </ButtonRow>,
  );
  const row = screen.getByTestId('row');
  layOut(row, width);
  return screen.getByTestId('row');
}

describe('buttonNaturalWidth', () => {
  it('grows with the text size and the label', () => {
    const normal = buttonNaturalWidth('Mark Resolved', 'medium', true, 1);
    expect(buttonNaturalWidth('Mark Resolved', 'medium', true, 1.3)).toBeGreaterThan(normal);
    expect(buttonNaturalWidth('Mark Resolved', 'medium', false, 1)).toBeLessThan(normal);
    expect(buttonNaturalWidth('OK', 'medium', true, 1)).toBeLessThan(normal);
    expect(buttonNaturalWidth('Mark Resolved', 'small', true, 1)).toBeLessThan(normal);
  });

  it('treats a missing font scale as 1', () => {
    expect(buttonNaturalWidth('Save', 'medium', false, 0)).toBe(
      buttonNaturalWidth('Save', 'medium', false, 1),
    );
  });
});

describe('buttonWordWidth', () => {
  it('only needs room for the longest word, since the label wraps between words', () => {
    expect(buttonWordWidth('Mark Resolved', 'medium', true, 1)).toBe(
      buttonNaturalWidth('Resolved', 'medium', true, 1),
    );
    expect(buttonWordWidth('Save', 'medium', false, 1)).toBe(
      buttonNaturalWidth('Save', 'medium', false, 1),
    );
  });
});

describe('fitsSideBySide', () => {
  it('keeps one button or an unmeasured row side by side', () => {
    expect(
      fitsSideBySide([{ title: 'A very long button label', has_icon: true }], 100, 8, 1.3),
    ).toBe(true);
    expect(fitsSideBySide([{ title: 'Cancel' }, { title: 'Save' }], 0, 8, 1.3)).toBe(true);
  });

  it('says no when a label is wider than its share', () => {
    const pair = [
      { title: 'Add Expense', has_icon: true },
      { title: 'Mark Resolved', has_icon: true },
    ];
    expect(fitsSideBySide(pair, screen_row_width, SPACING.sm, 1.3)).toBe(false);
    expect(fitsSideBySide(pair, 700, SPACING.sm, 1.3)).toBe(true);
  });
});

describe('ButtonRow on a 360 point phone at 1.3 text', () => {
  it('keeps short labels side by side, each an equal share', () => {
    const row = renderRow(['Cancel', 'Save'], screen_row_width);
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
  });

  it('stacks long labels full width so no word gets cut off', () => {
    const row = renderRow(['Add Expense', 'Mark Resolved'], screen_row_width);
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('column');
    // stacked, each button gets the whole row, and its label fits in it
    for (const title of ['Add Expense', 'Mark Resolved']) {
      expect(buttonNaturalWidth(title, 'medium', true, 1.3)).toBeLessThanOrEqual(screen_row_width);
    }
    // the order stays the same
    const labels = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(labels).toEqual(['Add Expense', 'Mark Resolved']);
  });

  it('keeps the usual side by side look on a 390 point phone at normal text', () => {
    mock_window.fontScale = 1;
    try {
      const row = renderRow(['Add Expense', 'Mark Resolved'], 390 - SIZES.screen_padding * 2);
      expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
    } finally {
      mock_window.fontScale = 1.3;
    }
  });

  it('goes back to a row when there is room again (turning the phone)', () => {
    const row = renderRow(['Add Expense', 'Mark Resolved'], screen_row_width);
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('column');
    layOut(row, 700);
    expect(StyleSheet.flatten(screen.getByTestId('row').props.style).flexDirection).toBe('row');
  });

  it('skips a hidden button and keeps the screen style', () => {
    render(
      <ButtonRow testID="row" style={{ marginTop: 12 }}>
        <Button title="Message" onPress={() => {}} />
        {false}
        {null}
      </ButtonRow>,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(StyleSheet.flatten(screen.getByTestId('row').props.style).marginTop).toBe(12);
  });
});

describe('the Properties Map fallback buttons on a 360 point phone at 1.3 text', () => {
  const places = [
    {
      id: 'p1',
      label: 'Aspen Court',
      address: '155 E 400 N, Logan, UT 84321',
      coordinate: { latitude: 41.7377, longitude: -111.8303 },
    },
  ];

  it('wraps the two buttons and each one fits on its own line', () => {
    render(<MapFallback places={places} onOpenPlace={() => {}} />);
    const open_property = screen.getByText('Open Property');
    expect(open_property).toBeTruthy();
    expect(screen.getByText('Open in Maps')).toBeTruthy();

    // the row of buttons wraps, so Open Property drops under Open in Maps instead of getting cut off
    const button = screen.getByLabelText('Open Aspen Court');
    let row = button;
    while (row && StyleSheet.flatten(row.props.style)?.flexWrap !== 'wrap') {
      row = row.parent;
    }
    expect(row).toBeTruthy();
    const row_style = StyleSheet.flatten(row.props.style);
    expect(row_style.flexDirection).toBe('row');
    expect(row_style.columnGap).toBe(SPACING.sm);
    expect(row_style.rowGap).toBe(SPACING.sm);

    // neither button carries a side margin that would push it past the edge
    expect(StyleSheet.flatten(button.props.style).marginHorizontal).toBe(0);
    expect(StyleSheet.flatten(button.props.style).maxWidth).toBe('100%');

    // the text column next to the pin: the screen, less the card padding, the pin, and its gap
    const text_width = 360 - SPACING.md * 2 - SIZES.icon - SPACING.sm;
    for (const title of ['Open in Maps', 'Open Property']) {
      expect(buttonNaturalWidth(title, 'small', true, 1.3)).toBeLessThanOrEqual(text_width);
    }
  });
});
