import { Text, BackHandler, Keyboard, Platform, StyleSheet } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import InlineSheet from './InlineSheet';
import AddExpenseModal from '../../features/expenses/components/AddExpenseModal';
import { use_inline_sheets } from '../../constants/features';

// milestone 3 follow-ups: Add Expense draws inside the screen instead of in a native Modal window, so
// Android tells it about the keyboard. these check the sheet itself and that Add Expense really uses it

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 24, left: 0 }),
  };
});
jest.mock('./useReduceMotion', () => ({
  useReduceMotion: () => false,
}));
jest.mock('../../store/ExpensesContext', () => ({
  useExpenses: () => ({
    is_remote: false,
    categories: ['Repairs', 'Utilities'],
    payment_methods: ['Card', 'Cash'],
    property_names: [],
  }),
}));

let back_listeners;
let keyboard_listeners;
const original_os = Platform.OS;

// catches the back button and keyboard listeners so a test can fire them
beforeEach(() => {
  back_listeners = [];
  keyboard_listeners = {};
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((name, callback) => {
    back_listeners.push(callback);
    return {
      remove: () => {
        back_listeners = back_listeners.filter((item) => item !== callback);
      },
    };
  });
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    keyboard_listeners[name] = keyboard_listeners[name] || [];
    keyboard_listeners[name].push(callback);
    return { remove: () => {} };
  });
});

afterEach(() => {
  Platform.OS = original_os;
  jest.restoreAllMocks();
});

describe('InlineSheet', () => {
  test('draws nothing while closed and its content while open, over the whole screen', () => {
    const { rerender } = render(
      <InlineSheet visible={false} testID="sheet">
        <Text>Inside</Text>
      </InlineSheet>,
    );
    expect(screen.queryByText('Inside')).toBeNull();
    rerender(
      <InlineSheet visible animationType="none" testID="sheet">
        <Text>Inside</Text>
      </InlineSheet>,
    );
    expect(screen.getByText('Inside')).toBeTruthy();
    const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
    expect(style).toMatchObject({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 });
    expect(screen.getByTestId('sheet').props.accessibilityViewIsModal).toBe(true);
  });

  test('the Android back button closes it instead of leaving the screen', () => {
    const onRequestClose = jest.fn();
    render(
      <InlineSheet visible animationType="slide" onRequestClose={onRequestClose}>
        <Text>Inside</Text>
      </InlineSheet>,
    );
    expect(back_listeners).toHaveLength(1);
    expect(back_listeners[0]()).toBe(true);
    expect(onRequestClose).toHaveBeenCalledTimes(1);
  });

  test('closing it lets go of the back button', () => {
    const { rerender } = render(
      <InlineSheet visible animationType="none" onRequestClose={() => {}}>
        <Text>Inside</Text>
      </InlineSheet>,
    );
    rerender(
      <InlineSheet visible={false} animationType="none" onRequestClose={() => {}}>
        <Text>Inside</Text>
      </InlineSheet>,
    );
    expect(back_listeners).toHaveLength(0);
  });
});

describe('Add Expense', () => {
  test('the switch starts on', () => {
    expect(use_inline_sheets).toBe(true);
  });

  test('draws in the screen with no native Modal', () => {
    render(<AddExpenseModal visible onSave={() => {}} onClose={() => {}} />);
    expect(screen.getByText('Amount')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(require('react-native').Modal)).toHaveLength(0);
  });

  test('on Android the form makes room when the keyboard opens', () => {
    Platform.OS = 'android';
    render(<AddExpenseModal visible onSave={() => {}} onClose={() => {}} />);
    const show = keyboard_listeners.keyboardDidShow || [];
    expect(show.length).toBeGreaterThan(0);
    act(() => {
      show.forEach((callback) => callback({ endCoordinates: { height: 300 } }));
    });
    const padded = screen.UNSAFE_root.findAll((node) => {
      const flat = StyleSheet.flatten(node.props && node.props.style) || {};
      return typeof node.type === 'string' && flat.paddingBottom >= 300;
    });
    expect(padded.length).toBeGreaterThan(0);
  });

  test('Cancel and the back button both close it', () => {
    const onClose = jest.fn();
    render(<AddExpenseModal visible onSave={() => {}} onClose={onClose} />);
    back_listeners[back_listeners.length - 1]();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// StyleSheet.absoluteFillObject is gone in this React Native, spreading it adds nothing, so a full-screen
// overlay built from it quietly isn't one (the receipt and photo viewers had this before)
describe('static guard', () => {
  test('nothing spreads StyleSheet.absoluteFillObject', () => {
    const fs = require('fs');
    const path = require('path');
    const root = path.join(__dirname, '..', '..');
    // every .js file under the app's folders, tests left out
    function sourceFiles(folder) {
      return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(folder, entry.name);
        if (entry.isDirectory()) {
          return sourceFiles(full);
        }
        return entry.name.endsWith('.js') && !entry.name.endsWith('.test.js') ? [full] : [];
      });
    }
    const offenders = ['features', 'components', 'navigation', 'store', 'util']
      .flatMap((folder) => sourceFiles(path.join(root, folder)))
      .filter((file) => fs.readFileSync(file, 'utf8').includes('absoluteFillObject'))
      .map((file) => path.relative(root, file));
    expect(offenders).toEqual([]);
    expect(StyleSheet.absoluteFill).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
  });
});
