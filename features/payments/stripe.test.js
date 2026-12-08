import { useEffect } from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../../App';
import { navigation_ref } from '../../util/navigationRef';
import {
  stripeAccountView,
  showsGetPaidCard,
  bankPaymentNote,
  isBankPaymentMoving,
  bank_poll_ms,
  bank_poll_limit_ms,
} from './utils/stripeHelpers';
import { methodLabel, paymentStatusLine } from './utils/ledgerHelpers';
import { useBankPaymentPolling } from './hooks/useBankPaymentPolling';
import { fromApiPayment } from './utils/ledgerApi';
import { startBankPayment } from '../../util/data/stripe';
import { setAuthToken, clearAuthToken } from '../../util/authToken';
import { seededApi, uninstallFakeApi, signInAs } from '../../scripts/testing/fakeApi';
import { formatCents } from '../../util/formatCurrency';

// Phase 4: Stripe Connect onboarding for landlords and bank (ACH) rent payments for tenants, against the
// fake API: the account states, the request body and its idempotency key, the in-app browser, every bank
// payment status, a double tap, the polling, and the balance for pending, succeeded, and returned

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
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(async () => ({ type: 'cancel' })),
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));

jest.setTimeout(30000);

const WebBrowser = jest.requireMock('expo-web-browser');

async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function route() {
  return navigation_ref.getCurrentRoute().name;
}

async function launchAs(server, user_id, route_name) {
  await signInAs(server, user_id);
  forgetNavigationState();
  render(<App />);
  await settle(12);
  if (route_name) {
    act(() => navigation_ref.navigate(route_name));
    await settle();
  }
}

beforeEach(async () => {
  await AsyncStorage.clear();
  WebBrowser.openAuthSessionAsync.mockReset();
  WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'cancel' });
  WebBrowser.openBrowserAsync.mockClear();
});

afterEach(() => {
  uninstallFakeApi();
  jest.useRealTimers();
});

describe('the pure helpers', () => {
  test('each account state has its own card, and the card hides once ready', () => {
    expect(stripeAccountView('not_started').button).toBe('Set Up Bank Payments');
    expect(stripeAccountView('in_progress').button).toBe('Continue Setup');
    expect(stripeAccountView('restricted').title).toBe('Stripe needs more information');
    expect(stripeAccountView('ready').button).toBe('Manage Payouts');
    expect(stripeAccountView('something_new').button).toBe('Set Up Bank Payments');
    expect(showsGetPaidCard({ status: 'restricted' })).toBe(true);
    expect(showsGetPaidCard({ status: 'ready' })).toBe(false);
  });

  test('every bank payment status has its words, and the reason shows on failed and returned', () => {
    const bank = (status, failure_reason) => ({
      method: 'stripe_ach',
      status,
      failure_reason,
      paid_on: '2026-12-01',
    });
    expect(bankPaymentNote(bank('pending')).text).toMatch(/Started/);
    expect(bankPaymentNote(bank('processing')).text).toMatch(/4 business days/);
    expect(bankPaymentNote(bank('succeeded')).text).toMatch(/cleared/);
    expect(bankPaymentNote(bank('failed', 'Not enough money')).text).toMatch(
      /failed: Not enough money/,
    );
    expect(bankPaymentNote(bank('returned', 'Account closed')).text).toMatch(
      /sent this payment back: Account closed/,
    );
    expect(bankPaymentNote(bank('voided')).text).toMatch(/canceled/);
    expect(bankPaymentNote({ method: 'zelle', status: 'succeeded' })).toBeNull();
    expect(isBankPaymentMoving(bank('pending'))).toBe(true);
    expect(isBankPaymentMoving(bank('processing'))).toBe(true);
    expect(isBankPaymentMoving(bank('succeeded'))).toBe(false);
    expect(methodLabel('stripe_ach')).toBe('Bank (ACH)');
    expect(paymentStatusLine(bank('returned', 'Account closed')).text).toBe(
      'Returned by the bank: Account closed',
    );
  });

  test('the server payment maps failureReason and provider', () => {
    const payment = fromApiPayment({
      id: 'p1',
      amountCents: 100,
      method: 'stripe_ach',
      status: 'failed',
      failureReason: 'Not enough money',
      provider: 'stripe',
      submittedBy: 'tenant',
    });
    expect(payment).toMatchObject({
      failure_reason: 'Not enough money',
      provider: 'stripe',
      source: 'tenant',
    });
  });
});

describe('the request', () => {
  test('the body has stripe_ach, cents, and the key, and a retry with the same key is the same payment', async () => {
    const server = seededApi();
    server.state.stripe_accounts['owner-taylor'] = { status: 'ready' };
    setAuthToken(server.issueSession('tenant-sam').tokens.accessToken, Date.now() + 600000);
    const value = { tenancy_id: 'tenancy-sam', amount_cents: 145000, idempotency_key: 'rw-key-1' };
    const first = await startBankPayment(value);
    const second = await startBankPayment(value);
    expect(server.callsTo('POST', '/me/payments')[0].body).toEqual({
      method: 'stripe_ach',
      amountCents: 145000,
      appliesTo: 'rent',
      tenancyId: 'tenancy-sam',
      idempotencyKey: 'rw-key-1',
    });
    expect(first.payment.status).toBe('pending');
    expect(first.checkout_url).toMatch(/^https:\/\/checkout\.stripe\.test/);
    expect(second.payment.id).toBe(first.payment.id);
    clearAuthToken();
  });

  test('a landlord who is not set up yet is a clear message', async () => {
    const server = seededApi();
    setAuthToken(server.issueSession('tenant-sam').tokens.accessToken, Date.now() + 600000);
    await expect(
      startBankPayment({ tenancy_id: 'tenancy-sam', amount_cents: 100, idempotency_key: 'k' }),
    ).rejects.toMatchObject({
      code: 'OWNER_NOT_ONBOARDED',
      message: expect.stringMatching(/bank payments/),
    });
    clearAuthToken();
  });
});

describe('the polling', () => {
  function Probe(props) {
    const result = useBankPaymentPolling(props.payment, props.refetch, null);
    useEffect(() => {
      props.onResult(result);
    });
    return <Text>{result.checking ? 'checking' : result.gave_up ? 'gave up' : 'idle'}</Text>;
  }

  test('a moving bank payment is asked about every few seconds, then it stops after a minute', async () => {
    jest.useFakeTimers();
    const refetch = jest.fn(async () => null);
    render(
      <Probe
        payment={{ id: 'p1', method: 'stripe_ach', status: 'processing' }}
        refetch={refetch}
        onResult={() => {}}
      />,
    );
    expect(screen.getByText('checking')).toBeTruthy();
    act(() => jest.advanceTimersByTime(bank_poll_ms * 3 + 10));
    expect(refetch).toHaveBeenCalledTimes(3);
    act(() => jest.advanceTimersByTime(bank_poll_limit_ms));
    expect(screen.getByText('gave up')).toBeTruthy();
    const calls = refetch.mock.calls.length;
    act(() => jest.advanceTimersByTime(bank_poll_ms * 5));
    expect(refetch).toHaveBeenCalledTimes(calls);
  });

  test('a payment that is settled never polls', () => {
    jest.useFakeTimers();
    const refetch = jest.fn();
    render(
      <Probe
        payment={{ id: 'p1', method: 'stripe_ach', status: 'succeeded' }}
        refetch={refetch}
        onResult={() => {}}
      />,
    );
    act(() => jest.advanceTimersByTime(bank_poll_ms * 4));
    expect(refetch).not.toHaveBeenCalled();
    expect(screen.getByText('idle')).toBeTruthy();
  });
});

describe('a tenant pays by bank', () => {
  async function payByBank(server, amount) {
    await launchAs(server, 'tenant-sam', 'Payments');
    fireEvent.press(screen.getByText('Pay with bank account (ACH)'));
    await settle();
    expect(screen.getByText(/can send one back/)).toBeTruthy();
    // milestone 3 follow-ups: the honest test mode note, since the server only has Stripe test keys
    expect(screen.getByText('Test mode: use Stripe test bank details')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Amount, dollars'), amount);
    fireEvent.press(screen.getByText('Continue to Bank'));
    // a second tap while it's working sends nothing more
    fireEvent.press(screen.getByText('Continue to Bank'));
    await settle(12);
  }

  function samLedger(server) {
    return server.state.ledgers['owner-taylor'].find(
      (ledger) => ledger.tenancy_id === 'tenancy-sam',
    );
  }

  test('Checkout opens in the in-app browser, the payment shows as pending, and the balance only moves when it clears', async () => {
    const server = seededApi();
    server.state.stripe_accounts['owner-taylor'] = { status: 'ready' };
    await payByBank(server, '200');
    expect(server.callsTo('POST', '/me/payments')).toHaveLength(1);
    const payment = samLedger(server).payments.find((item) => item.method === 'stripe_ach');
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'https://checkout.stripe.test/c/pay/' + payment.id,
      'rentwell://payments/checkout',
    );
    expect(route()).toBe('PaymentDetail');
    expect(screen.getByText(/Started/)).toBeTruthy();
    expect(screen.getAllByText('Bank (ACH)').length).toBeGreaterThan(0);

    // pending doesn't lower the balance on the server
    const before = server.fetch.calls.length;
    const { deriveLedger } = require('./utils/ledgerMath');
    const today = new Date().toISOString().slice(0, 10);
    const pending_balance = deriveLedger(samLedger(server), today).balance_cents;

    server.setPaymentStatus(payment.id, 'succeeded');
    expect(deriveLedger(samLedger(server), today).balance_cents).toBe(pending_balance - 20000);
    server.setPaymentStatus(payment.id, 'returned', 'Account closed');
    expect(deriveLedger(samLedger(server), today).balance_cents).toBe(pending_balance);
    expect(server.fetch.calls.length).toBeGreaterThanOrEqual(before);
  });

  test('a landlord who is not set up yet says so and keeps I Paid', async () => {
    const server = seededApi();
    await payByBank(server, '50');
    expect(screen.getAllByText(/bank payments/i).length).toBeGreaterThan(0);
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Cancel'));
    await settle();
    expect(screen.getByText('I Paid')).toBeTruthy();
  });

  test('a failed bank payment shows its reason on Payment Record', async () => {
    const server = seededApi();
    server.state.stripe_accounts['owner-taylor'] = { status: 'ready' };
    await payByBank(server, '75');
    const payment = samLedger(server).payments.find((item) => item.method === 'stripe_ach');
    server.setPaymentStatus(payment.id, 'failed', 'The bank account did not have enough money');
    act(() => navigation_ref.navigate('Payments'));
    await settle();
    act(() => navigation_ref.navigate('PaymentDetail', { paymentId: payment.id }));
    await settle(12);
    expect(screen.getAllByText(/did not have enough money/).length).toBeGreaterThan(0);
  });
});

describe('a landlord gets paid', () => {
  test('not started: the card opens Stripe, and the state is asked again after it closes', async () => {
    const server = seededApi();
    await launchAs(server, 'owner-taylor', 'Settings');
    expect(screen.getByText('Get paid by bank')).toBeTruthy();
    expect(screen.getByText('Test mode: use Stripe test bank details')).toBeTruthy();
    fireEvent.press(screen.getByText('Set Up Bank Payments'));
    await settle(12);
    expect(WebBrowser.openAuthSessionAsync.mock.calls[0][0]).toMatch(
      /^https:\/\/connect\.stripe\.test\/setup/,
    );
    expect(WebBrowser.openAuthSessionAsync.mock.calls[0][1]).toBe('rentwell://stripe/return');
    expect(server.callsTo('GET', '/me/stripe/account').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Finish setting up bank payments')).toBeTruthy();
  });

  test('a link that ran out opens a fresh one once', async () => {
    const server = seededApi();
    server.state.stripe_accounts['owner-taylor'] = { status: 'restricted' };
    WebBrowser.openAuthSessionAsync
      .mockResolvedValueOnce({ type: 'success', url: 'rentwell://stripe/refresh' })
      .mockResolvedValueOnce({ type: 'success', url: 'rentwell://stripe/return' });
    await launchAs(server, 'owner-taylor', 'Settings');
    expect(screen.getByText('Stripe needs more information')).toBeTruthy();
    fireEvent.press(screen.getByText('Update Details'));
    await settle(12);
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledTimes(2);
    expect(server.callsTo('POST', '/me/stripe/account/link')).toHaveLength(2);
  });

  test('ready: no card on the home, and Settings has Manage payouts', async () => {
    const server = seededApi();
    server.state.stripe_accounts['owner-taylor'] = { status: 'ready' };
    await launchAs(server, 'owner-taylor');
    expect(route()).toBe('Dashboard');
    expect(screen.queryByText('Get paid by bank')).toBeNull();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    fireEvent.press(screen.getByLabelText('Manage payouts'));
    await settle();
    expect(WebBrowser.openBrowserAsync.mock.calls[0][0]).toMatch(/connect\.stripe\.test\/express/);
  });

  test('a landlord sees a tenant bank payment as Bank (ACH) with its status, and has no ACH button', async () => {
    const server = seededApi();
    server.state.stripe_accounts['owner-taylor'] = { status: 'ready' };
    setAuthToken(server.issueSession('tenant-sam').tokens.accessToken, Date.now() + 600000);
    const started = await startBankPayment({ tenancy_id: 'tenancy-sam', amount_cents: 12300 });
    clearAuthToken();
    server.setPaymentStatus(started.payment.id, 'processing');
    await launchAs(server, 'owner-taylor');
    act(() => navigation_ref.navigate('PaymentDetail', { paymentId: started.payment.id }));
    await settle(12);
    expect(screen.getAllByText('Bank (ACH)').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Processing|moving the money/).length).toBeGreaterThan(0);
    act(() => navigation_ref.navigate('Payments'));
    await settle();
    expect(screen.queryByText(/Pay with bank account/)).toBeNull();
    expect(formatCents(12300)).toBe('$123.00');
  });

  test('tenants never see the card, and a server with no Stripe key hides it', async () => {
    const server = seededApi();
    server.fetch.failNext(/\/me\/stripe\/account/, 501, 'NOT_CONFIGURED');
    server.fetch.failNext(/\/me\/stripe\/account/, 501, 'NOT_CONFIGURED');
    await launchAs(server, 'owner-taylor', 'Settings');
    expect(screen.queryByText('Get paid by bank')).toBeNull();
    screen.unmount();
    await AsyncStorage.clear();
    await launchAs(server, 'tenant-sam', 'Settings');
    expect(screen.queryByText('Get paid by bank')).toBeNull();
    expect(
      server.callsTo('GET', '/me/stripe/account').filter((call) => call.headers.Authorization)
        .length,
    ).toBeLessThanOrEqual(2);
  });
});

describe('the demo', () => {
  test('a clearly fake bank payment clears after a moment with no network', async () => {
    const saved_fetch = global.fetch;
    global.fetch = jest.fn(() => Promise.reject(new Error('no network in the demo')));
    forgetNavigationState();
    render(<App />);
    await settle();
    fireEvent.press(await screen.findByText('Try the Demo'));
    await settle();
    fireEvent.press(screen.getByLabelText('Demo as Tenant'));
    await settle();
    act(() => navigation_ref.navigate('Payments'));
    await settle();
    fireEvent.press(screen.getByText('Pay with bank account (demo)'));
    await settle();
    // the demo's pretend payment isn't Stripe at all, so no test mode note
    expect(screen.getByText('Pay (Demo)')).toBeTruthy();
    expect(screen.queryByText('Test mode: use Stripe test bank details')).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Amount, dollars'), '10');
    fireEvent.press(screen.getByText('Pay (Demo)'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1700));
    });
    await settle();
    expect(route()).toBe('PaymentDetail');
    expect(screen.getAllByText(/cleared/).length).toBeGreaterThan(0);
    expect(global.fetch).not.toHaveBeenCalled();
    global.fetch = saved_fetch;
  });
});
