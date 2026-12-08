import { useEffect, useRef } from 'react';
import { Text, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../../../components/Card';
import PrimaryButton from '../../../components/PrimaryButton';
import DemoBanner from '../../../components/DemoBanner';
import LogoutButton from '../../auth/components/LogoutButton';
import { useAuth } from '../../../store/AuthContext';
import { useAppRole } from '../../auth/hooks/useAppRole';
import { demo_tenant } from '../../tenants/data/sampleTenants';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { SIZES, SPACING, TYPE } from '../../../constants/theme';
import { formatCurrency } from '../../../util/formatCurrency';
import ListRow from '../../../components/ui/ListRow';
import DemoTourSheet from '../../home/components/DemoTourSheet';
import { useDemoTour } from '../../home/hooks/useDemoTour';
import { themedStyles } from '../../../util/themedStyles';
import SegmentedControl from '../../../components/ui/SegmentedControl';
import { useTheme } from '../../../store/ThemeContext';
import SecurityCard from '../../security/components/SecurityCard';
import InlineError from '../../../components/ui/InlineError';
import SignInMethodsCard from '../components/SignInMethodsCard';
import DeleteAccountCard from '../components/DeleteAccountCard';
import GetPaidCard from '../../payments/components/GetPaidCard';
import { useStripeAccount } from '../../payments/hooks/useStripeAccount';
import { displayEmail } from '../../../util/appleAuth';
import ProfilePhotoCard from '../../profile/components/ProfilePhotoCard';

const appearance_choices = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

// stub for the assignment: the future home for account details, notification settings, the mileage rate,
// and Log Out (the old Log Out buttons on the homes still work, this is just the spot it moves to later)
function SettingsScreen(props) {
  const insets = useSafeAreaInsets();
  const { user, reloadUser } = useAuth();
  const { demo_mode, mileage_rate, cloud_error, cloud_status, clearCloudError } = useWorkOrders();
  // the demo has a side now, so the role comes from the demo while it runs and from the account otherwise
  const role = useAppRole();
  // owners and the demo get the mileage rate, tenants don't track mileage
  // (the tenant side of the demo is a tenant here too, so it skips it)
  const shows_mileage = role === 'owner';
  // the demo tour opens again from here, it only means something while the demo runs
  const tour = useDemoTour(false);
  // Appearance is saved on this phone, so it stays the same before login, in the demo, and after logging out
  const theme = useTheme();
  // Phase 4: bank payments through Stripe, real landlords only (tenants and the demo never see it)
  const stripe = useStripeAccount(!!user && !demo_mode && user.role === 'owner');
  // profile photos: the photo's url only lasts 5 minutes, so opening Settings gets a fresh one quietly
  const navigation = props.navigation;
  const signed_in = !!user && !demo_mode;
  // reloadUser is a new function every render, so the listener reads the newest one from here
  const reload_ref = useRef(reloadUser);
  useEffect(() => {
    reload_ref.current = reloadUser;
  });
  useEffect(() => {
    if (!signed_in || !navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    return navigation.addListener('focus', () => reload_ref.current && reload_ref.current());
  }, [navigation, signed_in]);

  return (
    <ScrollView
      style={styles.container}
      // the first card has its own top margin, the demo banner needs the padding since it has none
      contentContainerStyle={{
        paddingTop: demo_mode ? SPACING.md : 0,
        paddingBottom: insets.bottom + SPACING.lg,
      }}
    >
      {/* only shows while the demo is running, it's the demo's way out */}
      <DemoBanner />

      {/* a mileage rate that didn't save says so here, Log Out stays reachable either way */}
      {cloud_status === 'ready' && cloud_error ? (
        <InlineError
          message={cloud_error}
          onRetry={clearCloudError}
          retry_label="OK"
          style={styles.banner}
        />
      ) : null}

      <Card>
        <Text style={styles.heading}>Profile</Text>
        {/* profile photos: choose, take, or remove my photo, the demo keeps it on the phone */}
        <ProfilePhotoCard
          name={user ? user.name : role === 'tenant' ? demo_tenant.name : 'Demo landlord'}
        />
        {user ? (
          <>
            <Text style={styles.body}>{user.name}</Text>
            {/* Phase 3: an Apple Hide My Email address reads Hidden by Apple */}
            <Text style={styles.detail}>{displayEmail(user.email)}</Text>
            <Text style={styles.detail}>{user.role === 'tenant' ? 'Tenant' : 'Landlord'}</Text>
          </>
        ) : (
          <>
            <Text style={styles.body}>
              {role === 'tenant' ? demo_tenant.name : 'Demo landlord'}
            </Text>
            <Text style={styles.detail}>
              {role === 'tenant' ? 'Tenant (demo)' : 'Landlord (demo)'}
            </Text>
            <Text style={styles.detail}>Demo mode, no account. Nothing here is saved.</Text>
          </>
        )}
      </Card>

      <Card>
        <Text style={styles.heading}>Appearance</Text>
        <SegmentedControl
          label="Appearance"
          options={appearance_choices}
          value={theme.preference}
          onChange={theme.setPreference}
        />
        <Text style={styles.detail}>
          {theme.preference === 'system'
            ? "Follows your phone, it's " + (theme.is_dark ? 'dark' : 'light') + ' right now.'
            : 'Saved on this phone, for every account and the demo.'}
        </Text>
      </Card>

      {/* Face ID or Touch ID, only for a signed-in account (the demo and signed out are never locked) */}
      {user && !demo_mode ? <SecurityCard /> : null}

      {/* Phase 5: which pushes this account gets, and the phone's permission */}
      <ListRow
        icon="notifications-outline"
        title="Notifications"
        subtitle={demo_mode ? 'The demo sends none' : 'Messages, repairs, payments, rent, leases'}
        onPress={() => props.navigation.navigate('Notifications')}
        style={styles.tour_row}
      />

      {/* Phase 4: Get paid by bank until it's ready, then the Manage payouts row */}
      <GetPaidCard stripe={stripe} show_manage />

      {/* Phase 3: Email, Google, and Apple sign in, real accounts only */}
      {user && !demo_mode ? <SignInMethodsCard /> : null}

      {shows_mileage && (
        <Card>
          <Text style={styles.heading}>Mileage rate</Text>
          <Text style={styles.body}>{formatCurrency(mileage_rate)} per mile</Text>
          <Text style={styles.detail}>You change it in the Mileage Log for now.</Text>
          <PrimaryButton
            title="Open Mileage Log"
            icon="car-outline"
            variant="secondary"
            onPress={() => props.navigation.navigate('Mileage')}
            style={styles.mileage_button}
          />
        </Card>
      )}

      {demo_mode && (
        <ListRow
          icon="compass-outline"
          title="Take the tour"
          subtitle="Four things to try in the demo"
          onPress={tour.open}
          style={styles.tour_row}
        />
      )}

      <Card>
        <Text style={styles.heading}>What&apos;s planned</Text>
        <Text style={styles.body}>Editing your name and email, and changing your password.</Text>
      </Card>

      {/* only shows for a signed-in account */}
      <LogoutButton style={styles.logout_button} />

      {/* Phase 3: in-app account deletion, real accounts only, after Log Out so it's never tapped by mistake */}
      {user && !demo_mode ? <DeleteAccountCard /> : null}
      <DemoTourSheet
        visible={tour.visible}
        role={role === 'tenant' ? 'tenant' : 'owner'}
        onClose={tour.close}
      />
    </ScrollView>
  );
}

export default SettingsScreen;

const styles = themedStyles((COLORS) => ({
  banner: {
    marginHorizontal: SIZES.screen_padding,
    marginTop: SPACING.md,
  },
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
  },
  mileage_button: {
    marginHorizontal: 0,
    marginTop: SPACING.sm,
  },
  tour_row: {
    marginTop: SPACING.md,
  },
  logout_button: {
    width: '100%',
    alignSelf: 'center',
    marginHorizontal: 0,
  },
}));
