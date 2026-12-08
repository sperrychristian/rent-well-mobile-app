// milestone 3 device fixes: one keyboard height for the whole app
// on Android 15+ the app is edge-to-edge, so the window no longer shrinks when the keyboard opens
// (adjustResize does nothing anymore, in a Modal too) and KeyboardAvoidingView with 'height' or no
// behavior left the message box under the keyboard. instead I listen to the keyboard events myself and
// pad the bottom by how much of the screen the keyboard covers
import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, TextInput } from 'react-native';

// how far below the field I leave room when I scroll it into view, so it isn't flush with the keyboard
export const focus_margin = 24;

// iOS tells me before the keyboard moves (so the padding animates with it), Android only after
export function keyboardEventNames(os) {
  return os === 'ios'
    ? { show: 'keyboardWillShow', hide: 'keyboardWillHide' }
    : { show: 'keyboardDidShow', hide: 'keyboardDidHide' };
}

// the keyboard's height from a show event, 0 when the event has no size
export function keyboardHeightFrom(event) {
  const height = event && event.endCoordinates ? event.endCoordinates.height : 0;
  return typeof height === 'number' && height > 0 ? height : 0;
}

// how much bottom padding the content needs so nothing sits under the keyboard
// iOS reports the keyboard's full height, which already covers the home indicator area, Android reports
// the height above the navigation bar (React Native takes the bar off), so the covered part of the screen
// is the height on iOS and the height plus the bar on Android. when the content already pads the bottom
// inset itself (content_pads_inset, the default) I take the inset off so there's no extra gap. the sheets
// in a Modal don't pad it, so they get the whole covered part
export function keyboardPadding(
  keyboard_height,
  bottom_inset,
  os,
  extra_offset,
  content_pads_inset,
) {
  const extra = extra_offset || 0;
  const inset = bottom_inset || 0;
  if (!keyboard_height || keyboard_height <= 0) {
    return 0;
  }
  const covered = os === 'ios' ? keyboard_height : keyboard_height + inset;
  const already_padded = content_pads_inset === false ? 0 : inset;
  return Math.max(0, covered - already_padded) + extra;
}

// the current keyboard height (0 when it's closed), and it stops listening when the screen goes away
export function useKeyboardHeight() {
  const [keyboard_height, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const names = keyboardEventNames(Platform.OS);
    // iOS gets the same easing as the keyboard so the content slides with it instead of jumping
    const animateWith = (event) => {
      if (Platform.OS === 'ios' && event && event.duration) {
        LayoutAnimation.configureNext({
          duration: event.duration,
          update: { duration: event.duration, type: event.easing || 'keyboard' },
        });
      }
    };
    const show = Keyboard.addListener(names.show, (event) => {
      animateWith(event);
      setKeyboardHeight(keyboardHeightFrom(event));
    });
    const hide = Keyboard.addListener(names.hide, (event) => {
      animateWith(event);
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return keyboard_height;
}

// how far a scroll view has to move so the field fits: positive scrolls down, negative scrolls up, 0 stays
export function scrollDeltaFor(scroll_top, scroll_height, input_top, input_height, margin) {
  const room = margin === undefined ? focus_margin : margin;
  const visible_bottom = scroll_top + scroll_height;
  const input_bottom = input_top + input_height;
  if (input_bottom + room > visible_bottom) {
    // a field taller than the view lines its top up instead, so the start of what they type shows
    const fit_delta = input_bottom + room - visible_bottom;
    const top_delta = input_top - scroll_top - room;
    return Math.min(fit_delta, Math.max(top_delta, 0));
  }
  if (input_top - room < scroll_top) {
    return input_top - room - scroll_top;
  }
  return 0;
}

// measures the focused field against the scroll view and scrolls just enough to show it
// it does nothing when no field is focused or the field isn't inside this scroll view
export function scrollFocusedIntoView(scroll_view, margin) {
  const input = TextInput.State.currentlyFocusedInput();
  if (!scroll_view || !input || !input.measureInWindow || !input.measureLayout) {
    return;
  }
  const native = scroll_view.getNativeScrollRef ? scroll_view.getNativeScrollRef() : null;
  const inner = scroll_view.getInnerViewRef ? scroll_view.getInnerViewRef() : null;
  if (!native || !inner || !native.measureInWindow) {
    return;
  }
  native.measureInWindow((scroll_x, scroll_y, scroll_width, scroll_height) => {
    input.measureInWindow((input_x, input_y, input_width, input_height) => {
      const delta = scrollDeltaFor(scroll_y, scroll_height, input_y, input_height, margin);
      if (delta === 0) {
        return;
      }
      input.measureLayout(
        inner,
        (content_x, content_y) => {
          // where the scroll view is now: the field's spot in the content minus where it shows on screen
          const current_offset = content_y - (input_y - scroll_y);
          scroll_view.scrollTo({ x: 0, y: Math.max(0, current_offset + delta), animated: true });
        },
        () => {},
      );
    });
  });
}

// when the keyboard opens (or changes height) I wait a moment for the new padding to lay out, then
// bring the focused field into view in the scroll view the ref points at
export function useScrollToFocusedInput(scroll_ref, keyboard_height) {
  useEffect(() => {
    if (!scroll_ref || keyboard_height <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => scrollFocusedIntoView(scroll_ref.current), 60);
    return () => clearTimeout(timer);
  }, [scroll_ref, keyboard_height]);
}
