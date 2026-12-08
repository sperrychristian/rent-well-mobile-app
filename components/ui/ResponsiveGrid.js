import { Children, cloneElement, isValidElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { SPACING } from '../../constants/theme';

// final demo pass: the home rows in landscape. one long column left a big empty space next to the hero, so
// here the rows flow left to right into 2 or 3 columns. each one is a ListRow, and the rows in the bottom
// line of the grid close with the line under them (no divider), the way the last row of a list always does
// props: columns (1 just draws the children as they are), testID, style, children (ListRows)

// true when a cell sits in the bottom line of the grid, so its row should draw the closing line
export function isInLastGridRow(index, count, columns) {
  const last_row_size = count % columns || columns;
  return index >= count - last_row_size;
}

function ResponsiveGrid(props) {
  const columns = props.columns || 1;
  const children = Children.toArray(props.children).filter(isValidElement);
  if (columns <= 1) {
    return (
      <View style={props.style} testID={props.testID}>
        {children}
      </View>
    );
  }
  const cell_width = 100 / columns + '%';
  return (
    <View style={[styles.grid, props.style]} testID={props.testID}>
      {children.map((child, index) => (
        <View key={child.key || index} style={[styles.cell, { width: cell_width }]}>
          {cloneElement(child, { divider: !isInLastGridRow(index, children.length, columns) })}
        </View>
      ))}
    </View>
  );
}

export default ResponsiveGrid;

// the cells pad half a gap on each side, and the grid takes that half back at its edges so the outer rows
// still line up with the hero above them
const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -SPACING.md / 2,
  },
  cell: {
    paddingHorizontal: SPACING.md / 2,
  },
});
