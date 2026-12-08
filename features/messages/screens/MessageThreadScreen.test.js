import { FlatList, StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../../../App';
import { navigation_ref } from '../../../util/navigationRef';
import { setActiveScheme } from '../../../constants/theme';
import { seededApi, signInAs } from '../../../scripts/testing/fakeApi';

// phone bugs 3: a brand new conversation showed "No messages yet" upside down on Android, because the
// inverted list flipped it and the screen flipped it again. these open the real App signed in to a test
// account against the fake rent-well-api

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@expo-google-fonts/fraunces', () => ({
  useFonts: () => [true, null],
  Fraunces_400Regular: 1,
  Fraunces_500Medium: 1,
}));
jest.mock('@expo-google-fonts/dm-sans', () => ({
  DMSans_400Regular: 1,
  DMSans_500Medium: 1,
  DMSans_600SemiBold: 1,
}));

jest.setTimeout(40000);

let api;

// lets the fetches and timers finish
async function settle(rounds) {
  for (let index = 0; index < (rounds || 6); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// opens the App signed in, then the thread
async function openThread(user_id, conversation_id) {
  await signInAs(api, user_id);
  forgetNavigationState();
  render(<App />);
  await settle(12);
  act(() => navigation_ref.navigate('MessageThread', { conversationId: conversation_id }));
  await settle();
}

// every transform from this element up to the root, so a flip anywhere above it shows up
function transformsAbove(element) {
  const transforms = [];
  let node = element;
  while (node) {
    const style = StyleSheet.flatten(node.props.style);
    if (style && style.transform) {
      transforms.push(style.transform);
    }
    node = node.parent;
  }
  return transforms;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  forgetNavigationState();
  setActiveScheme('light');
  api = seededApi();
});

describe('an empty conversation', () => {
  test('shows the empty state the right way up, with no inverted list around it', async () => {
    api.state.messages['convo-sam'] = [];
    await openThread('owner-taylor', 'convo-sam');

    const title = screen.getByText('No messages yet');
    expect(
      screen.getByText('Say hello! Type a message below to start the conversation.'),
    ).toBeTruthy();
    expect(transformsAbove(title)).toEqual([]);
    expect(screen.getByTestId('thread-empty')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(FlatList)).toHaveLength(0);

    // the header line has the other person's name, never a stand-in
    expect(screen.getByText(/^Sam /)).toBeTruthy();
    expect(screen.queryByText(/undefined|\bnull\b|NaN|\[object Object\]/)).toBeNull();

    // the message box is still there and sends the first message
    fireEvent.changeText(screen.getByLabelText('Message'), 'Hi Sam, welcome in.');
    fireEvent.press(screen.getByLabelText('Send message'));
    await settle();
    expect(api.state.messages['convo-sam'].map((message) => message.body)).toContain(
      'Hi Sam, welcome in.',
    );
    expect(screen.getByText('Hi Sam, welcome in.')).toBeTruthy();
    expect(screen.queryByText('No messages yet')).toBeNull();
    expect(screen.UNSAFE_getByType(FlatList).props.inverted).toBe(true);
  });
});

describe('a conversation with messages', () => {
  test('keeps the inverted list, newest at the bottom, with no empty state', async () => {
    await openThread('owner-taylor', 'convo-sam');
    const list = screen.UNSAFE_getByType(FlatList);
    expect(list.props.inverted).toBe(true);
    expect(list.props.data.length).toBeGreaterThan(0);
    expect(list.props.ListEmptyComponent).toBeUndefined();
    expect(screen.queryByText('No messages yet')).toBeNull();
    expect(screen.queryByTestId('thread-empty')).toBeNull();
  });
});
