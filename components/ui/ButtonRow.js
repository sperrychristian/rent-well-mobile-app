import { Children, cloneElement, isValidElement, useState } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { buttonWordWidth } from './Button';
import { SPACING } from '../../constants/theme';

// phone bugs 3: two or three buttons side by side, each an equal share of the row, the way the forms have
// always looked. on a narrow phone or with big text a share can get smaller than a word in the label, and
// the word got cut off, so the row measures itself and stacks the buttons full width when any of them
// wouldn't fit its share. the order stays the same (Cancel above Save when stacked). a label that wraps
// between words is fine, the same as before, it only stacks when a single word can't fit
// props: style (the row's own spacing), gap (between the buttons, SPACING.sm by default), testID, children
// (Button or PrimaryButton, a false or null child is skipped like anywhere else)

// true when the longest word of every button's label fits in an equal share of the row width
export function fitsSideBySide(buttons, row_width, gap, font_scale) {
  if (!row_width || buttons.length < 2) {
    return true;
  }
  const share = (row_width - gap * (buttons.length - 1)) / buttons.length;
  return buttons.every(
    (button) => buttonWordWidth(button.title, button.size, button.has_icon, font_scale) <= share,
  );
}

// the row, or the stack when it doesn't fit
function ButtonRow(props) {
  const [row_width, setRowWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const gap = props.gap === undefined ? SPACING.sm : props.gap;
  const buttons = Children.toArray(props.children).filter(isValidElement);
  const described = buttons.map((button) => ({
    title: String(button.props.title || ''),
    size: button.props.size,
    has_icon: !!button.props.icon || !!button.props.loading,
  }));
  const side_by_side = fitsSideBySide(described, row_width, gap, fontScale);

  // measures the row so the buttons can be checked against their share
  function onRowLayout(event) {
    const next_width = Math.floor(event.nativeEvent.layout.width);
    if (next_width !== row_width) {
      setRowWidth(next_width);
    }
  }

  return (
    <View
      style={[props.style, side_by_side ? styles.row : styles.stack, { gap: gap }]}
      onLayout={onRowLayout}
      testID={props.testID}
    >
      {buttons.map((button) =>
        cloneElement(button, {
          style: [button.props.style, side_by_side ? styles.share : styles.full],
        }),
      )}
    </View>
  );
}

export default ButtonRow;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  stack: {
    flexDirection: 'column',
  },
  // an equal share, the side margin Button carries would make the pair wider than the row
  share: {
    flex: 1,
    marginHorizontal: 0,
  },
  // stacked, every button takes the whole width (and a flex: 1 from the screen's style can't squash its height)
  full: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    alignSelf: 'stretch',
    marginHorizontal: 0,
  },
});
