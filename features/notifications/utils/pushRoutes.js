// Phase 5: where a push tap opens, from data.type and its ids (API.md, Mobile app contract)
// data.event is the specific event (message:new, payment:returned, ...) and is never used for routing,
// so a new event inside a known type still opens the right place

export const push_types = [
  'message',
  'work_order',
  'rent_due',
  'rent_overdue',
  'payment',
  'lease',
  'stripe_onboarding',
  'test',
];

// { route_name, params } for a tap, or null when it opens nothing (a test push, an unknown type, missing ids)
// role is the signed-in account's ('owner' or 'tenant')
export function routeForPush(data, role) {
  if (!data || typeof data.type !== 'string') {
    return null;
  }
  const is_owner = role === 'owner';
  switch (data.type) {
    case 'message':
      return data.conversationId
        ? { route_name: 'MessageThread', params: { conversationId: data.conversationId } }
        : { route_name: 'Messages', params: undefined };
    case 'work_order':
      if (!data.workOrderId) {
        return { route_name: is_owner ? 'WorkOrders' : 'MyRequests', params: undefined };
      }
      return {
        route_name: is_owner ? 'WorkOrderDetail' : 'RequestDetail',
        params: { workOrderId: data.workOrderId },
      };
    case 'rent_due':
    case 'rent_overdue':
      // a tenant's ledger is their Payments tab, the owner's digest has no ids and opens Payments and Rent
      if (is_owner && data.tenancyId) {
        return { route_name: 'TenantLedger', params: { tenancyId: data.tenancyId } };
      }
      return { route_name: 'Payments', params: undefined };
    case 'payment':
      if (data.paymentId) {
        return { route_name: 'PaymentDetail', params: { paymentId: data.paymentId } };
      }
      if (is_owner && data.tenancyId) {
        return { route_name: 'TenantLedger', params: { tenancyId: data.tenancyId } };
      }
      return { route_name: 'Payments', params: undefined };
    case 'lease':
      // a lease has no id of its own, the push carries the tenancy. tenants see their home on TenantHome
      if (is_owner && data.tenancyId) {
        return { route_name: 'TenantLease', params: { tenancyId: data.tenancyId } };
      }
      return { route_name: is_owner ? 'Leases' : 'TenantHome', params: undefined };
    case 'stripe_onboarding':
      // the Get paid card (and Manage payouts) live in Settings
      return is_owner ? { route_name: 'Settings', params: undefined } : null;
    default:
      // 'test' and anything newer than this app
      return null;
  }
}

// which loaded data a push changes, so the open app can reload it quietly
// gives back a list of: messages, orders, ledger, tenants, user, stripe
export function storesForPush(data) {
  if (!data || typeof data.type !== 'string') {
    return [];
  }
  switch (data.type) {
    case 'message':
      return ['messages'];
    case 'work_order':
      return ['orders'];
    case 'rent_due':
    case 'rent_overdue':
    case 'payment':
      return ['ledger'];
    case 'lease':
      // a tenant's homes come with GET /me, an owner's leases come with the tenants bundle
      return ['tenants', 'user'];
    case 'stripe_onboarding':
      return ['stripe'];
    default:
      return [];
  }
}
