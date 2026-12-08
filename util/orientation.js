// milestone 3: the app turns with the phone now (app.json orientation "default"), these are the small pieces
// the screens and sheets share for it
import { useWindowDimensions } from 'react-native';

// React Native's Modal only allows portrait on iOS unless it's told otherwise, so every sheet passes this list,
// or a sheet opened in landscape would spin the app back to portrait
export const modal_orientations = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
];

// in landscape the homes go two columns wide, so the content can get wider than the usual phone column
export const landscape_content_max_width = 1000;

// true when the window is wider than it is tall, pulled out so the tests can check it without a phone
export function isLandscapeSize(width, height) {
  return width > height;
}

// I read the window size with useWindowDimensions so the layout switches the moment the phone turns
export function useIsLandscape() {
  const { width, height } = useWindowDimensions();
  return isLandscapeSize(width, height);
}

// final demo pass: how many columns the home rows get. one in portrait, two on a phone on its side, and three
// once the window is wide enough that each column still has room for a title and a subtitle (a tablet)
export const grid_three_column_width = 1000;

// the column count for a window size, pulled out so the tests can check it without a phone
export function gridColumnsFor(width, height) {
  if (!isLandscapeSize(width, height)) {
    return 1;
  }
  return width >= grid_three_column_width ? 3 : 2;
}

// the hook version, it changes the moment the phone turns
export function useGridColumns() {
  const { width, height } = useWindowDimensions();
  return gridColumnsFor(width, height);
}
