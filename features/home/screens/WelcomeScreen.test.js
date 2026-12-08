import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import WelcomeScreen from './WelcomeScreen';
import { welcomeHeroSizes, logo_min, logo_max, name_steps } from '../utils/welcomeLayout';
import { estimateTextWidth } from '../../../util/fitFontSize';
import { meetsAA } from '../../../util/contrast';
import { LIGHT_COLORS, DARK_COLORS, SIZES } from '../../../constants/theme';

// milestone 3 device fixes: the logo and the name were small on the Welcome screen

let mock_window = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mock_window,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('../../../store/WorkOrdersContext', () => ({
  useWorkOrders: () => ({ exitDemo: jest.fn(() => Promise.resolve()) }),
}));

const no_insets = { top: 0, left: 0, right: 0, bottom: 0 };

// a stand-in navigation, the buttons only call navigate
function fakeNavigation() {
  return { navigate: jest.fn() };
}

describe('the hero sizes', () => {
  test.each([
    [390, 844],
    [360, 640],
    [844, 390],
    [1024, 768],
  ])(
    '%ix%i: the logo is about a third of the short side and the name fits one line',
    (width, height) => {
      const sizes = welcomeHeroSizes(width, height, no_insets, 1);
      expect(sizes.logo).toBeGreaterThanOrEqual(logo_min);
      expect(sizes.logo).toBeLessThanOrEqual(logo_max);
      // the room the name has, at most the phone-width column
      const room = Math.min(width, SIZES.content_max_width) - SIZES.screen_padding * 2;
      expect(estimateTextWidth('Rent Well', sizes.name)).toBeLessThanOrEqual(room);
      expect(sizes.name_line).toBeGreaterThan(sizes.name);
    },
  );

  test('a big phone gets the biggest name, and the logo is clearly bigger than the old 34', () => {
    const sizes = welcomeHeroSizes(390, 844, no_insets, 1);
    expect(sizes.name).toBe(name_steps[0]);
    expect(sizes.logo).toBeGreaterThanOrEqual(110);
  });

  test('with the system text at 1.3 the name steps down so it still fits', () => {
    const normal = welcomeHeroSizes(360, 640, no_insets, 1);
    const large_text = welcomeHeroSizes(360, 640, no_insets, 1.3);
    expect(large_text.name).toBeLessThan(normal.name);
    expect(estimateTextWidth('Rent Well', large_text.name * 1.3)).toBeLessThanOrEqual(
      360 - SIZES.screen_padding * 2,
    );
  });
});

describe('the Welcome screen', () => {
  test.each([
    ['portrait phone', { width: 390, height: 844, scale: 3, fontScale: 1 }],
    ['small phone', { width: 360, height: 640, scale: 2, fontScale: 1 }],
    ['landscape phone', { width: 844, height: 390, scale: 3, fontScale: 1 }],
  ])('%s: the logo, the name, and every button are there', (label, size) => {
    mock_window = size;
    render(<WelcomeScreen navigation={fakeNavigation()} />);
    const logo = screen.getByTestId('welcome-logo');
    expect(logo.props.accessibilityLabel).toMatch(/Rent Well logo/);
    expect(screen.getByTestId('welcome-wordmark')).toBeTruthy();
    expect(screen.getByText('Rent Well')).toBeTruthy();
    for (const title of ['Log In', 'Sign Up', 'Try the Demo']) {
      const button = screen.getByRole('button', { name: new RegExp(title) });
      expect(button).toBeTruthy();
      const height = StyleSheet.flatten(button.props.style).minHeight;
      expect(height).toBeGreaterThanOrEqual(44);
    }
    // the name is drawn at the size the window allows, never the old fixed 40
    const name_style = StyleSheet.flatten(screen.getByTestId('welcome-wordmark').props.style);
    expect(name_style.fontSize).toBe(welcomeHeroSizes(size.width, size.height, no_insets, 1).name);
  });
});

describe('the Welcome colors pass AA in both themes', () => {
  test.each([
    ['light', LIGHT_COLORS],
    ['dark', DARK_COLORS],
  ])('%s', (label, palette) => {
    // the name and the value line are text, the logo is a large graphic
    expect(meetsAA(palette.title, palette.background)).toBe(true);
    expect(meetsAA(palette.text_muted, palette.background)).toBe(true);
    expect(meetsAA(palette.cta, palette.background, true)).toBe(true);
  });
});
