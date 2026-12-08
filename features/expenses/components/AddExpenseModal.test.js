import { render, screen, fireEvent, within } from '@testing-library/react-native';
import AddExpenseModal from './AddExpenseModal';

// milestone 3 device fixes: the Add Expense choices moved to the shared ChoiceChips and the outlined
// SegmentedControl, and these check the saved values didn't change with them

// the Reduce Motion check settles after the render, so it's pinned off here to keep act() quiet
jest.mock('../../../components/ui/useReduceMotion', () => ({
  useReduceMotion: () => false,
}));

let mock_expenses = null;
jest.mock('../../../store/ExpensesContext', () => ({
  useExpenses: () => mock_expenses,
}));

// this project has no jest-native matchers, so a small one that reads accessibilityState
expect.extend({
  toHaveAccessibilityState(element, expected) {
    const state = element.props.accessibilityState || {};
    const pass = Object.keys(expected).every((key) => state[key] === expected[key]);
    return {
      pass: pass,
      message: () =>
        'expected accessibilityState ' +
        JSON.stringify(state) +
        ' to have ' +
        JSON.stringify(expected),
    };
  },
});

const demo_options = {
  is_remote: false,
  categories: ['Repairs', 'Utilities', 'Insurance', 'Supplies', 'Travel'],
  payment_methods: ['Card', 'Cash', 'Check', 'Bank transfer', 'Other'],
  property_names: [],
};

const remote_options = {
  is_remote: true,
  categories: ['Repairs', 'Utilities', 'Taxes'],
  payment_methods: ['Card', 'ACH'],
  property_names: ['12 Oak St', '48 Cedar Ave'],
};

const phone_properties = ['12 Oak St', '48 Cedar Ave', '9 Elm Ct'];

// renders the open form on the Expenses screen setup (extras on) and hands back the save spy
function renderForm(options) {
  mock_expenses = options;
  const onSave = jest.fn();
  render(
    <AddExpenseModal
      visible
      allow_extras
      onSave={onSave}
      onClose={jest.fn()}
      property_names={phone_properties}
    />,
  );
  return onSave;
}

describe('Add Expense choices', () => {
  test('category, property, and payment method are radio chips, and the picks save as before', () => {
    const onSave = renderForm(demo_options);

    const categories = within(screen.getByTestId('expense-category'));
    expect(categories.getAllByRole('radio')).toHaveLength(demo_options.categories.length);
    fireEvent.press(categories.getByRole('radio', { name: 'Utilities' }));
    expect(categories.getByRole('radio', { name: 'Utilities' })).toHaveAccessibilityState({
      selected: true,
      checked: true,
    });

    fireEvent.press(
      within(screen.getByTestId('expense-property')).getByRole('radio', { name: '48 Cedar Ave' }),
    );
    fireEvent.press(
      within(screen.getByTestId('expense-payment-method')).getByRole('radio', { name: 'Check' }),
    );
    fireEvent.press(
      within(screen.getByTestId('expense-repeat')).getByRole('radio', { name: 'Monthly' }),
    );
    fireEvent.changeText(screen.getByPlaceholderText('e.g. 45.00'), '45');
    fireEvent.press(screen.getByText('Save'));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({
      amount: 45,
      category: 'Utilities',
      property: '48 Cedar Ave',
      payment_method: 'Check',
      repeat: 'Monthly',
      split_properties: null,
    });
  });

  test('the defaults are still Repairs, Card, and no repeat', () => {
    renderForm(demo_options);
    expect(
      within(screen.getByTestId('expense-category')).getByRole('radio', { name: 'Repairs' }),
    ).toHaveAccessibilityState({ selected: true });
    expect(
      within(screen.getByTestId('expense-payment-method')).getByRole('radio', { name: 'Card' }),
    ).toHaveAccessibilityState({ selected: true });
    expect(
      within(screen.getByTestId('expense-repeat')).getByRole('radio', { name: 'None' }),
    ).toHaveAccessibilityState({ selected: true });
  });

  test('split with is a multi choice of checkboxes that toggle on and off', () => {
    const onSave = renderForm(demo_options);
    fireEvent(screen.getAllByRole('switch')[1], 'valueChange', true);

    const split = within(screen.getByTestId('expense-split-properties'));
    expect(split.getAllByRole('checkbox')).toHaveLength(phone_properties.length);
    fireEvent.press(split.getByRole('checkbox', { name: '12 Oak St' }));
    fireEvent.press(split.getByRole('checkbox', { name: '9 Elm Ct' }));
    fireEvent.press(split.getByRole('checkbox', { name: '48 Cedar Ave' }));
    fireEvent.press(split.getByRole('checkbox', { name: '48 Cedar Ave' }));
    expect(split.getByRole('checkbox', { name: '9 Elm Ct' })).toHaveAccessibilityState({
      checked: true,
    });
    // repeat goes away while splitting, same as before
    expect(screen.queryByTestId('expense-repeat')).toBeNull();

    fireEvent.changeText(screen.getByPlaceholderText('e.g. 45.00'), '90');
    fireEvent.press(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      property: '',
      repeat: 'None',
      split_properties: ['12 Oak St', '9 Elm Ct'],
    });
  });

  test("real mode offers the server's lists and no repeat", () => {
    renderForm(remote_options);
    expect(
      within(screen.getByTestId('expense-category'))
        .getAllByRole('radio')
        .map((chip) => {
          return chip.props.accessibilityLabel;
        }),
    ).toEqual(remote_options.categories);
    expect(within(screen.getByTestId('expense-payment-method')).getAllByRole('radio')).toHaveLength(
      2,
    );
    expect(within(screen.getByTestId('expense-property')).getAllByRole('radio')).toHaveLength(
      remote_options.property_names.length,
    );
    expect(screen.queryByTestId('expense-repeat')).toBeNull();
  });

  test('a typed property still works and the chips follow it', () => {
    const onSave = renderForm(demo_options);
    fireEvent.changeText(
      screen.getByPlaceholderText('Pick one above or type a property'),
      '9 Elm Ct',
    );
    expect(
      within(screen.getByTestId('expense-property')).getByRole('radio', { name: '9 Elm Ct' }),
    ).toHaveAccessibilityState({ selected: true });
    fireEvent.changeText(screen.getByPlaceholderText('e.g. 45.00'), '12');
    fireEvent.press(screen.getByText('Save'));
    expect(onSave.mock.calls[0][0].property).toBe('9 Elm Ct');
  });
});
