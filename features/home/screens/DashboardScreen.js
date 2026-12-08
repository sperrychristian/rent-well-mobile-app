import { View, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScreenBottomPadding, screenSidePadding } from '../../../util/layout';
import { SPACING, SIZES } from '../../../constants/theme';
import PrimaryButton from '../../../components/PrimaryButton';
import DemoBanner from '../../../components/DemoBanner';
import SummaryBlock from '../../../components/ui/SummaryBlock';
import ProgressLine from '../../../components/ui/ProgressLine';
import ListRow from '../../../components/ui/ListRow';
import FadeInView from '../../../components/ui/FadeInView';
import LogoutButton from '../../auth/components/LogoutButton';
import HomeTopBar from '../components/HomeTopBar';
import HeroNote from '../components/HeroNote';
import OnboardingCard from '../components/OnboardingCard';
import GetPaidCard from '../../payments/components/GetPaidCard';
import { useStripeAccount } from '../../payments/hooks/useStripeAccount';
import DemoTourSheet from '../components/DemoTourSheet';
import { useDemoTour } from '../hooks/useDemoTour';
import { useMessages } from '../../../store/MessagesContext';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { useAuth } from '../../../store/AuthContext';
import { useTenants } from '../../../store/TenantsContext';
import { openCount, activeCount } from '../../workOrders/utils/workOrderHelpers';
import { monthlyTotals, shortMonth } from '../utils/overviewStats';
import { formatCurrency, formatCents } from '../../../util/formatCurrency';
import { useLedger } from '../../../store/LedgerContext';
import { ownerPaymentsLine, behindSummary, monthTitle } from '../../payments/utils/ledgerHelpers';
import { collectedShare, monthOf } from '../../payments/utils/ledgerMath';
import { demo_landlord } from '../../messages/data/sampleThreads';
import { leasesSummary, urgentLease } from '../../leases/utils/leaseHelpers';
import { useProfitReport } from '../../profit/hooks/useProfitReport';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { withDataScreen } from '../../../components/ui/DataScreen';
import {
  useIsLandscape,
  useGridColumns,
  landscape_content_max_width,
} from '../../../util/orientation';
import ResponsiveGrid from '../../../components/ui/ResponsiveGrid';

// the fintech pass: an overview like a bank's home screen, a hello, one indigo summary card with this month's
// spending and its trend, three key numbers, the four things landlords open most, then everything else
// the Hearth pass: the wordmark and your initials on top, then one big number (rent collected this month)
// with a thin progress line and one line about who's behind, then every place to go as plain rows
function DashboardScreen(props) {
  // Firebase has no live updates, so this screen reloads quietly when it comes back into view
  useRefreshOnFocus(props.navigation, ['orders', 'ledger', 'messages', 'tenants', 'expenses']);
  // need the insets so the demo banner clears the notch and status bar
  const insets = useSafeAreaInsets();
  // milestone 3 device fixes: this is a tab screen, the tab bar already pads the home indicator, so 0 here
  const bottom_padding = useScreenBottomPadding(true);
  // milestone 3: in landscape the hero and the rows sit side by side instead of one long column
  const is_landscape = useIsLandscape();
  // final demo pass: the rows go 2 or 3 across in landscape so nothing leaves a big empty space
  const grid_columns = useGridColumns();
  const { unread_total } = useMessages();
  // open_count only exists in real mode, so the badge stays hidden in the demo
  const { orders, expenses, documents, checklists, demo_mode, is_remote } = useWorkOrders();
  const { user } = useAuth();
  // Phase 4: a real landlord's bank payments setup, the card hides once it's ready (and for the demo)
  const stripe = useStripeAccount(!!user && !demo_mode && user.role === 'owner');
  const { tenants } = useTenants();
  // the summary row counts from the lists already on hand, the same numbers the list screens show
  const open_orders = openCount(orders);
  const in_progress_orders = activeCount(orders) - open_orders;
  const active_tenants = tenants.filter((tenant) => tenant.is_active).length;
  // leases come with the tenants, the row says how many end soon and the terracotta line names the soonest
  const leases_line = leasesSummary(tenants);
  const urgent_lease = urgentLease(tenants);
  // this month's net from the profit report (the server's in real mode), like "$2,340 net this month"
  const profit = useProfitReport(String(new Date().getFullYear()), null);
  const this_profit_month = profit.report
    ? profit.report.total.months[new Date().getMonth()]
    : null;
  // rent this month from the ledger already in memory: what needs doing first, and what's come in
  const ledger_store = useLedger();
  const rent = ownerPaymentsLine(
    ledger_store.ledgers,
    ledger_store.today,
    ledger_store.current_summary,
  );
  const behind = behindSummary(ledger_store.ledgers, ledger_store.today);
  // this month's spending and the five months before it, from the expenses already loaded on the phone
  const months = monthlyTotals(expenses, new Date(), 6);
  const this_month = months[months.length - 1];
  const open_checklists = checklists.filter((checklist) => !checklist.completed).length;
  const name = user && user.name ? user.name : demo_mode ? demo_landlord.name : '';
  // the demo opens a short tour the first time, real mode never does
  const tour = useDemoTour(demo_mode);

  let note = { text: 'Everyone is paid up', tone: 'success', icon: 'checkmark-circle-outline' };
  if (behind.count > 0) {
    note = {
      text:
        (behind.count === 1 ? '1 tenant is behind, ' : behind.count + ' tenants are behind, ') +
        formatCents(behind.cents) +
        ' in total',
      tone: 'danger',
      icon: 'time-outline',
    };
  } else if (rent.claims > 0) {
    note = { text: rent.text, tone: 'warning', icon: 'hourglass-outline' };
  } else if (ledger_store.ledgers.length === 0) {
    note = { text: 'Set up rent to start tracking', tone: 'neutral', icon: 'card-outline' };
  }

  return (
    <View style={[styles.container, { paddingBottom: bottom_padding }]}>
      {/* it scrolls now, the header takes some room and a small phone can't fit every button */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          // the side insets keep the content clear of the notch when the phone is on its side
          screenSidePadding(insets),
          is_landscape && styles.content_landscape,
        ]}
      >
        {/* only shows while the demo is running */}
        <DemoBanner />
        <HomeTopBar name={name} onProfile={() => props.navigation.navigate('Settings')} />
        {/* a new landlord's first-run checklist, it hides itself in the demo and once it's done */}
        <OnboardingCard navigation={props.navigation} />
        {/* Phase 4: Get paid by bank, until Stripe says the account is ready */}
        <GetPaidCard stripe={stripe} />

        <View testID={is_landscape ? 'home-landscape' : 'home-portrait'}>
          {/* the hero: the big title, a hello, and the numbers worth a glance */}
          <FadeInView index={0} style={is_landscape ? styles.columns : null}>
            {/* in landscape the big number and its notes sit side by side across the top */}
            <View style={is_landscape ? styles.column : null}>
              <SummaryBlock
                label={'Collected in ' + monthTitle(monthOf(ledger_store.today)).split(' ')[0]}
                value={formatCents(rent.collected_cents)}
                caption={'of ' + formatCents(rent.expected_cents) + ' expected'}
              >
                <ProgressLine
                  share={collectedShare(rent.collected_cents, rent.expected_cents)}
                  label={
                    Math.round(collectedShare(rent.collected_cents, rent.expected_cents) * 100) +
                    ' percent of expected rent collected'
                  }
                  style={styles.progress}
                />
              </SummaryBlock>
            </View>
            <View style={is_landscape ? styles.column : null}>
              <HeroNote
                text={note.text}
                tone={note.tone}
                icon={note.icon}
                accessibilityHint="Opens Payments and Rent"
                onPress={() => props.navigation.navigate('Payments')}
              />
              {/* only when a lease ends within 30 days, so it stays quiet the rest of the year */}
              {urgent_lease ? (
                <HeroNote
                  text={urgent_lease.text}
                  tone="danger"
                  icon="document-text-outline"
                  accessibilityHint="Opens the lease"
                  onPress={() =>
                    props.navigation.navigate('TenantLease', { tenancyId: urgent_lease.tenancy_id })
                  }
                />
              ) : null}
            </View>
          </FadeInView>

          <FadeInView index={1} style={is_landscape ? styles.rows_landscape : styles.rows}>
            <ResponsiveGrid columns={grid_columns} testID={'home-grid-' + grid_columns}>
              <ListRow
                icon="card-outline"
                title="Payments"
                subtitle={rent.text}
                subtitle_tone={rent.tone === 'danger' ? 'danger' : undefined}
                divider
                onPress={() => props.navigation.navigate('Payments')}
              />
              {/* counts the orders nobody has started yet */}
              <ListRow
                icon="construct-outline"
                title="Work orders"
                subtitle={
                  open_orders === 0 && in_progress_orders <= 0
                    ? 'Nothing open'
                    : open_orders +
                      ' open' +
                      (in_progress_orders > 0 ? ', ' + in_progress_orders + ' in progress' : '')
                }
                divider
                onPress={() => props.navigation.navigate('WorkOrders')}
              />
              <ListRow
                icon="chatbubble-outline"
                title="Messages"
                subtitle={unread_total ? unread_total + ' unread' : 'All caught up'}
                divider
                onPress={() => props.navigation.navigate('Messages')}
              />
              <ListRow
                icon="people-outline"
                title="Tenants"
                subtitle={
                  active_tenants + (active_tenants === 1 ? ' current tenant' : ' current tenants')
                }
                divider
                onPress={() => props.navigation.navigate('Tenants')}
              />
              <ListRow
                icon="document-outline"
                title="Leases"
                subtitle={leases_line.text}
                divider
                onPress={() => props.navigation.navigate('Leases')}
              />
              <ListRow
                icon="trending-up-outline"
                title="Profit"
                subtitle={
                  this_profit_month
                    ? formatCents(this_profit_month.net_cents, { cents: false }) + ' net this month'
                    : 'Rent in, expenses out'
                }
                subtitle_tone={
                  this_profit_month && this_profit_month.net_cents < 0 ? 'danger' : undefined
                }
                divider
                onPress={() => props.navigation.navigate('Profit')}
              />
              <ListRow
                icon="receipt-outline"
                title="Expenses"
                subtitle={
                  formatCurrency(this_month.total) + ' spent in ' + shortMonth(this_month.month)
                }
                divider
                onPress={() => props.navigation.navigate('Expenses')}
              />
              <ListRow
                icon="document-text-outline"
                title="Documents"
                subtitle={documents.length + (documents.length === 1 ? ' file' : ' files')}
                divider
                onPress={() => props.navigation.navigate('Documents')}
              />
              <ListRow
                icon="checkbox-outline"
                title="Checklist"
                subtitle={
                  open_checklists === 0
                    ? 'Move-in and move-out'
                    : open_checklists + (open_checklists === 1 ? ' in progress' : ' in progress')
                }
                divider
                onPress={() => props.navigation.navigate('Checklist')}
              />
              {/* rent due dates, lease ends, and work order dates on one month */}
              <ListRow
                icon="calendar-outline"
                title="Calendar"
                subtitle="Rent due dates, lease ends, repairs"
                onPress={() => props.navigation.navigate('Calendar')}
              />
            </ResponsiveGrid>

            {/* the temporary tenant form, real mode hides it since only tenants can file requests there */}
            {!is_remote && (
              <PrimaryButton
                title="New Work Order"
                icon="add-circle-outline"
                variant="secondary"
                style={styles.new_order_button}
                onPress={() => props.navigation.navigate('NewWorkOrder')}
              />
            )}
            {/* only shows for a signed-in account, not in the demo */}
            <LogoutButton style={styles.logout_button} />
          </FadeInView>
        </View>
      </ScrollView>
      <DemoTourSheet visible={tour.visible} role="owner" onClose={tour.close} />
    </View>
  );
}

// never blank while the Firebase data loads: a spinner, then the error with Try Again, or a banner
export default withDataScreen(DashboardScreen, {
  stores: ['orders', 'ledger', 'tenants'],
  label: 'Loading your rentals',
});

const styles = themedStyles((COLORS) => ({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: SPACING.md,
    paddingHorizontal: SIZES.screen_padding,
    paddingBottom: SPACING.xl,
    width: '100%',
    maxWidth: SIZES.content_max_width,
    alignSelf: 'center',
  },
  progress: {
    marginTop: SPACING.sm,
  },
  rows: {
    marginTop: SPACING.lg,
  },
  // landscape: wider content, two columns, and the rows start level with the hero
  content_landscape: {
    maxWidth: landscape_content_max_width,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xl,
  },
  column: {
    flex: 1,
  },
  rows_landscape: {
    marginTop: SPACING.lg,
  },
  new_order_button: {
    marginHorizontal: 0,
    marginTop: SPACING.lg,
  },
  logout_button: {
    marginTop: SPACING.md,
  },
}));
