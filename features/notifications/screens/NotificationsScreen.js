import { useEffect, useState } from 'react';
import { View, Text, ScrollView, Switch, AppState } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import EmptyState from '../../../components/ui/EmptyState';
import Card from '../../../components/Card';
import ListRow from '../../../components/ui/ListRow';
import InlineError from '../../../components/ui/InlineError';
import PrimaryButton from '../../../components/PrimaryButton';
import { useAuth } from '../../../store/AuthContext';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { useToast } from '../../../components/ui/Toast';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
  sendTestPush,
} from '../../../util/data/push';
import {
  permissionState,
  askPermission,
  registerThisPhone,
  openSystemSettings,
  pushUnavailableReason,
} from '../../../util/push';
import { preferenceRows, permissionWords, testPushWords } from '../utils/notificationHelpers';
import { COLORS, SIZES, SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import { screenSidePadding } from '../../../util/layout';

// Phase 5: Settings, Notifications. the phone's permission (with a way to iOS Settings when it's off),
// one switch per category from GET and PUT /me/notification-preferences, the payment problems that are
// always on, and Send test notification (POST /me/push/test). the demo sends nothing, so it only says so
function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  // final demo pass: this screen runs full width, so on its side the notch side gets its inset too
  const container_style = [styles.container, screenSidePadding(insets)];
  const { user } = useAuth();
  const { demo_mode } = useWorkOrders();
  const toast = useToast();
  const navigation = useNavigation();
  const real = !!user && !demo_mode;
  // milestone 3 follow-ups: this build sends no pushes (constants/features.js), so the switches and the test
  // button would do nothing. the screen says so instead and doesn't load the preferences
  const push_off = real && pushUnavailableReason() === 'disabled';
  const [permission, setPermission] = useState('loading');
  // 'loading', 'ready', or 'error'
  const [status, setStatus] = useState(real && !push_off ? 'loading' : 'ready');
  const [preferences, setPreferences] = useState(null);
  const [error_message, setErrorMessage] = useState('');
  const [save_error, setSaveError] = useState('');
  const [saving, setSaving] = useState('');
  const [testing, setTesting] = useState(false);

  // the state is set in the .then callback, so the effect below never sets state while it runs (the React
  // Compiler lint rule), and it behaves the same as awaiting it
  function loadPermission() {
    return permissionState({ is_demo: !real }).then(setPermission);
  }

  // the fetch on its own, with no spinner first, so the first load can run from the effect (status already
  // starts at 'loading' in real mode). The state is set in callbacks, same reason as loadPermission
  function fetchPreferences() {
    if (!real || push_off) {
      return Promise.resolve();
    }
    return getNotificationPreferences().then(
      (loaded) => {
        setPreferences(loaded);
        setStatus('ready');
      },
      (error) => {
        setErrorMessage(error.message);
        setStatus('error');
      },
    );
  }

  // Try Again: show the spinner, then fetch
  async function loadPreferences() {
    if (!real) {
      return;
    }
    setStatus('loading');
    await fetchPreferences();
  }

  useEffect(() => {
    loadPermission();
    fetchPreferences();
    // coming back from iOS Settings shows the new permission right away
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        loadPermission();
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real]);

  // the switch moves right away, a failed save puts it back and says so
  async function toggle(key, value) {
    const before = preferences;
    setSaveError('');
    setSaving(key);
    setPreferences({ ...before, [key]: value });
    try {
      setPreferences(await updateNotificationPreferences({ [key]: value }));
    } catch (error) {
      setPreferences(before);
      setSaveError(error.message);
    }
    setSaving('');
  }

  // asks for push permission, registers the phone if allowed, then shows the new state
  async function turnOn() {
    if (await askPermission()) {
      await registerThisPhone();
    }
    loadPermission();
  }

  // asks the API to send a test push to this account's phones and says how many it reached
  async function sendTest() {
    setTesting(true);
    try {
      const result = await sendTestPush();
      toast.show(testPushWords(result.devices), 'notifications-outline');
    } catch (error) {
      toast.show(error.message, 'alert-circle-outline');
    }
    setTesting(false);
  }

  if (!real) {
    return (
      <ScrollView style={container_style}>
        <Card>
          <Text style={styles.heading}>Notifications</Text>
          <Text style={styles.body}>
            The demo doesn&apos;t send notifications. With an account you pick which ones you get
            here: messages, repairs, payments, rent reminders, and lease changes.
          </Text>
        </Card>
      </ScrollView>
    );
  }

  if (push_off) {
    return (
      <ScrollView style={container_style} contentContainerStyle={styles.off_content}>
        <EmptyState
          icon="notifications-off-outline"
          title="No push notifications in this build"
          message="New messages, repairs, and payments still show up in the app: the unread counts on the tabs and the lines on your home screen."
          action_label="Back to Settings"
          action_icon="arrow-back-outline"
          onAction={() => navigation.goBack()}
        />
      </ScrollView>
    );
  }

  const words = permissionWords(permission, pushUnavailableReason());
  const rows = preferenceRows(user.role);

  return (
    <ScrollView
      style={container_style}
      contentContainerStyle={{ paddingBottom: insets.bottom + SPACING.lg }}
    >
      <Card>
        <Text style={styles.heading}>On this phone</Text>
        <Text style={styles.body}>{words.title}</Text>
        <Text style={styles.detail}>{words.detail}</Text>
        {permission === 'denied' ? (
          <PrimaryButton
            title="Open iPhone Settings"
            icon="settings-outline"
            variant="secondary"
            onPress={openSystemSettings}
            style={styles.button}
          />
        ) : null}
        {permission === 'undetermined' ? (
          <PrimaryButton
            title="Turn On Notifications"
            icon="notifications-outline"
            onPress={turnOn}
            style={styles.button}
          />
        ) : null}
      </Card>

      {status === 'error' ? (
        <InlineError message={error_message} onRetry={loadPreferences} style={styles.banner} />
      ) : null}
      {save_error ? (
        <InlineError
          message={save_error}
          onRetry={() => setSaveError('')}
          retry_label="OK"
          style={styles.banner}
        />
      ) : null}

      <Card>
        <Text style={styles.heading}>What you get</Text>
        <Text style={styles.detail}>For every phone you&apos;re signed in on.</Text>
        {status === 'loading' ? <Text style={styles.detail}>Loading your choices...</Text> : null}
        {status === 'ready' && preferences
          ? rows.map((row) => (
              <View key={row.key} style={styles.row}>
                <View style={styles.row_text}>
                  <Text style={styles.body}>{row.label}</Text>
                  <Text style={styles.detail}>{row.detail}</Text>
                </View>
                <Switch
                  value={!!preferences[row.key]}
                  onValueChange={(value) => toggle(row.key, value)}
                  disabled={!!saving}
                  trackColor={{ false: COLORS.border_strong, true: COLORS.success }}
                  accessibilityLabel={row.label}
                />
              </View>
            ))
          : null}
        {/* payment failures and returns can't be turned off on the server, so they're shown as always on */}
        <View style={styles.row}>
          <View style={styles.row_text}>
            <Text style={styles.body}>Payment failed or returned</Text>
            <Text style={styles.detail}>
              {user.role === 'owner'
                ? 'Always on, so a bounced payment or a failed payout never goes unseen.'
                : "Always on, so you know right away when a bank payment didn't go through."}
            </Text>
          </View>
          <Text style={styles.always}>Always on</Text>
        </View>
      </Card>

      <ListRow
        icon="paper-plane-outline"
        title={testing ? 'Sending...' : 'Send test notification'}
        subtitle="Checks that this phone gets them"
        onPress={testing ? undefined : sendTest}
        style={styles.test_row}
      />
    </ScrollView>
  );
}

export default NotificationsScreen;

const styles = themedStyles((COLORS) => ({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: SIZES.screen_padding,
  },
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  body: {
    ...TYPE.body,
    color: COLORS.text,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginTop: SPACING.xs,
  },
  always: {
    ...TYPE.body_small,
    color: COLORS.success_text,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    minHeight: SIZES.touch,
    marginTop: SPACING.md,
  },
  row_text: {
    flex: 1,
  },
  button: {
    marginHorizontal: 0,
    marginTop: SPACING.md,
  },
  banner: {
    marginTop: SPACING.md,
  },
  test_row: {
    marginTop: SPACING.md,
  },
  off_content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
  },
}));
