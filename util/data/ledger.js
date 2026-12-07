// the rent ledger on rent-well-api (API.md, Rent ledger)
// the server sends camelCase, features/payments/utils/ledgerApi.js turns it into the app's shape
// every money field is integer cents, and every action answers with the one row it changed,
// so the provider refetches the tenancy's ledger after it (the server's math is the truth, the phone never
// works out a real balance, and rent and late fees are billed by the server's ledger job, not the phone)
import { api } from '../api';

// the path for one tenancy
const tenancy_path = (tenancy_id) => '/tenancies/' + encodeURIComponent(tenancy_id);
// the path for one payment
const payment_path = (payment_id) => '/payments/' + encodeURIComponent(payment_id);

// owner: one tenancy's whole ledger
export async function getTenancyLedger(tenancy_id) {
  const data = await api.get(tenancy_path(tenancy_id) + '/ledger');
  return data.ledger;
}

// tenant: every tenancy I've had, active ones first
export async function getMyLedgers() {
  const data = await api.get('/me/ledger');
  return data.ledgers || [];
}

// owner: one month across my properties, month is YYYY-MM
export async function getLedgerSummary(month) {
  const data = await api.get('/ledger/summary', { query: { month: month } });
  return data.summary;
}

// owner only, schedule is { amountCents, dueDay, graceDays, lateFeeCents, startsOn }
export async function setRentSchedule(tenancy_id, schedule) {
  const data = await api.put(tenancy_path(tenancy_id) + '/rent-schedule', schedule);
  return data.schedule;
}

// owner only, charge is { kind, amountCents, dueOn, description }
export async function addCharge(tenancy_id, charge) {
  const data = await api.post(tenancy_path(tenancy_id) + '/charges', charge);
  return data.charge;
}

// voids a charge with the reason
export async function voidCharge(charge_id, reason) {
  const data = await api.post('/charges/' + encodeURIComponent(charge_id) + '/void', {
    reason: reason,
  });
  return data.charge;
}

// the owner records money in (kind payment) or back out (kind refund), it counts right away
export async function createPayment(tenancy_id, payment) {
  const data = await api.post(tenancy_path(tenancy_id) + '/payments', payment);
  return data.payment;
}

// the tenant's "I paid", it waits as pending_confirmation until the owner confirms it
// with method stripe_ach (Phase 4) the answer also has checkoutUrl, so this hands back the whole answer's parts
export async function claimPayment(claim) {
  const data = await api.post('/me/payments', claim);
  return data.payment;
}

// a push tap can open a payment that isn't loaded yet, this answers with { payment, events, receipt }
export function getPayment(payment_id) {
  return api.get(payment_path(payment_id));
}

// the landlord confirms a tenant's claim
export async function confirmPayment(payment_id) {
  const data = await api.post(payment_path(payment_id) + '/confirm');
  return data.payment;
}

// the landlord rejects a tenant's claim with the reason
export async function rejectPayment(payment_id, reason) {
  const data = await api.post(payment_path(payment_id) + '/reject', { reason: reason });
  return data.payment;
}

// voids a payment with the reason
export async function voidPayment(payment_id, reason) {
  const data = await api.post(payment_path(payment_id) + '/void', { reason: reason });
  return data.payment;
}
