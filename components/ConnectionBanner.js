import { useContext, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaInsetsContext, initialWindowMetrics } from 'react-native-safe-area-context';
import { onApiEvent } from '../util/api';
import { FONTS, SPACING } from '../constants/theme';
import { themedStyles } from '../util/themedStyles';

// Phase 2: a slim line at the top when the phone is offline or the API says it's down for an update
// only for a signed-in account (props.active), the demo works offline so it never shows there
// a failure reading the network state just means no banner, it never blocks a screen
// it wraps the navigator: while it shows, it sits under the status bar and the screens below get a top
// inset of 0, so their headers don't leave a second gap
export const maintenance_banner_ms = 60 * 1000;

// the one line the banner shows, offline wins over maintenance since it's the one the person can fix
export function bannerText(offline, maintenance) {
  if (offline) {
    return "You're offline. Saved lists still show, changes need a connection.";
  }
  if (maintenance) {
    return 'Rent Well is down for a short update. Try again in a few minutes.';
  }
  return '';
}

// a thin banner at the top that listens for losing the network and for the API's maintenance answer
function ConnectionBanner(props) {
  const [offline, setOffline] = useState(false);
  const [maintenance, setMaintenance] = useState(false);

  useEffect(() => {
    if (!props.active) {
      return undefined;
    }
    let stop = () => {};
    try {
      stop = NetInfo.addEventListener((state) => {
        // isInternetReachable is null while it's still checking, so only a clear false counts
        setOffline(state.isConnected === false || state.isInternetReachable === false);
      });
    } catch {
      console.log('Could not watch the network state');
    }
    return () => {
      try {
        stop();
      } catch {
        // already stopped
      }
    };
  }, [props.active]);

  useEffect(() => {
    if (!props.active) {
      return undefined;
    }
    let timer = null;
    const stop = onApiEvent((event_name) => {
      if (event_name !== 'maintenance') {
        return;
      }
      setMaintenance(true);
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => setMaintenance(false), maintenance_banner_ms);
    });
    return () => {
      stop();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [props.active]);

  // it sits above the navigator, which is what adds the safe area provider, so the context can be empty here
  // so it falls back to the insets the phone had at launch, then to none
  const insets = useContext(SafeAreaInsetsContext) ||
    (initialWindowMetrics && initialWindowMetrics.insets) || {
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    };
  const text = props.active ? bannerText(offline, maintenance) : '';
  if (!text) {
    return props.children || null;
  }
  return (
    <View style={styles.frame}>
      <View
        style={[styles.banner, { paddingTop: insets.top + SPACING.sm }]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Ionicons
          name={offline ? 'cloud-offline-outline' : 'construct-outline'}
          size={16}
          color={styles.text.color}
        />
        <Text style={styles.text}>{text}</Text>
      </View>
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
        <View style={styles.frame}>{props.children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

export default ConnectionBanner;

const styles = themedStyles((COLORS) => ({
  frame: {
    flex: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.warning_tint,
  },
  text: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.warning_text,
  },
}));
