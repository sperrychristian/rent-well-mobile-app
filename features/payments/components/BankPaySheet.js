import { useState } from 'react';
import { Text } from 'react-native';
import FormSheet from './FormSheet';
import { Field, MoneyField } from './FormBits';
import { useLedger } from '../../../store/LedgerContext';
import { makeIdempotencyKey } from '../utils/ledgerApi';
import { ach_explanation, stripe_test_note } from '../utils/stripeHelpers';
import { parseAmountToCents, centsToInputText } from '../../../util/formatCurrency';
import { openStripePage, checkout_return_url } from '../../../util/stripeBrowser';
import { SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';

// Phase 4: Pay with bank account (ACH). It explains how bank payments work (every time, it's two sentences),
// asks for the amount, starts the payment with one idempotency key per open sheet (a retry never makes a second
// payment), opens Stripe Checkout, and hands the payment id back so Payment Record can follow it
// the demo makes a clearly fake one with no network. props: visible, tenancy_id, suggested_cents,
// onClose, onDone(payment_id)
// in Expo Go the rentwell:// return link can't come back into the app, so the Checkout sheet stays open until
// it's closed by hand. That's fine because the app never trusts the link, it asks the server for the status
function BankPaySheet(props) {
  const ledger_store = useLedger();
  const is_demo = ledger_store.is_demo;
  const [amount_text, setAmountText] = useState(
    props.suggested_cents > 0 ? centsToInputText(props.suggested_cents) : '',
  );
  const [error, setError] = useState('');
  const [field_error, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);
  const [idempotency_key] = useState(() => makeIdempotencyKey());

  // checks the amount, starts the bank payment with this sheet's one idempotency key, and opens Stripe Checkout
  async function submit() {
    if (busy) {
      return;
    }
    const amount_cents = parseAmountToCents(amount_text);
    if (!amount_cents || amount_cents <= 0) {
      setFieldError('Enter how much to pay.');
      return;
    }
    setFieldError('');
    setError('');
    setBusy(true);
    try {
      const result = await ledger_store.payByBank(props.tenancy_id, {
        amount_cents: amount_cents,
        applies_to: 'rent',
        idempotency_key: idempotency_key,
      });
      if (result.checkout_url) {
        // the browser closes on rentwell://payments/checkout, success or canceled, and either way the
        // payment is asked for again on Payment Record (the link's result is never trusted)
        await openStripePage(result.checkout_url, checkout_return_url);
        if (ledger_store.reloadQuietly) {
          await ledger_store.reloadQuietly();
        }
      }
      setBusy(false);
      props.onDone(result.payment.id);
    } catch (pay_error) {
      setBusy(false);
      setError(pay_error.message);
    }
  }

  return (
    <FormSheet
      visible={props.visible}
      title={is_demo ? 'Pay with bank account (demo)' : 'Pay with bank account'}
      subtitle={
        is_demo
          ? 'A pretend bank payment. Nothing leaves the phone, and it clears in a moment.'
          : 'Stripe opens next so you can connect your bank.'
      }
      error={error}
      submit_label={is_demo ? 'Pay (Demo)' : 'Continue to Bank'}
      submit_icon="card-outline"
      busy={busy}
      onSubmit={submit}
      onClose={props.onClose}
    >
      <Text style={styles.explanation} accessibilityRole="text">
        {ach_explanation}
      </Text>
      {is_demo ? null : <Text style={styles.test_note}>{stripe_test_note}</Text>}
      <Field label="Amount" error={field_error}>
        <MoneyField
          value={amount_text}
          onChangeText={(text) => {
            setAmountText(text);
            setFieldError('');
          }}
          error={field_error}
          label="Amount"
        />
      </Field>
    </FormSheet>
  );
}

export default BankPaySheet;

const styles = themedStyles((COLORS) => ({
  test_note: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.warning_text,
    marginBottom: SPACING.sm,
  },
  explanation: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginBottom: SPACING.md,
  },
}));
