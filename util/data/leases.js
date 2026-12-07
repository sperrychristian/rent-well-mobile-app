// leases on rent-well-api (API.md, Leases), owner only
// the server works out the lease status and keeps the timeline, features/leases/utils/leaseHelpers.js maps them
import { api } from '../api';

// the lease path for one tenancy
const lease_path = (tenancy_id) => '/tenancies/' + encodeURIComponent(tenancy_id) + '/lease';

// the lease block plus its timeline, oldest event first
export async function getLease(tenancy_id) {
  const data = await api.get(lease_path(tenancy_id));
  return { lease: data.lease, events: data.events || [] };
}

// a PUT replaces the whole lease, so the body always has every field (toApiLease builds it)
export async function putLease(tenancy_id, body) {
  const data = await api.put(lease_path(tenancy_id), body);
  return data.lease;
}

// body is { newEndOn, newRentCents (left out to keep the rent) }, gives back the server's whole answer
export function renewLease(tenancy_id, body) {
  return api.post(lease_path(tenancy_id) + '/renew', body);
}

// every lease ending within the window, soonest first
export async function getExpiringLeases(within_days) {
  const data = await api.get('/leases/expiring', { query: { withinDays: within_days || 90 } });
  return data.leases || [];
}
