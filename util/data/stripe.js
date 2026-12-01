// bank payments through Stripe on rent-well-api (API.md, Bank payments (Stripe))
// owners set up a Stripe Express account once, tenants pay rent by bank (ACH) in Stripe Checkout
// every route answers 501 NOT_CONFIGURED when the server has no Stripe key, and manual tracking keeps working
import { api } from '../api';

// { status: not_started | in_progress | restricted | ready, charges_enabled, payouts_enabled, requirements_due }
export function fromApiStripeAccount(data) {
  const value = data || {};
  return {
    status: value.status || 'not_started',
    charges_enabled: !!value.chargesEnabled,
    payouts_enabled: !!value.payoutsEnabled,
    requirements_due: value.requirementsDue || [],
  };
}

// owner: the account's state, the server re-reads it from Stripe when it isn't ready yet
export async function getStripeAccount() {
  return fromApiStripeAccount(await api.get('/me/stripe/account'));
}

// owner: makes the Express account the first time, then gives back an onboarding link (never a second account)
export async function startStripeOnboarding() {
  const data = await api.post('/me/stripe/account');
  return data.url;
}

// owner: a fresh single-use onboarding link, for after a link expired (rentwell://stripe/refresh)
export async function getStripeOnboardingLink() {
  const data = await api.post('/me/stripe/account/link');
  return data.url;
}

// owner: a one-time login link to the Stripe Express dashboard (payouts, bank account, tax forms)
export async function getStripeDashboardLink() {
  const data = await api.get('/me/stripe/dashboard-link');
  return data.url;
}

// tenant: starts a bank payment, value is { tenancy_id, amount_cents, applies_to, note, idempotency_key }
// gives back { payment (the server's Payment), checkout_url } (checkout_url is null on a replay past pending)
export async function startBankPayment(value) {
  const body = {
    method: 'stripe_ach',
    amountCents: value.amount_cents,
    appliesTo: value.applies_to || 'rent',
  };
  if (value.tenancy_id) {
    body.tenancyId = value.tenancy_id;
  }
  if (value.note) {
    body.note = value.note;
  }
  if (value.idempotency_key) {
    body.idempotencyKey = value.idempotency_key;
  }
  const data = await api.post('/me/payments', body);
  return { payment: data.payment, checkout_url: data.checkoutUrl || null };
}
