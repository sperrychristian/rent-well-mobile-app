// milestone 3 device fixes: who owns the bottom safe area, in one place
// the tab bar (App.js, MainTabs) already makes itself SIZES.tab_bar + insets.bottom tall, so a screen
// inside the tabs that pads insets.bottom again leaves an empty band above the tab bar (the gap on the
// Home tab). the rule: a tab screen adds 0, everything else (a drawer section, a screen pushed over the
// tabs, a modal) reaches the bottom of the screen itself and adds the inset
import { useContext } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';

// the bottom padding a screen needs for the safe area: 0 inside the tabs, the inset anywhere else
export function screenBottomPadding(is_in_tabs, bottom_inset) {
  return is_in_tabs ? 0 : bottom_inset || 0;
}

// the hook version: pass true or false, or leave it out and I check whether the screen is inside the tab bar
// (the bottom tab navigator only provides its height to its own screens)
export function useScreenBottomPadding(is_in_tabs) {
  const insets = useSafeAreaInsets();
  const tab_bar_height = useContext(BottomTabBarHeightContext);
  const in_tabs = is_in_tabs === undefined ? tab_bar_height !== undefined : is_in_tabs;
  return screenBottomPadding(in_tabs, insets.bottom);
}
