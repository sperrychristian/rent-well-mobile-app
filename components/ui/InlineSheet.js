import { useEffect, useState } from 'react';
import { View, Animated, BackHandler, StyleSheet, useWindowDimensions } from 'react-native';

// milestone 3 follow-ups: a sheet drawn inside the screen instead of in a native Modal window
// on Android only the app's main window tells React Native about the keyboard (and its insets), so a form
// in a Modal window can't move out of the keyboard's way. this covers the screen it's drawn in with an
// absolutely positioned view, so KeyboardAvoider gets the keyboard events like any screen does
// it takes the same props a Modal does (visible, animationType 'slide' or 'none', onRequestClose) so a form
// can swap one for the other, and it has to be drawn at the screen's root, not inside a list or scroll view
// one difference from a Modal: the screen's header stays above it, so the back button still works
export const inline_sheet_slide_ms = 250;

// the sheet, or nothing while it's closed
function InlineSheet(props) {
  const { height } = useWindowDimensions();
  const animated = props.animationType === 'slide';
  // 1 is below the screen, 0 is in place. it starts below so the first frame never flashes the sheet
  const [slide] = useState(() => new Animated.Value(animated ? 1 : 0));
  const visible = !!props.visible;
  const onRequestClose = props.onRequestClose;

  // slides up from below the screen each time it opens (Reduce Motion passes animationType 'none')
  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    slide.setValue(animated ? 1 : 0);
    if (!animated) {
      return undefined;
    }
    const animation = Animated.timing(slide, {
      toValue: 0,
      duration: inline_sheet_slide_ms,
      useNativeDriver: true,
    });
    animation.start();
    return () => {
      animation.stop();
      // back below the screen, ready for the next time it opens
      slide.setValue(1);
    };
  }, [visible, animated, slide]);

  // the Android back button closes the sheet first, the way it closes a Modal, instead of leaving the screen
  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onRequestClose) {
        onRequestClose();
      }
      return true;
    });
    return () => subscription.remove();
  }, [visible, onRequestClose]);

  if (!visible) {
    return null;
  }

  const translate_y = slide.interpolate({ inputRange: [0, 1], outputRange: [0, height] });
  return (
    <Animated.View
      style={[styles.cover, { transform: [{ translateY: translate_y }] }]}
      // screen readers stay inside the sheet, like they do in a Modal
      accessibilityViewIsModal
      testID={props.testID}
    >
      <View style={styles.fill}>{props.children}</View>
    </Animated.View>
  );
}

export default InlineSheet;

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    elevation: 10,
  },
  fill: {
    flex: 1,
  },
});
