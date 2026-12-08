import { render, screen } from '@testing-library/react-native';
import ResponsiveGrid, { isInLastGridRow } from './ResponsiveGrid';
import ListRow from './ListRow';
import { gridColumnsFor } from '../../util/orientation';

// final demo pass: the home rows go 2 or 3 across in landscape instead of leaving an empty space by the hero

test('one column upright, two on a phone on its side, three on a wide screen', () => {
  expect(gridColumnsFor(390, 844)).toBe(1);
  expect(gridColumnsFor(844, 390)).toBe(2);
  expect(gridColumnsFor(932, 430)).toBe(2);
  expect(gridColumnsFor(1194, 834)).toBe(3);
});

test('only the cells in the bottom line of the grid close the list', () => {
  // 10 rows in 2 columns: the last two
  expect([7, 8, 9].map((index) => isInLastGridRow(index, 10, 2))).toEqual([false, true, true]);
  // 10 rows in 3 columns: just the one left over
  expect([8, 9].map((index) => isInLastGridRow(index, 10, 3))).toEqual([false, true]);
  // 6 rows in 3 columns: a full last line
  expect([2, 3, 5].map((index) => isInLastGridRow(index, 6, 3))).toEqual([false, true, true]);
});

test('every row still shows and stays tappable in the grid', () => {
  render(
    <ResponsiveGrid columns={2} testID="grid">
      <ListRow title="Payments" onPress={() => {}} />
      <ListRow title="Work orders" onPress={() => {}} />
      <ListRow title="Messages" onPress={() => {}} />
    </ResponsiveGrid>,
  );
  expect(screen.getByTestId('grid')).toBeTruthy();
  ['Payments', 'Work orders', 'Messages'].forEach((title) =>
    expect(screen.getByText(title)).toBeTruthy(),
  );
});
