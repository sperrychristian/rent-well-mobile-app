import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Card from '../../../components/Card';
import Button from '../../../components/ui/Button';
import InlineError from '../../../components/ui/InlineError';
import ListRow from '../../../components/ui/ListRow';
import { stripeAccountView, showsGetPaidCard, stripe_test_note } from '../utils/stripeHelpers';
import { SIZES, SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';

// Phase 4: the owner's "Get paid" card for bank payments through Stripe, until the account is ready
// props: stripe (from useStripeAccount), show_manage (Settings also shows Manage payouts once it's ready)
// nothing shows for 'off' (a tenant, the demo, or a server with no Stripe key), and manual tracking keeps working
// the flow: the API makes a Stripe onboarding link, util/stripeBrowser.js opens it, and when the sheet closes
// useStripeAccount re-reads the account from the server. In Expo Go the rentwell:// link can't close the sheet, so
// it gets closed by hand and the re-read still catches up
function GetPaidCard(props) {
  const stripe = props.stripe;
  if (!stripe || stripe.status === 'off' || stripe.status === 'loading') {
    return null;
  }
  if (stripe.status === 'error') {
    return (
      <Card>
        <Text style={styles.title}>Bank payments</Text>
        <InlineError message={stripe.error} onRetry={stripe.reload} />
      </Card>
    );
  }
  if (!showsGetPaidCard(stripe.account)) {
    return props.show_manage ? (
      <ListRow
        icon="cash-outline"
        title="Manage payouts"
        subtitle="Your bank account, payouts, and tax forms in Stripe"
        onPress={stripe.openPayouts}
        accessibilityLabel="Manage payouts"
      />
    ) : null;
  }
  const view = stripeAccountView(stripe.account.status);
  return (
    <Card>
      <View style={styles.head}>
        <Ionicons name={view.icon} size={SIZES.icon} color={styles.title.color} />
        <Text style={styles.title}>{view.title}</Text>
      </View>
      <Text style={styles.body}>{view.body}</Text>
      <Text style={styles.test_note}>{stripe_test_note}</Text>
      <InlineError
        message={stripe.action_error}
        onRetry={stripe.startSetup}
        retry_label="Try Again"
      />
      <Button
        title={view.button}
        icon="open-outline"
        loading={stripe.busy}
        onPress={stripe.startSetup}
        style={styles.button}
      />
      <Text style={styles.fine_print}>
        Until then you can keep recording payments yourself, like you do now.
      </Text>
    </Card>
  );
}

export default GetPaidCard;

const styles = themedStyles((COLORS) => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  title: {
    ...TYPE.heading,
    color: COLORS.text,
  },
  body: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
  },
  button: {
    marginTop: SPACING.md,
  },
  test_note: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.warning_text,
    marginTop: SPACING.sm,
  },
  fine_print: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginTop: SPACING.sm,
  },
}));
