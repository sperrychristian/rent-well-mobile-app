// milestone 3 device fixes: the one keyboard wrapper every screen and sheet uses in place of
// KeyboardAvoidingView. it keeps whatever bottom padding its style already has and adds the part of
// the screen the keyboard covers, so the last field or the message box sits right above the keyboard
// props: style, children, testID, extra_offset (more room on top of the keyboard, 0 by default),
//   scroll_ref (a ScrollView ref, when set the focused field scrolls into view as the keyboard opens),
//   content_pads_inset (false for a sheet in a Modal, which doesn't pad the bottom safe area itself)
// it sits flush with the bottom of the screen in every place it's used (a pushed screen or a sheet's
// backdrop), so a header above it doesn't change how much the keyboard overlaps it
import { useContext } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { keyboardPadding, useKeyboardHeight, useScrollToFocusedInput } from '../../util/keyboard';

// the bottom padding a style already asks for, from paddingBottom, paddingVertical, or padding
export function baseBottomPadding(style) {
  const flat = StyleSheet.flatten(style) || {};
  if (typeof flat.paddingBottom === 'number') {
    return flat.paddingBottom;
  }
  if (typeof flat.paddingVertical === 'number') {
    return flat.paddingVertical;
  }
  return typeof flat.padding === 'number' ? flat.padding : 0;
}

// I add the keyboard height as bottom padding so the field stays visible
function KeyboardAvoider(props) {
  const keyboard_height = useKeyboardHeight();
  // read straight from the context so a sheet rendered on its own (in a test) gets 0 instead of throwing
  const insets = useContext(SafeAreaInsetsContext) || { bottom: 0 };
  const keyboard_padding = keyboardPadding(
    keyboard_height,
    insets.bottom,
    Platform.OS,
    props.extra_offset,
    props.content_pads_inset,
  );
  useScrollToFocusedInput(props.scroll_ref, keyboard_height);

  return (
    <View
      testID={props.testID}
      style={[
        props.style,
        keyboard_padding > 0 && {
          paddingBottom: baseBottomPadding(props.style) + keyboard_padding,
        },
      ]}
    >
      {props.children}
    </View>
  );
}

export default KeyboardAvoider;
