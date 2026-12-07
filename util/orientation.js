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
