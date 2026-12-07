import { useEffect, useState } from 'react';
import {
  getStripeAccount,
  startStripeOnboarding,
  getStripeOnboardingLink,
  getStripeDashboardLink,
} from '../../../util/data/stripe';
import {
  openStripePage,
  openStripeDashboard,
  stripe_return_url,
  isRefreshRedirect,
} from '../../../util/stripeBrowser';
import { onPushReceived } from '../../../util/pushEvents';

// Phase 4: a real landlord's bank payments setup (GET /me/stripe/account) for the Get paid card
// status is 'off' (a tenant, the demo, or the server has no Stripe key: 501), 'loading', 'ready', or 'error'
// after the Stripe page closes it always asks the server again, it never trusts the return link
export function useStripeAccount(enabled) {
  const [state, setState] = useState({
    status: enabled ? 'loading' : 'off',
    account: null,
    error: '',
  });
  const [busy, setBusy] = useState(false);
  const [action_error, setActionError] = useState('');

  // asks the server where the Stripe account stands, never trusting what the return link said
  async function load() {
    if (!enabled) {
      return;
    }
    try {
      const account = await getStripeAccount();
      setState({ status: 'ready', account: account, error: '' });
    } catch (error) {
      if (error.code === 'NOT_CONFIGURED' || error.status === 501) {
        setState({ status: 'off', account: null, error: '' });
      } else {
        setState((current) => ({
          ...current,
          status: current.account ? 'ready' : 'error',
          error: error.message,
        }));
      }
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // Phase 5: a stripe_onboarding push (ready, unfinished, payout failed) while the card is on screen reloads it
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    return onPushReceived((data) => {
      if (data && data.type === 'stripe_onboarding') {
        load();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // not started makes the account and its first link, in progress or restricted gets a fresh link
  async function linkFor(account) {
    if (!account || account.status === 'not_started') {
      return startStripeOnboarding();
    }
    try {
      return await getStripeOnboardingLink();
    } catch (error) {
      if (error.code === 'STRIPE_ACCOUNT_NOT_STARTED') {
        return startStripeOnboarding();
      }
      throw error;
    }
  }

  // step 1: open Stripe's form, step 2: if the link ran out (rentwell://stripe/refresh) open a fresh one once,
  // step 3: ask the server where things stand
  async function startSetup() {
    if (busy) {
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      const result = await openStripePage(await linkFor(state.account), stripe_return_url);
      if (isRefreshRedirect(result)) {
        await openStripePage(await getStripeOnboardingLink(), stripe_return_url);
      }
    } catch (error) {
      setActionError(error.message);
    }
    await load();
    setBusy(false);
  }

  // opens Stripe's Express dashboard where the landlord manages payouts
  async function openPayouts() {
    if (busy) {
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await openStripeDashboard(await getStripeDashboardLink());
    } catch (error) {
      setActionError(error.message);
    }
    setBusy(false);
  }

  return { ...state, busy, action_error, reload: load, startSetup, openPayouts };
}
