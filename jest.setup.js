// test-only setup: small stand-ins for native pieces the render tests touch, nothing here ships in the app

// icons draw as their name, so a test can still find them and the font never has to load
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  const Icon = (props) => <Text accessible={false}>{props.name}</Text>;
  return { Ionicons: Icon };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(() => Promise.resolve(true)),
}));

// the drawer pulls in Reanimated and the gesture handler, these are their own test stand-ins
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
require('react-native-gesture-handler/jestSetup');

// assignment 12: the tests have no Keychain, so SecureStore says it isn't there and the session falls back
// to AsyncStorage (util/sessionStorage.test.js turns it on to check the SecureStore path)
jest.mock('expo-secure-store', () => {
  const saved = new Map();
  return {
    __saved: saved,
    __available: { value: false },
    AFTER_FIRST_UNLOCK: 0,
    isAvailableAsync: jest.fn(async () => require('expo-secure-store').__available.value),
    setItemAsync: jest.fn(async (key, value) => {
      saved.set(key, value);
    }),
    getItemAsync: jest.fn(async (key) => (saved.has(key) ? saved.get(key) : null)),
    deleteItemAsync: jest.fn(async (key) => {
      saved.delete(key);
    }),
  };
});

// the Express API move: a GET that can't reach the server tries twice more after a pause, the tests have no time
// to wait, so the pauses are zero here (util/api.test.js sets its own)
require('./util/api').api_settings.retry_delays_ms = [0, 0];

// Phase 2: the tests never open a real socket. this pretend one never connects, so the open thread uses the
// 8 second check, util/socket.test.js hands in its own with setSocketFactory
jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    on: jest.fn(),
    onAny: jest.fn(),
    emit: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn(),
    removeAllListeners: jest.fn(),
    auth: {},
  })),
}));

// Phase 2: the photo shrinking needs the native module, the tests get a copy that hands back the same photo
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: jest.fn((uri) => ({
      resize: jest.fn(),
      renderAsync: jest.fn(async () => ({
        saveAsync: jest.fn(async () => ({ uri: uri + '#small', width: 1600, height: 1200 })),
      })),
    })),
  },
}));

// the photo upload reads and sends the file natively (util/uploads.js), so the tests never touch a real file:
// every photo exists with this many bytes and every PUT answers 200, util/uploads.test.js changes both
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  FileSystemUploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
  FileSystemSessionType: { BACKGROUND: 0, FOREGROUND: 1 },
  getInfoAsync: jest.fn(async (uri) => ({
    exists: true,
    uri: uri,
    size: 482113,
    isDirectory: false,
  })),
  copyAsync: jest.fn(async () => {}),
  createUploadTask: jest.fn((url, file_uri, options, callback) => ({
    uploadAsync: jest.fn(async () => {
      if (callback) {
        callback({ totalBytesSent: 482113, totalBytesExpectedToSend: 482113 });
      }
      return { status: 200, body: '', headers: {} };
    }),
  })),
}));

// Phase 2: the offline banner reads the network state, the tests use the package's own stand-in
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// Phase 5: the tests never reach the phone's notifications. by default this is a simulator (isDevice false),
// so push quietly does nothing in every app test, util/push.test.js turns it into a phone
jest.mock('expo-device', () => ({ __esModule: true, isDevice: false }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({
    granted: false,
    status: 'undetermined',
    canAskAgain: true,
  })),
  requestPermissionsAsync: jest.fn(async () => ({
    granted: false,
    status: 'denied',
    canAskAgain: false,
  })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[test-phone]' })),
  setNotificationChannelAsync: jest.fn(async () => null),
  setBadgeCountAsync: jest.fn(async () => true),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponseAsync: jest.fn(async () => null),
  AndroidImportance: { HIGH: 4 },
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3 },
}));

// Phase 6: Sentry's native side isn't in the tests, util/crashReporting.test.js checks the calls
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  setUser: jest.fn(),
}));

// assignment 14: the map is a plain View in tests, each Marker a View that keeps its onPress so a test can tap it,
// and the ref has the fit call the screen makes once the map is ready
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MapView = React.forwardRef(function MapView(props, ref) {
    React.useImperativeHandle(ref, () => ({
      fitToCoordinates: jest.fn(),
      animateToRegion: jest.fn(),
    }));
    // the real map calls onMapReady once, so the stand-in does too
    const onMapReady = props.onMapReady;
    React.useEffect(() => {
      if (onMapReady) {
        onMapReady();
      }
    }, [onMapReady]);
    return (
      <View testID={props.testID} accessibilityLabel={props.accessibilityLabel}>
        {props.children}
      </View>
    );
  });
  const Marker = (props) => (
    <View testID={props.testID} accessibilityLabel={props.title} onPress={props.onPress} />
  );
  return { __esModule: true, default: MapView, Marker: Marker };
});

// assignment 14: no GPS in tests. permission says no until a test says otherwise, the geocoders find nothing
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  hasServicesEnabledAsync: jest.fn(async () => true),
  getCurrentPositionAsync: jest.fn(async () => {
    throw new Error('no GPS in tests');
  }),
  getLastKnownPositionAsync: jest.fn(async () => null),
  reverseGeocodeAsync: jest.fn(async () => []),
  geocodeAsync: jest.fn(async () => []),
}));
