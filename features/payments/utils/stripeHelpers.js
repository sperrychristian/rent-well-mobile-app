// pure helpers for bank payments through Stripe: what the owner's Get paid card says for each account state,
// and the words for a bank payment's status, so the screens and the tests read the same table

// the Get paid card for each StripeAccount status (API.md), button is what the card's button says
const account_views = {
  not_started: {
    title: 'Get paid by bank',
    body: 'Let tenants pay rent by bank account in the app. Stripe sends the money to your bank. It takes about 5 minutes to set up.',
    button: 'Set Up Bank Payments',
    tone: 'neutral',
    icon: 'card-outline',
  },
  in_progress: {
    title: 'Finish setting up bank payments',
    body: "You started setting up with Stripe but didn't finish. Pick up where you left off.",
    button: 'Continue Setup',
    tone: 'warning',
    icon: 'time-outline',
  },
  restricted: {
    title: 'Stripe needs more information',
    body: 'Stripe needs a bit more before tenants can pay you by bank. It only takes a minute.',
    button: 'Update Details',
    tone: 'warning',
    icon: 'alert-circle-outline',
  },
  ready: {
    title: 'Bank payments are on',
    body: 'Tenants can pay rent by bank account. Payouts go to your bank.',
    button: 'Manage Payouts',
    tone: 'success',
    icon: 'checkmark-circle-outline',
  },
};

// the words and button for each Stripe account state, not started is the fallback
export function stripeAccountView(status) {
  return account_views[status] || account_views.not_started;
}

// the card shows until bank payments are ready, then Settings keeps only the Manage payouts row
export function showsGetPaidCard(account) {
  return !!account && account.status !== 'ready';
}

// milestone 3 follow-ups: bank payments run on Stripe's test keys in this deployment (the API refuses a live
// key unless ALLOW_LIVE_STRIPE is set). the API doesn't say which mode its key is in, so the note shows
// whenever bank payments are on, which only happens in real mode (the demo's pretend payment never shows it)
export const stripe_test_note = 'Test mode: use Stripe test bank details';

// what a tenant reads before their first bank payment
export const ach_explanation =
  'Bank payments take a few business days to clear, and the bank can send one back (for example, if ' +
  "there isn't enough money in the account). Your balance only goes down once the payment clears.";

// a bank payment is still moving while it's pending or processing, so the detail screen keeps checking
export function isBankPaymentMoving(payment) {
  return (
    !!payment &&
    payment.method === 'stripe_ach' &&
    (payment.status === 'pending' || payment.status === 'processing')
  );
}

// the line under a bank payment on its detail screen, null for anything that isn't one
export function bankPaymentNote(payment) {
  if (!payment || payment.method !== 'stripe_ach') {
    return null;
  }
  switch (payment.status) {
    case 'pending':
      return {
        tone: 'neutral',
        text: 'Started. If you closed the bank page before finishing, this payment will cancel on its own.',
      };
    case 'processing':
      return {
        tone: 'info',
        text: "The bank is moving the money. It usually takes about 4 business days, and the balance won't change until it clears.",
      };
    case 'succeeded':
      return { tone: 'success', text: 'The bank payment cleared and counts toward the balance.' };
    case 'failed':
      return {
        tone: 'danger',
        text:
          'The bank payment failed' +
          (payment.failure_reason ? ': ' + payment.failure_reason : '.') +
          ' Nothing was taken. You can try again or pay another way.',
      };
    case 'returned':
      return {
        tone: 'danger',
        text:
          'The bank sent this payment back' +
          (payment.failure_reason ? ': ' + payment.failure_reason : '.') +
          ' The rent is owed again.',
      };
    case 'voided':
      return {
        tone: 'neutral',
        text: "The bank page wasn't finished, so this payment was canceled.",
      };
    default:
      return null;
  }
}

// how long the detail screen keeps checking a moving bank payment, and how often
export const bank_poll_ms = 4000;
export const bank_poll_limit_ms = 60000;
