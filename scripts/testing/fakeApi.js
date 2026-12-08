// for the tests: a pretend rent-well-api that lives in memory, so the whole app can run against it
// const server = installFakeApi(seed) points the app at it and swaps fetch, call uninstallFakeApi() after
// it answers the routes util/data uses with the shapes in API.md, and it runs the demo's own rule functions
// (demoTenants, demoLeases, demoLedger, reminderHelpers, which copy the server's rules and error codes)
// so a change made through it follows the same rules the real server does
// never shipped in the app, only the Jest tests import it
// the in-app demo doesn't use this file: the providers call the same demo rule functions on their own local
// copy (see the mode switch in store/TenantsContext.js), this just lets the tests drive real mode end to end
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from '../../util/apiHelpers';
import { buildSampleTenantData } from '../../features/tenants/data/sampleTenants';
import {
  buildSampleLedgers,
  buildSampleInstructions,
} from '../../features/payments/data/sampleLedger';
import { buildSampleThreads, demo_landlord } from '../../features/messages/data/sampleThreads';
import { work_orders as sample_orders } from '../../data/workOrders';
import { seed_expenses } from '../../data/expenses';
import { toApiExpense, fromApiExpense } from '../../features/expenses/utils/expenseApi';
import {
  buildDemoView,
  demoAddProperty,
  demoUpdateProperty,
  demoDeleteProperty,
  demoCreateInvite,
  demoRevokeInvite,
  demoResendInvite,
  demoAssign,
  demoMove,
  demoEnd,
  makeInviteCode,
} from '../../features/tenants/utils/demoTenants';
import { normalizeInviteCode } from '../../features/auth/utils/authValidation';
import { demoSetLease, demoRenewLease } from '../../features/leases/utils/demoLeases';
import {
  demoCreatePayment,
  demoConfirmPayment,
  demoRejectPayment,
  demoVoidPayment,
  demoAddCharge,
  demoVoidCharge,
  demoSetSchedule,
} from '../../features/payments/utils/demoLedger';
import {
  deriveLedger,
  syncLedger,
  monthSummary,
  nextScheduledDue,
  monthOf,
} from '../../features/payments/utils/ledgerMath';
import {
  buildProfitReport,
  buildTaxSummary,
  paymentsFromLedgers,
  expenseRows,
} from '../../features/profit/utils/profitMath';
import { demoPreview, demoSend } from '../../features/reminders/utils/reminderHelpers';
import { fromApiWorkOrder } from '../../features/workOrders/utils/workOrderHelpers';

export const test_api_url = 'https://api.rent-well.test';
// the password every seeded account has (made up, the tests never see a real one)
export const test_password = 'test-pass-1234';
// the one key the saved session lives under (util/storageKeys.js has the same value)
export const test_session_key = 'rent_well_auth_session';
export const seed_owner_id = 'owner-taylor';
// a second landlord with nothing yet, for trying every empty screen
export const empty_owner_id = 'owner-jamie';

function dateOnly(date) {
  return date.toISOString().slice(0, 10);
}

function daysAgoIso(now, days) {
  return new Date(now.getTime() - days * 86400000).toISOString();
}

// the demo ids start with demo-, the fake's read better without it, and the demo landlord is Taylor
function stripDemo(value) {
  return JSON.parse(
    JSON.stringify(value)
      .replace(new RegExp(demo_landlord.id, 'g'), seed_owner_id)
      .replace(/demo-/g, ''),
  );
}

function toCamel(value) {
  if (Array.isArray(value)) {
    return value.map(toCamel);
  }
  if (value && typeof value === 'object') {
    const out = {};
    Object.keys(value).forEach((key) => {
      out[key.replace(/_([a-z])/g, (match, letter) => letter.toUpperCase())] = toCamel(value[key]);
    });
    return out;
  }
  return value;
}

function emptyBundle() {
  return { properties: [], tenants: [], tenancies: [], invites: [], lease_events: {} };
}

// ----- the seed: the same story the demo tells (Taylor Brooks and the tenants at Maple and Cedar) -----

export function buildApiSeed(now_input) {
  const now = now_input || new Date();
  const today = dateOnly(now);
  const users = {};
  users[seed_owner_id] = {
    id: seed_owner_id,
    role: 'owner',
    name: demo_landlord.name,
    email: 'taylor@example.com',
    password: test_password,
    createdAt: daysAgoIso(now, 900),
  };
  users[empty_owner_id] = {
    id: empty_owner_id,
    role: 'owner',
    name: 'Jamie Ortiz',
    email: 'jamie@example.com',
    password: test_password,
    createdAt: daysAgoIso(now, 10),
  };

  const demo = buildSampleTenantData();
  // Riley shares Unit 2 with Sam, so the seed has a roommate (two active tenancies on one unit)
  demo.tenants.push({
    id: 'demo-tenant-riley',
    name: 'Riley Park',
    email: 'riley@example.com',
    conversation_id: 'demo-convo-riley',
  });
  demo.tenancies.push({
    id: 'demo-tenancy-riley',
    tenant_id: 'demo-tenant-riley',
    property_id: 'demo-prop-maple',
    unit_label: 'Unit 2',
    status: 'active',
    started_at: daysAgoIso(now, 200),
    ended_at: null,
    move_out_note: '',
    lease: null,
  });
  const bundle = stripDemo(demo);
  const instructions = stripDemo(buildSampleInstructions());
  bundle.properties.forEach((property) => {
    property.payment_instructions = instructions[property.id] || '';
    property.created_at = daysAgoIso(now, 900);
  });
  bundle.tenants.forEach((tenant) => {
    users[tenant.id] = {
      id: tenant.id,
      role: 'tenant',
      name: tenant.name,
      email: tenant.email,
      password: test_password,
      ownerId: seed_owner_id,
      createdAt: daysAgoIso(now, 400),
    };
  });

  const ledgers = stripDemo(buildSampleLedgers(today));

  // messages from the sample threads, plus empty threads for Priya and Riley
  const threads = stripDemo(buildSampleThreads(now));
  const conversations = {};
  const messages = {};
  threads.conversations.forEach((conversation) => {
    conversations[conversation.id] = {
      id: conversation.id,
      owner_id: seed_owner_id,
      tenant_id: conversation.otherUser.id,
      owner_read_at: conversation.lastReadAt || null,
      tenant_read_at: conversation.otherUserLastReadAt || null,
      created_at: conversation.createdAt,
    };
    messages[conversation.id] = threads.messages_by_id[conversation.id]
      .slice()
      .reverse()
      .map((message) => ({
        id: message.id,
        conversationId: conversation.id,
        senderId: message.senderId,
        body: message.body,
        attachmentKey: null,
        metadata: message.metadata || null,
        createdAt: message.createdAt,
      }));
  });
  bundle.tenants.forEach((tenant) => {
    const existing = Object.values(conversations).find((item) => item.tenant_id === tenant.id);
    if (existing) {
      tenant.conversation_id = existing.id;
      return;
    }
    const id = tenant.conversation_id || 'convo-' + tenant.id.replace('tenant-', '');
    tenant.conversation_id = id;
    conversations[id] = {
      id: id,
      owner_id: seed_owner_id,
      tenant_id: tenant.id,
      owner_read_at: null,
      tenant_read_at: null,
      created_at: daysAgoIso(now, 60),
    };
    messages[id] = [];
  });

  // work orders, linked to the active tenancy of the tenant named on them
  const tenancy_by_name = {};
  bundle.tenancies
    .filter((tenancy) => tenancy.status === 'active')
    .forEach((tenancy) => {
      const tenant = bundle.tenants.find((item) => item.id === tenancy.tenant_id);
      tenancy_by_name[tenant.name] = tenancy;
    });
  const property_by_name = {};
  bundle.properties.forEach((property) => {
    property_by_name[property.name] = property;
  });
  const orders = sample_orders.map((order) => {
    const [property_name, unit_label] = order.property.split(', ');
    const property = property_by_name[property_name];
    const tenancy = tenancy_by_name[order.tenant];
    return {
      id: 'wo-' + order.id,
      ownerId: seed_owner_id,
      title: order.title,
      description: order.description || '',
      priority: order.priority,
      status: order.status,
      ownerNotes: order.notes || '',
      contractor: order.contractor || '',
      estimate: typeof order.estimate === 'number' ? order.estimate : null,
      property: { id: property.id, name: property.name, address: property.address },
      unitLabel: unit_label || null,
      tenantName: order.tenant || '',
      tenant: tenancy ? { id: tenancy.tenant_id, name: order.tenant } : null,
      tenancyId: tenancy ? tenancy.id : null,
      createdBy: order.id === '1' && tenancy ? tenancy.tenant_id : seed_owner_id,
      photos: [],
      createdAt: order.created_at + 'T15:00:00.000Z',
      startedAt: order.started_at ? order.started_at + 'T15:00:00.000Z' : null,
      resolvedAt: order.resolved_at ? order.resolved_at + 'T15:00:00.000Z' : null,
    };
  });

  const expenses = seed_expenses.map((expense, index) => {
    const property = property_by_name[(expense.property || '').split(', ')[0]];
    const work_order_id =
      expense.id === 'seed-4' ? '4' : expense.work_order_id ? expense.work_order_id : null;
    const body = toApiExpense(
      { ...expense, work_order_id: work_order_id ? 'wo-' + work_order_id : null },
      property ? property.id : null,
      null,
    );
    return {
      ...body,
      id: 'exp-' + (index + 1),
      ownerId: seed_owner_id,
      clientId: null,
      createdAt: expense.date + 'T18:00:00.000Z',
      deleted: false,
    };
  });

  const reminders = {
    'tenancy-sam': [
      {
        id: 'reminder-1',
        tenancyId: 'tenancy-sam',
        kind: 'friendly',
        amountCents: 45000,
        message: "Hi Sam, a friendly reminder that the rest of last month's rent is still open.",
        sentAt: daysAgoIso(now, 3),
      },
    ],
  };

  return {
    now: now,
    users,
    bundles: { [seed_owner_id]: bundle, [empty_owner_id]: emptyBundle() },
    ledgers: { [seed_owner_id]: ledgers, [empty_owner_id]: [] },
    conversations,
    messages,
    orders,
    expenses,
    reminders,
    push_tokens: [],
    notification_preferences: {},
    identities: {},
    stripe_accounts: {},
  };
}

// ----- the server -----

export function createFakeApi(seed, options) {
  const settings = options || {};
  const state = seed || buildApiSeed(new Date());
  const token_lifetime_s = settings.token_lifetime_s || 900;
  const access_tokens = new Map();
  const refresh_tokens = new Map();
  const counts = { refresh: 0, login: 0, logout: 0, requests: 0 };
  let id_count = 0;

  function makeId(prefix) {
    id_count++;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + id_count;
  }

  function today() {
    return dateOnly(settings.now ? settings.now() : new Date());
  }

  function nowIso() {
    return (settings.now ? settings.now() : new Date()).toISOString();
  }

  function fail(status, code, message, details) {
    const error = new ApiError(status, code, message || code, details);
    error.raw_details = details;
    throw error;
  }

  // ----- tokens -----

  function issueSession(user) {
    const access = 'access-' + makeId('t');
    const refresh = 'refresh-' + makeId('r');
    const expires = Date.now() + token_lifetime_s * 1000;
    access_tokens.set(access, { user_id: user.id, expires: expires });
    refresh_tokens.set(refresh, { user_id: user.id, used: false });
    return {
      user: publicUser(user),
      tokens: {
        accessToken: access,
        accessTokenExpiresAt: new Date(expires).toISOString(),
        refreshToken: refresh,
        refreshTokenExpiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      },
    };
  }

  function publicUser(user) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
      // profile photos: a made-up signed url while there's a photo, like the real one it changes on every read
      avatarUrl: avatarUrlOf(user),
    };
  }

  // the stand-in for a signed photo url, or null
  function avatarUrlOf(user) {
    return user && user.avatar_key
      ? test_api_url +
          '/uploads/local?key=' +
          encodeURIComponent(user.avatar_key) +
          '&sig=' +
          makeId('sig')
      : null;
  }

  function whoIs(headers) {
    const header = (headers && (headers.Authorization || headers.authorization)) || '';
    const token = header.replace(/^Bearer /, '');
    if (!token) {
      fail(401, 'UNAUTHORIZED', 'Missing token');
    }
    const found = access_tokens.get(token);
    if (!found || found.expires < Date.now()) {
      fail(401, 'TOKEN_INVALID', 'Token expired');
    }
    const user = state.users[found.user_id];
    if (!user || user.deleted) {
      fail(401, 'UNAUTHORIZED', 'Account no longer exists');
    }
    return user;
  }

  // ----- helpers over the state -----

  function ownerIdOf(user) {
    return user.role === 'owner' ? user.id : user.ownerId;
  }

  function bundleOf(owner_id) {
    if (!state.bundles[owner_id]) {
      state.bundles[owner_id] = emptyBundle();
      state.ledgers[owner_id] = [];
    }
    return state.bundles[owner_id];
  }

  function ownerOnly(user) {
    if (user.role !== 'owner') {
      fail(403, 'FORBIDDEN', 'Owners only');
    }
  }

  function viewOf(owner_id) {
    const orders = state.orders.filter((order) => order.ownerId === owner_id).map(fromApiWorkOrder);
    return buildDemoView(bundleOf(owner_id), orders, new Date(today() + 'T12:00:00.000Z'));
  }

  function leaseBlock(lease) {
    if (!lease) {
      return null;
    }
    return {
      leaseStartOn: lease.lease_start_on,
      leaseEndOn: lease.lease_end_on,
      leaseTerm: lease.lease_term,
      renewalNoticeDays: lease.renewal_notice_days,
      daysRemaining: lease.days_remaining,
      leaseStatus: lease.lease_status,
      leaseNotes: lease.lease_notes || null,
    };
  }

  function apiTenancy(tenancy, bundle) {
    const property = bundle.properties.find((item) => item.id === tenancy.property_id) || {};
    return {
      id: tenancy.id,
      tenantId: tenancy.tenant_id,
      property: { id: property.id, name: property.name, address: property.address },
      unitLabel: tenancy.unit_label || null,
      status: tenancy.status,
      startedAt: tenancy.started_at,
      endedAt: tenancy.ended_at || null,
      moveOutNote: tenancy.move_out_note || null,
      lease: leaseBlock(tenancy.lease),
    };
  }

  function apiTenant(tenant, bundle) {
    return {
      id: tenant.id,
      name: tenant.name,
      email: tenant.email,
      avatarUrl: avatarUrlOf(state.users[tenant.id]),
      isActive: tenant.active_tenancies.length > 0,
      activeTenancies: tenant.active_tenancies.map((item) => apiTenancy(item, bundle)),
      endedTenancies: tenant.ended_tenancies.map((item) => apiTenancy(item, bundle)),
      openWorkOrderCount: tenant.open_work_order_count || 0,
      conversationId: tenant.conversation_id || null,
    };
  }

  function apiProperty(property, bundle) {
    return {
      id: property.id,
      name: property.name,
      address: property.address || '',
      paymentInstructions: property.payment_instructions || null,
      timeZone: 'UTC',
      // assignment 14: optional, both numbers or both null, like rent-well-api
      latitude: property.latitude === undefined ? null : property.latitude,
      longitude: property.longitude === undefined ? null : property.longitude,
      createdAt: property.created_at || nowIso(),
      updatedAt: property.created_at || nowIso(),
      tenancies: bundle.tenancies
        .filter((tenancy) => tenancy.property_id === property.id && tenancy.status === 'active')
        .map((tenancy) => {
          const tenant = bundle.tenants.find((item) => item.id === tenancy.tenant_id) || {};
          return {
            id: tenancy.id,
            unitLabel: tenancy.unit_label || null,
            status: 'active',
            startedAt: tenancy.started_at,
            tenant: { id: tenant.id, name: tenant.name, email: tenant.email },
          };
        }),
    };
  }

  // the server's ledger job: bills rent and late fees that came due, every time a ledger is read
  function syncedLedgers(owner_id) {
    const list = state.ledgers[owner_id] || [];
    state.ledgers[owner_id] = list.map((ledger) => syncLedger(ledger, today()));
    return state.ledgers[owner_id];
  }

  function apiLedger(ledger, owner_id) {
    const bundle = bundleOf(owner_id);
    const property = bundle.properties.find((item) => item.id === ledger.property_id) || {};
    const tenancy = bundle.tenancies.find((item) => item.id === ledger.tenancy_id);
    const derived = deriveLedger(ledger, today());
    return {
      tenancy: {
        id: ledger.tenancy_id,
        propertyId: ledger.property_id,
        unitLabel: ledger.unit_label || null,
        property: {
          id: property.id || ledger.property_id,
          name: property.name || ledger.property_name,
        },
      },
      tenant: { id: ledger.tenant_id, name: ledger.tenant_name },
      isActive: tenancy ? tenancy.status === 'active' : ledger.tenancy_status !== 'ended',
      paymentInstructions: property.payment_instructions || null,
      timeZone: 'UTC',
      today: today(),
      schedule: ledger.schedule
        ? {
            id: 'schedule-' + ledger.tenancy_id,
            amountCents: ledger.schedule.amount_cents,
            dueDay: ledger.schedule.due_day,
            graceDays: ledger.schedule.grace_days,
            lateFeeCents: ledger.schedule.late_fee_cents,
            startsOn: ledger.schedule.start_date,
            endsOn: ledger.schedule.end_date || null,
          }
        : null,
      charges: derived.charges.map((charge) => ({
        id: charge.id,
        tenancyId: ledger.tenancy_id,
        kind: charge.kind,
        description: charge.description || '',
        amountCents: charge.amount_cents,
        paidCents: charge.paid_cents,
        remainingCents: charge.remaining_cents,
        status: charge.status,
        dueOn: charge.due_date,
        overdueOn: charge.overdue_on,
        period: charge.period || null,
        parentChargeId: charge.parent_charge_id || null,
        createdAt: charge.created_at || nowIso(),
        voidedAt: charge.voided_at || null,
        voidReason: charge.void_reason || null,
      })),
      payments: ledger.payments.map((payment) => apiPayment(payment, ledger.tenancy_id)),
      balances: {
        rentBalanceCents: derived.balance_cents,
        creditCents: derived.credit_cents,
        overdueCount: derived.overdue_count,
        overdueCents: derived.overdue_cents,
        depositHeldCents: derived.deposit_held_cents,
        depositOwedCents: derived.deposit_due_cents,
        pendingConfirmationCents: derived.pending_cents,
        nextDue: derived.next_due
          ? { dueOn: derived.next_due.date, amountCents: derived.next_due.amount_cents }
          : null,
      },
    };
  }

  function apiPayment(payment, tenancy_id) {
    const counts_now = payment.status === 'succeeded';
    return {
      id: payment.id,
      tenancyId: tenancy_id,
      kind: payment.is_refund ? 'refund' : 'payment',
      appliesTo: payment.applies_to,
      amountCents: payment.amount_cents,
      method: payment.method,
      paidOn: payment.paid_on,
      note: payment.note || null,
      reference: payment.reference || null,
      receiptPhotoKey: payment.receipt_key || null,
      status: payment.status,
      countsTowardBalance: counts_now,
      submittedBy: payment.source === 'tenant' ? 'tenant' : 'owner',
      confirmedAt: payment.confirmed_at || null,
      rejectReason: payment.reject_reason || null,
      voidReason: payment.void_reason || null,
      failureReason: payment.failure_reason || null,
      provider: payment.provider || 'manual',
      createdAt: payment.created_at || nowIso(),
    };
  }

  function findLedgerOwner(predicate) {
    for (const owner_id of Object.keys(state.ledgers)) {
      const ledger = state.ledgers[owner_id].find(predicate);
      if (ledger) {
        return { owner_id, ledger };
      }
    }
    return null;
  }

  function ledgerForUser(user, tenancy_id) {
    const found = findLedgerOwner((ledger) => ledger.tenancy_id === tenancy_id);
    if (!found) {
      fail(404, 'NOT_FOUND');
    }
    const allowed =
      user.role === 'owner' ? found.owner_id === user.id : found.ledger.tenant_id === user.id;
    if (!allowed) {
      fail(404, 'NOT_FOUND');
    }
    return found;
  }

  function runLedger(owner_id, change) {
    const result = change(syncedLedgers(owner_id));
    state.ledgers[owner_id] = result.ledgers;
    return result;
  }

  function newLedgerFor(owner_id, tenancy) {
    const bundle = bundleOf(owner_id);
    const property = bundle.properties.find((item) => item.id === tenancy.property_id) || {};
    const tenant = bundle.tenants.find((item) => item.id === tenancy.tenant_id) || {};
    state.ledgers[owner_id] = state.ledgers[owner_id] || [];
    if (state.ledgers[owner_id].some((ledger) => ledger.tenancy_id === tenancy.id)) {
      return;
    }
    state.ledgers[owner_id].push({
      tenancy_id: tenancy.id,
      tenancy_status: tenancy.status,
      tenant_id: tenancy.tenant_id,
      tenant_name: tenant.name || '',
      property_id: tenancy.property_id,
      property_name: property.name || '',
      unit_label: tenancy.unit_label || '',
      schedule: null,
      charges: [],
      payments: [],
    });
  }

  // every tenancy the bundle has gets a ledger, and an ended one says so
  function syncLedgerList(owner_id) {
    const bundle = bundleOf(owner_id);
    bundle.tenancies.forEach((tenancy) => newLedgerFor(owner_id, tenancy));
    state.ledgers[owner_id] = state.ledgers[owner_id].map((ledger) => {
      const tenancy = bundle.tenancies.find((item) => item.id === ledger.tenancy_id);
      return tenancy ? { ...ledger, tenancy_status: tenancy.status } : ledger;
    });
  }

  function runBundle(owner_id, change) {
    const result = change(bundleOf(owner_id));
    state.bundles[owner_id] = result.data || result;
    syncLedgerList(owner_id);
    return result;
  }

  // ----- conversations -----

  function conversationItem(conversation, user) {
    const is_owner = conversation.owner_id === user.id;
    const other = state.users[is_owner ? conversation.tenant_id : conversation.owner_id] || {};
    const list = state.messages[conversation.id] || [];
    const my_read = is_owner ? conversation.owner_read_at : conversation.tenant_read_at;
    const other_read = is_owner ? conversation.tenant_read_at : conversation.owner_read_at;
    const unread = list.filter(
      (message) => message.senderId !== user.id && (!my_read || message.createdAt > my_read),
    ).length;
    return {
      id: conversation.id,
      otherUser: {
        id: other.id,
        name: other.name,
        role: other.role,
        avatarUrl: avatarUrlOf(state.users[other.id]),
      },
      lastMessage: list.length > 0 ? list[list.length - 1] : null,
      unreadCount: unread,
      lastReadAt: my_read || null,
      otherUserLastReadAt: other_read || null,
      createdAt: conversation.created_at,
    };
  }

  function conversationFor(user, conversation_id) {
    const conversation = state.conversations[conversation_id];
    if (
      !conversation ||
      (conversation.owner_id !== user.id && conversation.tenant_id !== user.id)
    ) {
      fail(404, 'NOT_FOUND');
    }
    return conversation;
  }

  function postMessage(conversation, sender_id, body, extras) {
    const message = {
      id: makeId('msg'),
      conversationId: conversation.id,
      senderId: sender_id,
      body: body,
      attachmentKey: (extras && extras.attachmentKey) || null,
      metadata: (extras && extras.metadata) || null,
      createdAt: nowIso(),
    };
    state.messages[conversation.id] = [...(state.messages[conversation.id] || []), message];
    if (sender_id === conversation.owner_id) {
      conversation.owner_read_at = message.createdAt;
    } else {
      conversation.tenant_read_at = message.createdAt;
    }
    return message;
  }

  // ----- work orders -----

  function visibleOrder(order, user) {
    if (user.role === 'owner') {
      return order.ownerId === user.id;
    }
    return !!order.tenant && order.tenant.id === user.id;
  }

  function orderFor(user, order) {
    // profile photos: the tenant's photo url is signed fresh on every read, like the real server
    const with_photo = order.tenant
      ? {
          ...order,
          tenant: { ...order.tenant, avatarUrl: avatarUrlOf(state.users[order.tenant.id]) },
        }
      : order;
    if (user.role === 'owner') {
      return with_photo;
    }
    const copy = { ...with_photo };
    delete copy.contractor;
    delete copy.estimate;
    return copy;
  }

  // ----- the routes -----

  const routes = [];
  function route(method, pattern, handler) {
    const names = [];
    const regex = new RegExp(
      '^' +
        pattern.replace(/:(\w+)/g, (match, name) => {
          names.push(name);
          return '([^/]+)';
        }) +
        '$',
    );
    routes.push({ method, regex, names, handler });
  }

  // auth
  route('POST', '/auth/login', ({ body }) => {
    counts.login++;
    const email = String(body.email || '')
      .trim()
      .toLowerCase();
    const user = Object.values(state.users).find((item) => !item.deleted && item.email === email);
    if (!user || !user.password || user.password !== body.password) {
      fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    return [200, issueSession(user)];
  });

  function checkNewAccount(body) {
    const details = [];
    if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email))) {
      details.push({ location: 'body', path: 'email', message: 'Enter a valid email' });
    }
    if (!body.password || String(body.password).length < 10) {
      details.push({
        location: 'body',
        path: 'password',
        message: 'Password must be at least 10 characters',
      });
    }
    if (details.length > 0) {
      fail(400, 'VALIDATION_ERROR', 'Request is invalid', details);
    }
    const email = String(body.email).trim().toLowerCase();
    if (Object.values(state.users).some((item) => !item.deleted && item.email === email)) {
      fail(409, 'EMAIL_TAKEN', 'Email taken');
    }
    return email;
  }

  function createUser(fields) {
    const user = { id: makeId('user'), createdAt: nowIso(), ...fields };
    state.users[user.id] = user;
    return user;
  }

  route('POST', '/auth/register-owner', ({ body }) => {
    const email = checkNewAccount(body);
    const user = createUser({ role: 'owner', name: body.name, email, password: body.password });
    bundleOf(user.id);
    return [201, issueSession(user)];
  });

  // finds a usable invite in any landlord's bundle, an unknown, used, revoked, or expired code all look the same
  function findInvite(code) {
    const wanted = normalizeInviteCode(String(code || ''));
    for (const owner_id of Object.keys(state.bundles)) {
      const invite = state.bundles[owner_id].invites.find((item) => item.code === wanted);
      if (invite) {
        const usable =
          invite.status === 'pending' &&
          !invite.usedAt &&
          !invite.revokedAt &&
          invite.expiresAt > nowIso();
        return usable ? { owner_id, invite } : null;
      }
    }
    return null;
  }

  function joinFromInvite(user, found) {
    const bundle = bundleOf(found.owner_id);
    const conversation_id = makeId('convo');
    bundle.tenants.push({
      id: user.id,
      name: user.name,
      email: user.email,
      conversation_id: conversation_id,
    });
    const tenancy = {
      id: makeId('tenancy'),
      tenant_id: user.id,
      property_id: found.invite.propertyId,
      unit_label: found.invite.unitLabel || '',
      status: 'active',
      started_at: nowIso(),
      ended_at: null,
      move_out_note: '',
      lease: null,
    };
    bundle.tenancies.push(tenancy);
    found.invite.status = 'used';
    found.invite.usedAt = nowIso();
    state.conversations[conversation_id] = {
      id: conversation_id,
      owner_id: found.owner_id,
      tenant_id: user.id,
      owner_read_at: null,
      tenant_read_at: null,
      created_at: nowIso(),
    };
    state.messages[conversation_id] = [];
    syncLedgerList(found.owner_id);
  }

  route('POST', '/auth/register-tenant', ({ body }) => {
    const found = findInvite(body.inviteCode);
    if (!found) {
      fail(400, 'INVITE_INVALID', 'Invite invalid');
    }
    const email = checkNewAccount(body);
    const user = createUser({
      role: 'tenant',
      name: body.name || found.invite.tenantName,
      email,
      password: body.password,
      ownerId: found.owner_id,
    });
    joinFromInvite(user, found);
    return [201, issueSession(user)];
  });

  route('POST', '/auth/refresh', ({ body }) => {
    counts.refresh++;
    const found = refresh_tokens.get(body.refreshToken);
    if (!found || found.used) {
      fail(401, 'REFRESH_TOKEN_INVALID', 'Refresh token invalid');
    }
    found.used = true;
    const user = state.users[found.user_id];
    if (!user || user.deleted) {
      fail(401, 'REFRESH_TOKEN_INVALID', 'Refresh token invalid');
    }
    return [200, issueSession(user)];
  });

  route('POST', '/auth/logout', ({ body }) => {
    counts.logout++;
    const found = refresh_tokens.get(body.refreshToken);
    if (found) {
      found.used = true;
    }
    return [204];
  });

  route('GET', '/me', ({ user }) => {
    if (user.role !== 'tenant') {
      return [200, { user: publicUser(user) }];
    }
    const owner_id = ownerIdOf(user);
    const me = viewOf(owner_id).tenants.find((tenant) => tenant.id === user.id);
    const bundle = bundleOf(owner_id);
    return [
      200,
      {
        user: {
          ...publicUser(user),
          activeTenancies: me ? me.active_tenancies.map((item) => apiTenancy(item, bundle)) : [],
          endedTenancies: me ? me.ended_tenancies.map((item) => apiTenancy(item, bundle)) : [],
        },
      },
    ];
  });

  // properties
  route('GET', '/properties', ({ user }) => {
    ownerOnly(user);
    const bundle = bundleOf(user.id);
    return [
      200,
      {
        properties: bundle.properties
          .filter((property) => !property.deleted)
          .map((property) => apiProperty(property, bundle)),
      },
    ];
  });

  route('POST', '/properties', ({ user, body }) => {
    ownerOnly(user);
    const result = runBundle(user.id, (data) =>
      demoAddProperty(
        data,
        {
          name: body.name,
          address: body.address,
          latitude: body.latitude,
          longitude: body.longitude,
        },
        () => makeId('prop'),
      ),
    );
    return [201, { property: apiProperty(result.property, bundleOf(user.id)) }];
  });

  route('PATCH', '/properties/:id', ({ user, body, params }) => {
    ownerOnly(user);
    const fields = {};
    if (body.name !== undefined) {
      fields.name = body.name;
    }
    if (body.address !== undefined) {
      fields.address = body.address;
    }
    if (body.latitude !== undefined || body.longitude !== undefined) {
      fields.latitude = body.latitude;
      fields.longitude = body.longitude;
    }
    if (
      fields.name !== undefined ||
      fields.address !== undefined ||
      fields.latitude !== undefined ||
      fields.longitude !== undefined
    ) {
      runBundle(user.id, (data) => demoUpdateProperty(data, params.id, fields));
    }
    const bundle = bundleOf(user.id);
    const property = bundle.properties.find((item) => item.id === params.id && !item.deleted);
    if (!property) {
      fail(404, 'NOT_FOUND');
    }
    if (body.paymentInstructions !== undefined) {
      property.payment_instructions = body.paymentInstructions || '';
    }
    return [200, { property: apiProperty(property, bundle) }];
  });

  route('DELETE', '/properties/:id', ({ user, params }) => {
    ownerOnly(user);
    const orders = state.orders.filter((order) => order.ownerId === user.id).map(fromApiWorkOrder);
    runBundle(user.id, (data) => demoDeleteProperty(data, params.id, orders, new Date()));
    return [204];
  });

  // invites
  route('GET', '/invites', ({ user }) => {
    ownerOnly(user);
    return [200, { invites: bundleOf(user.id).invites }];
  });

  route('POST', '/invites', ({ user, body }) => {
    ownerOnly(user);
    const result = runBundle(user.id, (data) =>
      demoCreateInvite(
        data,
        { property_id: body.propertyId, tenant_name: body.tenantName, unit_label: body.unitLabel },
        new Date(),
        () => makeId('invite'),
        makeInviteCode,
      ),
    );
    return [201, { invite: result.invite }];
  });

  route('POST', '/invites/:id/revoke', ({ user, params }) => {
    ownerOnly(user);
    const result = runBundle(user.id, (data) => demoRevokeInvite(data, params.id, new Date()));
    return [200, { invite: result.invite }];
  });

  route('POST', '/invites/:id/resend', ({ user, params }) => {
    ownerOnly(user);
    const result = runBundle(user.id, (data) =>
      demoResendInvite(data, params.id, new Date(), () => makeId('invite'), makeInviteCode),
    );
    const revoked = bundleOf(user.id).invites.find((item) => item.id === params.id);
    return [201, { invite: result.invite, revokedInvite: revoked }];
  });

  // tenants and tenancies
  route('GET', '/tenants', ({ user }) => {
    ownerOnly(user);
    const bundle = bundleOf(user.id);
    return [200, { tenants: viewOf(user.id).tenants.map((tenant) => apiTenant(tenant, bundle)) }];
  });

  route('GET', '/tenants/:id', ({ user, params }) => {
    ownerOnly(user);
    const bundle = bundleOf(user.id);
    const tenant = viewOf(user.id).tenants.find((item) => item.id === params.id);
    if (!tenant) {
      fail(404, 'NOT_FOUND');
    }
    const recent = state.orders
      .filter((order) => order.ownerId === user.id && order.tenant && order.tenant.id === tenant.id)
      .slice(0, 10);
    return [200, { tenant: { ...apiTenant(tenant, bundle), recentWorkOrders: recent } }];
  });

  route('POST', '/tenancies', ({ user, body }) => {
    ownerOnly(user);
    runBundle(user.id, (data) =>
      demoAssign(
        data,
        { tenant_id: body.tenantUserId, property_id: body.propertyId, unit_label: body.unitLabel },
        new Date(),
        () => makeId('tenancy'),
      ),
    );
    const bundle = bundleOf(user.id);
    const tenancy = bundle.tenancies[bundle.tenancies.length - 1];
    return [201, { tenancy: apiTenancy(tenancy, bundle) }];
  });

  route('POST', '/tenancies/:id/move', ({ user, body, params }) => {
    ownerOnly(user);
    runBundle(user.id, (data) =>
      demoMove(
        data,
        params.id,
        {
          property_id: body.propertyId,
          unit_label: body.unitLabel,
          ended_at: body.endedAt,
          move_out_note: body.moveOutNote,
        },
        today(),
        new Date(),
        () => makeId('tenancy'),
      ),
    );
    const bundle = bundleOf(user.id);
    const ended = bundle.tenancies.find((item) => item.id === params.id);
    const tenancy = bundle.tenancies[bundle.tenancies.length - 1];
    return [201, { tenancy: apiTenancy(tenancy, bundle), endedTenancy: apiTenancy(ended, bundle) }];
  });

  route('POST', '/tenancies/:id/end', ({ user, body, params }) => {
    ownerOnly(user);
    runBundle(user.id, (data) =>
      demoEnd(
        data,
        params.id,
        { ended_at: body.endedAt, move_out_note: body.moveOutNote },
        today(),
      ),
    );
    const bundle = bundleOf(user.id);
    return [
      200,
      {
        tenancy: apiTenancy(
          bundle.tenancies.find((item) => item.id === params.id),
          bundle,
        ),
      },
    ];
  });

  // leases
  function tenancyOf(user, tenancy_id) {
    ownerOnly(user);
    const bundle = bundleOf(user.id);
    const tenancy = viewOf(user.id)
      .tenants.flatMap((tenant) => [...tenant.active_tenancies, ...tenant.ended_tenancies])
      .find((item) => item.id === tenancy_id);
    if (!tenancy) {
      fail(404, 'NOT_FOUND');
    }
    return { bundle, tenancy };
  }

  route('GET', '/tenancies/:id/lease', ({ user, params }) => {
    const { bundle, tenancy } = tenancyOf(user, params.id);
    return [
      200,
      { lease: leaseBlock(tenancy.lease), events: bundle.lease_events[params.id] || [] },
    ];
  });

  route('PUT', '/tenancies/:id/lease', ({ user, body, params }) => {
    tenancyOf(user, params.id);
    runBundle(user.id, (data) =>
      demoSetLease(
        data,
        params.id,
        {
          lease_start_on: body.leaseStartOn,
          lease_end_on: body.leaseEndOn,
          lease_term: body.leaseTerm,
          renewal_notice_days: body.renewalNoticeDays,
          lease_notes: body.leaseNotes || '',
        },
        today(),
        new Date(),
        () => makeId('event'),
      ),
    );
    const { tenancy } = tenancyOf(user, params.id);
    return [200, { lease: leaseBlock(tenancy.lease) }];
  });

  route('POST', '/tenancies/:id/lease/renew', ({ user, body, params }) => {
    tenancyOf(user, params.id);
    const ledger = (state.ledgers[user.id] || []).find((item) => item.tenancy_id === params.id);
    const schedule = ledger ? ledger.schedule : null;
    const value = { new_end_on: body.newEndOn, new_rent_cents: body.newRentCents || null };
    runBundle(user.id, (data) =>
      demoRenewLease(
        data,
        params.id,
        value,
        today(),
        new Date(),
        () => makeId('event'),
        !!schedule,
      ),
    );
    // the real server changes the rent in the same step, starting the first month not billed yet
    if (schedule && value.new_rent_cents) {
      const next_due = nextScheduledDue(schedule, today());
      runLedger(user.id, (current) =>
        demoSetSchedule(
          current,
          params.id,
          {
            ...schedule,
            amount_cents: value.new_rent_cents,
            start_date: next_due ? monthOf(next_due) + '-01' : schedule.start_date,
          },
          today(),
        ),
      );
    }
    const { tenancy } = tenancyOf(user, params.id);
    return [200, { lease: leaseBlock(tenancy.lease) }];
  });

  // conversations and messages
  route('GET', '/conversations', ({ user }) => {
    const list = Object.values(state.conversations)
      .filter((item) => item.owner_id === user.id || item.tenant_id === user.id)
      .map((item) => conversationItem(item, user))
      .sort((a, b) =>
        ((b.lastMessage && b.lastMessage.createdAt) || b.createdAt).localeCompare(
          (a.lastMessage && a.lastMessage.createdAt) || a.createdAt,
        ),
      );
    return [200, { conversations: list }];
  });

  route('GET', '/conversations/:id/messages', ({ user, params, query }) => {
    const conversation = conversationFor(user, params.id);
    const newest_first = (state.messages[conversation.id] || []).slice().reverse();
    const limit = Number(query.limit) || 30;
    const start = query.cursor
      ? newest_first.findIndex((message) => message.id === query.cursor) + 1
      : 0;
    const page = newest_first.slice(start, start + limit);
    const has_more = start + limit < newest_first.length;
    return [200, { messages: page, nextCursor: has_more ? page[page.length - 1].id : null }];
  });

  route('POST', '/conversations/:id/messages', ({ user, body, params }) => {
    const conversation = conversationFor(user, params.id);
    if (!body.body && !body.attachmentKey) {
      fail(400, 'VALIDATION_ERROR', 'Request is invalid', [
        { location: 'body', path: 'body', message: 'Write a message or attach a photo' },
      ]);
    }
    const message = postMessage(conversation, user.id, body.body || '', {
      attachmentKey: body.attachmentKey,
    });
    return [201, { message }];
  });

  route('POST', '/conversations/:id/read', ({ user, params }) => {
    const conversation = conversationFor(user, params.id);
    const at = nowIso();
    if (conversation.owner_id === user.id) {
      conversation.owner_read_at = at;
    } else {
      conversation.tenant_read_at = at;
    }
    return [200, { lastReadAt: at }];
  });

  // work orders
  route('GET', '/work-orders', ({ user, query }) => {
    const statuses = query.status ? String(query.status).split(',') : null;
    const list = state.orders
      .filter((order) => visibleOrder(order, user))
      .filter((order) => !statuses || statuses.includes(order.status))
      .filter((order) => !query.propertyId || order.property.id === query.propertyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const limit = Number(query.limit) || 20;
    const start = query.cursor ? list.findIndex((order) => order.id === query.cursor) + 1 : 0;
    const page = list.slice(start, start + limit);
    const has_more = start + limit < list.length;
    return [
      200,
      {
        workOrders: page.map((order) => orderFor(user, order)),
        nextCursor: has_more ? page[page.length - 1].id : null,
      },
    ];
  });

  route('GET', '/work-orders/:id', ({ user, params }) => {
    const order = state.orders.find((item) => item.id === params.id);
    if (!order || !visibleOrder(order, user)) {
      fail(404, 'NOT_FOUND');
    }
    return [200, { workOrder: orderFor(user, order) }];
  });

  function photosFrom(keys, user) {
    return (keys || []).map((key) => ({
      id: makeId('photo'),
      key: key,
      uploadedBy: user.id,
      createdAt: nowIso(),
    }));
  }

  route('POST', '/work-orders', ({ user, body }) => {
    if (!body.title || !String(body.title).trim()) {
      fail(400, 'VALIDATION_ERROR', 'Request is invalid', [
        { location: 'body', path: 'title', message: 'Title is required' },
      ]);
    }
    let order;
    if (user.role === 'tenant') {
      const owner_id = ownerIdOf(user);
      const me = viewOf(owner_id).tenants.find((tenant) => tenant.id === user.id);
      const active = me ? me.active_tenancies : [];
      if (active.length === 0) {
        fail(403, 'NO_ACTIVE_TENANCY', 'No active tenancy');
      }
      const tenancy = body.tenancyId
        ? active.find((item) => item.id === body.tenancyId)
        : active.length === 1
          ? active[0]
          : null;
      if (!tenancy) {
        fail(400, 'TENANCY_REQUIRED', 'Pick a tenancy');
      }
      const property = bundleOf(owner_id).properties.find(
        (item) => item.id === tenancy.property_id,
      );
      order = {
        id: makeId('wo'),
        ownerId: owner_id,
        property: { id: property.id, name: property.name, address: property.address },
        unitLabel: tenancy.unit_label || null,
        tenantName: user.name,
        tenant: { id: user.id, name: user.name },
        tenancyId: tenancy.id,
        contractor: '',
        estimate: null,
      };
    } else {
      const bundle = bundleOf(user.id);
      const property = bundle.properties.find(
        (item) => item.id === body.propertyId && !item.deleted,
      );
      if (!property) {
        fail(404, 'NOT_FOUND');
      }
      const tenant = body.tenantUserId ? state.users[body.tenantUserId] : null;
      order = {
        id: makeId('wo'),
        ownerId: user.id,
        property: { id: property.id, name: property.name, address: property.address },
        unitLabel: body.unitLabel || null,
        tenantName: tenant ? tenant.name : body.tenantName || '',
        tenant: tenant ? { id: tenant.id, name: tenant.name } : null,
        tenancyId: null,
        contractor: body.contractor || '',
        estimate: typeof body.estimate === 'number' ? body.estimate : null,
      };
    }
    order = {
      ...order,
      title: String(body.title).trim(),
      description: body.description || '',
      priority: body.priority || 'Normal',
      status: 'Open',
      ownerNotes: '',
      createdBy: user.id,
      photos: photosFrom(body.photoKeys, user),
      createdAt: nowIso(),
      startedAt: null,
      resolvedAt: null,
    };
    state.orders.unshift(order);
    return [201, { workOrder: orderFor(user, order) }];
  });

  route('PATCH', '/work-orders/:id', ({ user, body, params }) => {
    const order = state.orders.find((item) => item.id === params.id);
    if (!order || !visibleOrder(order, user)) {
      fail(404, 'NOT_FOUND');
    }
    const allowed =
      user.role === 'owner'
        ? ['status', 'priority', 'ownerNotes', 'contractor', 'estimate', 'addPhotoKeys']
        : ['addPhotoKeys'];
    const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
    if (unknown.length > 0) {
      fail(
        user.role === 'owner' ? 400 : 403,
        user.role === 'owner' ? 'VALIDATION_ERROR' : 'FORBIDDEN',
      );
    }
    if (body.status && body.status !== order.status) {
      order.status = body.status;
      if (body.status === 'In Progress' && !order.startedAt) {
        order.startedAt = nowIso();
      }
      if (body.status === 'Resolved') {
        order.resolvedAt = nowIso();
      }
    }
    ['priority', 'ownerNotes', 'contractor', 'estimate'].forEach((key) => {
      if (body[key] !== undefined) {
        order[key] = body[key];
      }
    });
    if (body.addPhotoKeys) {
      if (user.role === 'tenant' && order.status !== 'Open') {
        fail(409, 'WORK_ORDER_NOT_OPEN');
      }
      if (order.photos.length + body.addPhotoKeys.length > 10) {
        fail(409, 'PHOTO_LIMIT');
      }
      order.photos = [...order.photos, ...photosFrom(body.addPhotoKeys, user)];
    }
    return [200, { workOrder: orderFor(user, order) }];
  });

  // the rent ledger
  route('GET', '/tenancies/:id/ledger', ({ user, params }) => {
    ownerOnly(user);
    syncLedgerList(user.id);
    const found = ledgerForUser(user, params.id);
    syncedLedgers(found.owner_id);
    const ledger = state.ledgers[found.owner_id].find((item) => item.tenancy_id === params.id);
    return [200, { ledger: apiLedger(ledger, found.owner_id) }];
  });

  route('GET', '/me/ledger', ({ user }) => {
    const owner_id = ownerIdOf(user);
    syncLedgerList(owner_id);
    const mine = syncedLedgers(owner_id).filter((ledger) => ledger.tenant_id === user.id);
    return [200, { ledgers: mine.map((ledger) => apiLedger(ledger, owner_id)) }];
  });

  function summaryTotals(app) {
    return {
      expectedCents: app.expected_cents,
      collectedCents: app.collected_cents,
      outstandingCents: app.outstanding_cents,
      overdueCents: app.overdue_cents,
      overdueCount: app.overdue_count,
      pendingConfirmationCount: (app.pending || []).length,
    };
  }

  route('GET', '/ledger/summary', ({ user, query }) => {
    ownerOnly(user);
    const ledgers = syncedLedgers(user.id);
    const month = query.month || monthOf(today());
    const bundle = bundleOf(user.id);
    return [
      200,
      {
        summary: {
          month: month,
          totals: summaryTotals(monthSummary(ledgers, month, today())),
          properties: bundle.properties
            .filter((property) => !property.deleted)
            .map((property) => ({
              property: { id: property.id, name: property.name },
              ...summaryTotals(
                monthSummary(
                  ledgers.filter((ledger) => ledger.property_id === property.id),
                  month,
                  today(),
                ),
              ),
            })),
        },
      },
    ];
  });

  route('PUT', '/tenancies/:id/rent-schedule', ({ user, body, params }) => {
    ownerOnly(user);
    ledgerForUser(user, params.id);
    const result = runLedger(user.id, (current) =>
      demoSetSchedule(
        current,
        params.id,
        {
          amount_cents: body.amountCents,
          due_day: body.dueDay,
          grace_days: body.graceDays,
          late_fee_cents: body.lateFeeCents,
          start_date: body.startsOn,
        },
        today(),
      ),
    );
    return [200, { schedule: apiLedger(result.ledger, user.id).schedule }];
  });

  route('POST', '/tenancies/:id/charges', ({ user, body, params }) => {
    ownerOnly(user);
    ledgerForUser(user, params.id);
    const before = new Set(
      state.ledgers[user.id].find((item) => item.tenancy_id === params.id).charges.map((c) => c.id),
    );
    const result = runLedger(user.id, (current) =>
      demoAddCharge(
        current,
        params.id,
        {
          kind: body.kind,
          description: body.description,
          amount_cents: body.amountCents,
          due_date: body.dueOn,
        },
        nowIso(),
        today(),
        () => makeId('charge'),
      ),
    );
    const api = apiLedger(result.ledger, user.id);
    return [201, { charge: api.charges.find((charge) => !before.has(charge.id)) }];
  });

  route('POST', '/charges/:id/void', ({ user, body, params }) => {
    ownerOnly(user);
    const result = runLedger(user.id, (current) =>
      demoVoidCharge(current, params.id, body.reason, nowIso(), today()),
    );
    const api = apiLedger(result.ledger, user.id);
    return [200, { charge: api.charges.find((charge) => charge.id === params.id) }];
  });

  function paymentValue(body) {
    return {
      amount_cents: body.amountCents,
      method: body.method,
      paid_on: body.paidOn,
      applies_to: body.appliesTo || 'rent',
      is_refund: body.kind === 'refund',
      note: body.note || '',
      reference: body.reference || '',
      receipt_key: body.receiptPhotoKey || null,
      idempotency_key: body.idempotencyKey || null,
    };
  }

  route('POST', '/tenancies/:id/payments', ({ user, body, params }) => {
    ownerOnly(user);
    ledgerForUser(user, params.id);
    const result = runLedger(user.id, (current) =>
      demoCreatePayment(current, params.id, paymentValue(body), 'owner', nowIso(), today(), () =>
        makeId('pay'),
      ),
    );
    return [201, { payment: apiPayment(result.payment, params.id) }];
  });

  route('POST', '/me/payments', ({ user, body }) => {
    if (user.role !== 'tenant') {
      fail(403, 'FORBIDDEN');
    }
    const found = ledgerForUser(user, body.tenancyId);
    if (body.method === 'stripe_ach') {
      return startBankPayment(user, body, found);
    }
    const result = runLedger(found.owner_id, (current) =>
      demoCreatePayment(
        current,
        body.tenancyId,
        paymentValue(body),
        'tenant',
        nowIso(),
        today(),
        () => makeId('pay'),
      ),
    );
    return [201, { payment: apiPayment(result.payment, body.tenancyId) }];
  });

  // ----- Phase 4: bank payments through Stripe (API.md, Bank payments (Stripe)) -----
  state.stripe_accounts = state.stripe_accounts || {};
  state.bank_keys = state.bank_keys || {};

  function stripeAccountOf(owner_id) {
    return state.stripe_accounts[owner_id] || { status: 'not_started' };
  }

  function apiStripeAccount(account) {
    const ready = account.status === 'ready';
    return {
      status: account.status,
      chargesEnabled: ready,
      payoutsEnabled: ready,
      requirementsDue: account.status === 'restricted' ? ['external_account'] : [],
    };
  }

  route('GET', '/me/stripe/account', ({ user }) => {
    ownerOnly(user);
    return [200, apiStripeAccount(stripeAccountOf(user.id))];
  });

  route('POST', '/me/stripe/account', ({ user }) => {
    ownerOnly(user);
    if (!state.stripe_accounts[user.id]) {
      state.stripe_accounts[user.id] = { status: 'in_progress' };
    }
    return [200, { url: 'https://connect.stripe.test/setup/' + makeId('link') }];
  });

  route('POST', '/me/stripe/account/link', ({ user }) => {
    ownerOnly(user);
    if (!state.stripe_accounts[user.id]) {
      fail(409, 'STRIPE_ACCOUNT_NOT_STARTED');
    }
    return [200, { url: 'https://connect.stripe.test/setup/' + makeId('link') }];
  });

  route('GET', '/me/stripe/dashboard-link', ({ user }) => {
    ownerOnly(user);
    const account = stripeAccountOf(user.id);
    if (account.status === 'not_started') {
      fail(409, 'STRIPE_ACCOUNT_NOT_STARTED');
    }
    if (account.status !== 'ready') {
      fail(409, 'STRIPE_ACCOUNT_NOT_READY');
    }
    return [200, { url: 'https://connect.stripe.test/express/' + makeId('login') }];
  });

  function checkoutFor(payment) {
    return payment.status === 'pending' ? 'https://checkout.stripe.test/c/pay/' + payment.id : null;
  }

  // the tenant's bank payment: pending until Stripe reports back, one payment and Checkout page per key
  function startBankPayment(user, body, found) {
    if (stripeAccountOf(found.owner_id).status !== 'ready') {
      fail(409, 'OWNER_NOT_ONBOARDED', "The owner's bank payments aren't ready");
    }
    if (body.paidOn || body.reference || body.receiptPhotoKey) {
      fail(400, 'VALIDATION_ERROR', 'Request is invalid');
    }
    const replay_key = body.idempotencyKey ? user.id + ':' + body.idempotencyKey : null;
    if (replay_key && state.bank_keys[replay_key]) {
      const ledger = state.ledgers[found.owner_id].find(
        (item) => item.tenancy_id === body.tenancyId,
      );
      const payment = ledger.payments.find((item) => item.id === state.bank_keys[replay_key]);
      return [
        200,
        { payment: apiPayment(payment, body.tenancyId), checkoutUrl: checkoutFor(payment) },
      ];
    }
    const result = runLedger(found.owner_id, (current) =>
      demoCreatePayment(
        current,
        body.tenancyId,
        {
          amount_cents: body.amountCents,
          method: 'stripe_ach',
          paid_on: today(),
          applies_to: body.appliesTo || 'rent',
          note: body.note || '',
        },
        'owner',
        nowIso(),
        today(),
        () => makeId('pay'),
      ),
    );
    const payment = { ...result.payment, status: 'pending', source: 'tenant', provider: 'stripe' };
    state.ledgers[found.owner_id] = state.ledgers[found.owner_id].map((ledger) =>
      ledger.tenancy_id === body.tenancyId
        ? {
            ...ledger,
            payments: ledger.payments.map((item) => (item.id === payment.id ? payment : item)),
          }
        : ledger,
    );
    if (replay_key) {
      state.bank_keys[replay_key] = payment.id;
    }
    return [
      201,
      { payment: apiPayment(payment, body.tenancyId), checkoutUrl: checkoutFor(payment) },
    ];
  }

  function paymentOwner(user, payment_id) {
    const found = findLedgerOwner((ledger) =>
      ledger.payments.some((payment) => payment.id === payment_id),
    );
    if (!found) {
      fail(404, 'NOT_FOUND');
    }
    const allowed =
      user.role === 'owner' ? found.owner_id === user.id : found.ledger.tenant_id === user.id;
    if (!allowed) {
      fail(404, 'NOT_FOUND');
    }
    return found;
  }

  route('GET', '/payments/:id', ({ user, params }) => {
    const found = paymentOwner(user, params.id);
    const payment = found.ledger.payments.find((item) => item.id === params.id);
    return [
      200,
      {
        payment: apiPayment(payment, found.ledger.tenancy_id),
        events: (payment.events || []).map((event) => ({
          type: event.type,
          createdAt: event.at,
          fromStatus: null,
          toStatus: null,
          data: event.reason ? { reason: event.reason } : {},
        })),
        receipt: payment.status === 'succeeded' ? { receiptNumber: 'RW-' + payment.id } : null,
      },
    ];
  });

  function changePayment(user, payment_id, change) {
    ownerOnly(user);
    const found = paymentOwner(user, payment_id);
    const result = runLedger(found.owner_id, change);
    return [200, { payment: apiPayment(result.payment, found.ledger.tenancy_id) }];
  }

  route('POST', '/payments/:id/confirm', ({ user, params }) =>
    changePayment(user, params.id, (current) =>
      demoConfirmPayment(current, params.id, nowIso(), today()),
    ),
  );
  route('POST', '/payments/:id/reject', ({ user, body, params }) =>
    changePayment(user, params.id, (current) =>
      demoRejectPayment(current, params.id, body.reason, nowIso(), today()),
    ),
  );
  route('POST', '/payments/:id/void', ({ user, body, params }) =>
    changePayment(user, params.id, (current) =>
      demoVoidPayment(current, params.id, body.reason, nowIso(), today()),
    ),
  );

  // expenses
  function liveExpenses(user) {
    return state.expenses.filter((expense) => expense.ownerId === user.id && !expense.deleted);
  }

  function apiExpense(expense) {
    const bundle = bundleOf(expense.ownerId);
    const property = expense.propertyId
      ? bundle.properties.find((item) => item.id === expense.propertyId)
      : null;
    const copy = {
      ...expense,
      property: property ? { id: property.id, name: property.name } : null,
    };
    delete copy.deleted;
    return copy;
  }

  route('GET', '/expenses', ({ user, query }) => {
    ownerOnly(user);
    const list = liveExpenses(user).sort((a, b) => b.spentOn.localeCompare(a.spentOn));
    const limit = Number(query.limit) || 50;
    const start = query.cursor ? list.findIndex((item) => item.id === query.cursor) + 1 : 0;
    const page = list.slice(start, start + limit);
    const has_more = start + limit < list.length;
    return [
      200,
      {
        expenses: page.map(apiExpense),
        totals: {
          count: list.length,
          amountCents: list.reduce((sum, item) => sum + item.amountCents, 0),
          taxDeductibleCents: list
            .filter((item) => item.taxDeductible)
            .reduce((sum, item) => sum + item.amountCents, 0),
        },
        nextCursor: has_more ? page[page.length - 1].id : null,
      },
    ];
  });

  // final demo pass: a receipt key has to be one of my own uploads, the same rule as the real server
  function checkReceiptKey(user, body) {
    if (!body.receiptKey) {
      return;
    }
    const key = String(body.receiptKey);
    if (!key.startsWith('attachments/' + user.id + '/') || !state.uploads || !state.uploads[key]) {
      fail(400, 'ATTACHMENT_INVALID', 'Attachment key does not belong to you');
    }
  }

  function checkExpense(body) {
    if (!Number.isSafeInteger(body.amountCents) || body.amountCents <= 0) {
      fail(400, 'VALIDATION_ERROR', 'Request is invalid', [
        { location: 'body', path: 'amountCents', message: 'Amount must be more than zero' },
      ]);
    }
    if (body.spentOn > today()) {
      fail(400, 'INVALID_SPENT_ON');
    }
  }

  route('POST', '/expenses', ({ user, body }) => {
    ownerOnly(user);
    checkExpense(body);
    checkReceiptKey(user, body);
    const expense = {
      ...body,
      id: makeId('exp'),
      ownerId: user.id,
      clientId: null,
      createdAt: nowIso(),
      deleted: false,
    };
    state.expenses.push(expense);
    return [201, { expense: apiExpense(expense) }];
  });

  function expenseFor(user, expense_id) {
    const expense = liveExpenses(user).find((item) => item.id === expense_id);
    if (!expense) {
      fail(404, 'NOT_FOUND');
    }
    return expense;
  }

  route('GET', '/expenses/:id', ({ user, params }) => {
    ownerOnly(user);
    return [200, { expense: apiExpense(expenseFor(user, params.id)) }];
  });

  route('PATCH', '/expenses/:id', ({ user, body, params }) => {
    ownerOnly(user);
    const expense = expenseFor(user, params.id);
    checkReceiptKey(user, body);
    Object.assign(expense, body);
    return [200, { expense: apiExpense(expense) }];
  });

  route('DELETE', '/expenses/:id', ({ user, params }) => {
    ownerOnly(user);
    expenseFor(user, params.id).deleted = true;
    return [204];
  });

  route('POST', '/expenses/import', ({ user, body }) => {
    ownerOnly(user);
    const seen = new Set();
    const results = (body.expenses || []).map((item, index) => {
      if (seen.has(item.clientId)) {
        return {
          index,
          clientId: item.clientId,
          status: 'failed',
          id: null,
          error: { code: 'DUPLICATE_CLIENT_ID', message: 'Listed twice' },
        };
      }
      seen.add(item.clientId);
      const existing = state.expenses.find(
        (expense) => expense.ownerId === user.id && expense.clientId === item.clientId,
      );
      if (existing) {
        return { index, clientId: item.clientId, status: 'existing', id: existing.id, error: null };
      }
      try {
        checkExpense(item);
      } catch (error) {
        return {
          index,
          clientId: item.clientId,
          status: 'failed',
          id: null,
          error: { code: error.code, message: error.message },
        };
      }
      const expense = {
        ...item,
        id: makeId('exp'),
        ownerId: user.id,
        createdAt: nowIso(),
        deleted: false,
      };
      state.expenses.push(expense);
      return { index, clientId: item.clientId, status: 'created', id: expense.id, error: null };
    });
    return [200, { results }];
  });

  // reports, worked out with the same math the phone used to run
  function reportInputs(user) {
    const properties = bundleOf(user.id)
      .properties.filter((property) => !property.deleted)
      .map((property) => ({ id: property.id, name: property.name }));
    const ledgers = syncedLedgers(user.id).map((ledger) => ({
      ...ledger,
      payments: ledger.payments,
    }));
    return {
      properties,
      payments: paymentsFromLedgers(ledgers),
      expenses: expenseRows(liveExpenses(user).map(apiExpense).map(fromApiExpense), properties),
    };
  }

  route('GET', '/reports/profit', ({ user, query }) => {
    ownerOnly(user);
    const inputs = reportInputs(user);
    const year = Number(query.year);
    const report = query.propertyId
      ? buildProfitReport({
          year,
          properties: inputs.properties.filter((item) => item.id === query.propertyId),
          payments: inputs.payments.filter((item) => item.property_id === query.propertyId),
          expenses: inputs.expenses.filter((item) => item.property_id === query.propertyId),
          include_general: false,
        })
      : buildProfitReport({ year, ...inputs });
    return [200, { report: toCamel(report) }];
  });

  route('GET', '/reports/tax-summary', ({ user, query }) => {
    ownerOnly(user);
    const summary = buildTaxSummary({ year: Number(query.year), ...reportInputs(user) });
    const camel = JSON.parse(
      JSON.stringify(toCamel(summary)).replace(/"line":/g, '"scheduleELine":'),
    );
    if (query.format === 'csv') {
      return [200, 'Year,Net\n' + camel.year + ',' + camel.total.netCents + '\n', 'text/csv'];
    }
    return [200, { summary: camel }];
  });

  // rent reminders
  function reminderInputs(user, tenancy_id) {
    ownerOnly(user);
    const found = ledgerForUser(user, tenancy_id);
    const ledger = syncedLedgers(user.id).find((item) => item.tenancy_id === tenancy_id);
    const property = bundleOf(user.id).properties.find(
      (item) => item.id === found.ledger.property_id,
    );
    const sent = (state.reminders[tenancy_id] || []).map((entry) => ({
      ...entry,
      sent_at: entry.sentAt,
      charge_id: entry.chargeId || null,
    }));
    return { ledger, sent, instructions: (property && property.payment_instructions) || '' };
  }

  route('GET', '/tenancies/:id/reminders/preview', ({ user, params, query }) => {
    const inputs = reminderInputs(user, params.id);
    const preview = demoPreview(
      inputs.ledger,
      inputs.sent,
      query.kind,
      inputs.instructions,
      new Date(),
      today(),
    );
    return [200, { preview: toCamel(preview) }];
  });

  route('POST', '/tenancies/:id/reminders', ({ user, body, params }) => {
    const inputs = reminderInputs(user, params.id);
    const result = demoSend(
      inputs.ledger,
      inputs.sent,
      body.kind,
      body.message,
      inputs.instructions,
      new Date(),
      today(),
    );
    const reminder = {
      id: makeId('reminder'),
      tenancyId: params.id,
      kind: body.kind,
      amountCents: result.entry.amount_cents,
      chargeId: result.entry.charge_id || null,
      message: result.message_text,
      sentAt: result.entry.sent_at,
    };
    state.reminders[params.id] = [reminder, ...(state.reminders[params.id] || [])];
    const tenant_id = inputs.ledger.tenant_id;
    const conversation = Object.values(state.conversations).find(
      (item) => item.owner_id === user.id && item.tenant_id === tenant_id,
    );
    const message = conversation
      ? postMessage(conversation, user.id, result.message_text, {
          metadata: { type: 'rent_reminder', tenancyId: params.id, chargeId: reminder.chargeId },
        })
      : null;
    return [201, { reminder, message }];
  });

  route('GET', '/tenancies/:id/reminders', ({ user, params }) => {
    reminderInputs(user, params.id);
    return [200, { reminders: state.reminders[params.id] || [] }];
  });

  // uploads: a signed url for the pretend PUT, and download urls for keys that are attached somewhere
  route('POST', '/uploads/sign', ({ user, body }) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
    if (!allowed.includes(body.contentType) || !(body.sizeBytes > 0) || body.sizeBytes > 10485760) {
      fail(400, 'VALIDATION_ERROR', 'Request is invalid', [
        { location: 'body', path: 'sizeBytes', message: 'File must be at most 10485760 bytes' },
      ]);
    }
    const key = 'attachments/' + user.id + '/' + makeId('file') + '.jpg';
    state.uploads = state.uploads || {};
    state.uploads[key] = { size: body.sizeBytes, contentType: body.contentType };
    return [
      201,
      {
        key: key,
        uploadUrl: test_api_url + '/uploads/local?key=' + encodeURIComponent(key),
        method: 'PUT',
        headers: { 'Content-Type': body.contentType },
        expiresAt: new Date(Date.now() + 5 * 60000).toISOString(),
      },
    ];
  });

  // profile photos (API.md, Profile photos): the key has to be my own upload, the type JPEG, PNG, or WebP,
  // and the file at least 100 bytes. a test can make one of these fail with failNext like any other route
  route('POST', '/users/me/avatar', ({ user, body }) => {
    const key = String((body && body.key) || '');
    const upload = state.uploads ? state.uploads[key] : null;
    if (!key.startsWith('attachments/' + user.id + '/') || !upload) {
      fail(400, 'ATTACHMENT_INVALID', 'Attachment key does not belong to you');
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(upload.contentType)) {
      fail(400, 'AVATAR_TYPE', 'Profile photos must be JPEG, PNG, or WebP');
    }
    if (upload.size < 100) {
      fail(400, 'AVATAR_TOO_SMALL', 'That file is too small to be a photo. Upload it again');
    }
    state.users[user.id].avatar_key = key;
    return [200, { avatarUrl: avatarUrlOf(state.users[user.id]) }];
  });

  route('DELETE', '/users/me/avatar', ({ user }) => {
    state.users[user.id].avatar_key = null;
    return [204, null];
  });

  route('GET', '/uploads/url', ({ query }) => {
    if (!state.uploads || !state.uploads[query.key]) {
      fail(404, 'NOT_FOUND');
    }
    return [
      200,
      {
        url: 'https://files.rent-well.test/' + query.key,
        expiresAt: new Date(Date.now() + 5 * 60000).toISOString(),
      },
    ];
  });

  // ----- Phase 3: Google and Apple sign in, sign-in methods, account deletion (the contract summary) -----
  // a pretend Google ID token is 'google:<email>:<name>', a pretend Apple one is 'apple:<sub>:<email>'
  // (the real API checks the signatures with Google and Apple, the fake just reads the parts)
  state.identities = state.identities || {};
  state.signup_tokens = state.signup_tokens || {};

  function parseGoogle(id_token) {
    const parts = String(id_token || '').split(':');
    if (parts[0] !== 'google' || !parts[1]) {
      fail(401, 'INVALID_ID_TOKEN', 'Invalid ID token');
    }
    return { provider: 'google', sub: 'g-' + parts[1], email: parts[1], name: parts[2] || '' };
  }

  function parseApple(body) {
    const parts = String(body.identityToken || '').split(':');
    if (parts[0] !== 'apple' || !parts[1] || !body.rawNonce) {
      fail(401, 'INVALID_ID_TOKEN', 'Invalid ID token');
    }
    const full = body.fullName || {};
    const name = [full.givenName, full.familyName].filter(Boolean).join(' ');
    return { provider: 'apple', sub: parts[1], email: body.email || parts[2] || '', name: name };
  }

  function identityOwner(found) {
    for (const user_id of Object.keys(state.identities)) {
      if (
        state.identities[user_id].some(
          (item) => item.provider === found.provider && item.sub === found.sub,
        )
      ) {
        return state.users[user_id];
      }
    }
    return null;
  }

  function socialSignIn(found) {
    const owner = identityOwner(found);
    if (owner && !owner.deleted) {
      return [200, issueSession(owner)];
    }
    const email = found.email.toLowerCase();
    if (email && Object.values(state.users).some((item) => !item.deleted && item.email === email)) {
      fail(409, 'ACCOUNT_EXISTS', 'An account with this email exists');
    }
    const token = 'signup-' + makeId('s');
    state.signup_tokens[token] = { ...found, expires: Date.now() + 10 * 60000 };
    return [
      200,
      {
        status: 'needs_profile',
        provider: found.provider,
        signupToken: token,
        email: found.email,
        name: found.name,
      },
    ];
  }

  function addIdentity(user_id, found) {
    state.identities[user_id] = [
      ...(state.identities[user_id] || []).filter((item) => item.provider !== found.provider),
      {
        provider: found.provider,
        sub: found.sub,
        email: found.email,
        isPrivateEmail: /privaterelay\.appleid\.com$/.test(found.email),
        createdAt: nowIso(),
      },
    ];
  }

  route('POST', '/auth/google', ({ body }) => socialSignIn(parseGoogle(body.idToken)));
  route('POST', '/auth/apple', ({ body }) => socialSignIn(parseApple(body)));

  route('POST', '/auth/social/complete', ({ body }) => {
    const pending = state.signup_tokens[body.signupToken];
    if (!pending || pending.expires < Date.now()) {
      fail(401, 'SIGNUP_TOKEN_INVALID', 'Signup token invalid');
    }
    let found_invite = null;
    if (body.role === 'tenant') {
      found_invite = findInvite(body.inviteCode);
      if (!found_invite) {
        fail(400, 'INVITE_INVALID', 'Invite invalid');
      }
    }
    if (!pending.email) {
      fail(400, 'EMAIL_REQUIRED', 'The provider gave no email');
    }
    delete state.signup_tokens[body.signupToken];
    const user = createUser({
      role: body.role === 'tenant' ? 'tenant' : 'owner',
      name: body.name || pending.name || (found_invite ? found_invite.invite.tenantName : ''),
      email: pending.email.toLowerCase(),
      password: null,
      ownerId: found_invite ? found_invite.owner_id : undefined,
    });
    addIdentity(user.id, pending);
    if (found_invite) {
      joinFromInvite(user, found_invite);
    } else {
      bundleOf(user.id);
    }
    return [200, issueSession(user)];
  });

  function identitiesOf(user) {
    return {
      hasPassword: !!user.password,
      identities: (state.identities[user.id] || []).map((item) => ({
        provider: item.provider,
        email: item.email,
        isPrivateEmail: item.isPrivateEmail,
        createdAt: item.createdAt,
      })),
    };
  }

  route('GET', '/me/identities', ({ user }) => [200, identitiesOf(user)]);

  // the API's rules: no password needed when the provider's verified email is the account's own (an Apple
  // relay address never is), otherwise a password account has to send it, a social-only one never does
  function linkIdentity(user, found, body) {
    const own_email =
      !!found.email && !found.isPrivateEmail && found.email.toLowerCase() === user.email;
    if (user.password && !own_email) {
      if (!body.currentPassword) {
        fail(400, 'PASSWORD_REQUIRED', 'Current password required');
      }
      if (body.currentPassword !== user.password) {
        fail(403, 'INVALID_CURRENT_PASSWORD', 'Current password is wrong');
      }
    }
    const owner = identityOwner(found);
    if (owner && owner.id !== user.id) {
      fail(409, 'IDENTITY_IN_USE', 'Linked to another account');
    }
    const existing = (state.identities[user.id] || []).find(
      (item) => item.provider === found.provider,
    );
    if (existing && existing.sub !== found.sub) {
      fail(409, 'PROVIDER_ALREADY_LINKED', 'A different account of that provider is linked');
    }
    addIdentity(user.id, found);
    return [200, identitiesOf(user)];
  }

  route('POST', '/me/identities/google', ({ user, body }) =>
    linkIdentity(user, parseGoogle(body.idToken), body),
  );

  route('POST', '/me/identities/apple', ({ user, body }) => {
    const found = parseApple(body);
    return linkIdentity(
      user,
      { ...found, isPrivateEmail: /privaterelay\.appleid\.com$/.test(found.email) },
      body,
    );
  });

  route('DELETE', '/me/identities/:provider', ({ user, params }) => {
    const mine = state.identities[user.id] || [];
    if (!mine.some((item) => item.provider === params.provider)) {
      fail(404, 'NOT_FOUND');
    }
    if ((user.password ? 1 : 0) + mine.length <= 1) {
      fail(409, 'LAST_LOGIN_METHOD', 'Last login method');
    }
    state.identities[user.id] = mine.filter((item) => item.provider !== params.provider);
    return [200, identitiesOf(user)];
  });

  route('DELETE', '/me', ({ user }) => {
    if (user.role === 'owner') {
      const active = bundleOf(user.id).tenancies.some((tenancy) => tenancy.status === 'active');
      if (active) {
        fail(409, 'OWNER_HAS_ACTIVE_TENANCIES', 'Owner has active tenancies');
      }
      const unsettled = (state.ledgers[user.id] || []).some((ledger) =>
        ledger.payments.some((payment) =>
          ['pending_confirmation', 'pending', 'processing'].includes(payment.status),
        ),
      );
      if (unsettled) {
        fail(409, 'UNSETTLED_PAYMENTS', 'Unsettled payments');
      }
    }
    if (user.role === 'tenant') {
      const unsettled = (state.ledgers[user.ownerId] || []).some(
        (ledger) =>
          ledger.tenant_id === user.id &&
          ledger.payments.some((payment) =>
            ['pending_confirmation', 'pending', 'processing'].includes(payment.status),
          ),
      );
      if (unsettled) {
        fail(409, 'UNSETTLED_PAYMENTS', 'Unsettled payments');
      }
      // a tenant's active tenancies end today
      bundleOf(user.ownerId).tenancies.forEach((tenancy) => {
        if (tenancy.tenant_id === user.id && tenancy.status === 'active') {
          tenancy.status = 'ended';
          tenancy.ended_at = today();
        }
      });
    }
    user.deleted = true;
    delete state.identities[user.id];
    return [204];
  });

  // push tokens
  // Phase 5: the final contract, token, platform, and an optional IANA timeZone, a token moves to whoever
  // registers it last (shared phone), and DELETE answers 204 even for a token it never saw
  route('POST', '/push-tokens', ({ user, body }) => {
    const valid_token = /^Expo(nent)?PushToken\[.+\]$/.test(String(body.token || ''));
    if (!valid_token || (body.platform !== 'ios' && body.platform !== 'android')) {
      fail(400, 'VALIDATION_ERROR', 'A valid Expo push token and platform are required');
    }
    state.push_tokens = state.push_tokens.filter((item) => item.token !== body.token);
    const saved = {
      id: makeId('push'),
      token: body.token,
      platform: body.platform,
      time_zone: body.timeZone || null,
      user_id: user.id,
    };
    state.push_tokens.push(saved);
    return [
      201,
      {
        pushToken: {
          id: saved.id,
          token: saved.token,
          platform: saved.platform,
          createdAt: nowIso(),
        },
      },
    ];
  });

  route('DELETE', '/push-tokens', ({ user, body }) => {
    state.push_tokens = state.push_tokens.filter(
      (item) => !(item.token === body.token && item.user_id === user.id),
    );
    return [204];
  });

  // notification preferences, all on until changed, PUT is partial and answers with all five
  state.notification_preferences = state.notification_preferences || {};
  const preference_keys = ['messages', 'workOrders', 'payments', 'rentReminders', 'lease'];
  function preferencesOf(user_id) {
    const saved = state.notification_preferences[user_id] || {};
    const all = {};
    preference_keys.forEach((key) => {
      all[key] = saved[key] !== false;
    });
    return all;
  }

  route('GET', '/me/notification-preferences', ({ user }) => [200, preferencesOf(user.id)]);

  route('PUT', '/me/notification-preferences', ({ user, body }) => {
    const keys = Object.keys(body || {});
    const bad = keys.some(
      (key) => !preference_keys.includes(key) || typeof body[key] !== 'boolean',
    );
    if (keys.length === 0 || bad) {
      fail(400, 'VALIDATION_ERROR', 'Send at least one known preference as true or false');
    }
    state.notification_preferences[user.id] = { ...preferencesOf(user.id), ...body };
    return [200, preferencesOf(user.id)];
  });

  route('POST', '/me/push/test', ({ user }) => {
    state.test_pushes = (state.test_pushes || 0) + 1;
    return [200, { devices: state.push_tokens.filter((item) => item.user_id === user.id).length }];
  });

  // extra routes a test adds for the newer contract (social sign in, Stripe, preferences)
  (settings.extra_routes || []).forEach((extra) =>
    route(extra.method, extra.pattern, (request) =>
      extra.handler({ ...request, state, issueSession, fail, makeId }),
    ),
  );

  // ----- fetch -----

  const signed_out_paths = [
    '/auth/login',
    '/auth/register-owner',
    '/auth/register-tenant',
    '/auth/refresh',
    '/auth/logout',
    '/auth/google',
    '/auth/apple',
    '/auth/social/complete',
  ];

  function answer(status, body, content_type) {
    const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
    return {
      ok: status >= 200 && status < 300,
      status: status,
      headers: {
        get: (name) => {
          const lower = name.toLowerCase();
          if (lower === 'x-request-id') {
            return 'fake-' + counts.requests;
          }
          if (lower === 'content-type') {
            return content_type || 'application/json';
          }
          return null;
        },
      },
      text: async () => text,
      json: async () => (text ? JSON.parse(text) : null),
    };
  }

  // one failure a test can line up: the next request whose path matches answers with this error instead
  const queued_failures = [];

  async function fakeFetch(url, init) {
    const settings_init = init || {};
    counts.requests++;
    if (fakeFetch.offline) {
      throw new TypeError('Network request failed');
    }
    if (!String(url).startsWith(test_api_url)) {
      throw new TypeError('Network request failed');
    }
    const parsed = new URL(String(url));
    const path = parsed.pathname;
    const method = (settings_init.method || 'GET').toUpperCase();
    const query = Object.fromEntries(parsed.searchParams.entries());
    const body = settings_init.body ? JSON.parse(settings_init.body) : {};
    fakeFetch.calls.push({ method, path, query, body, headers: settings_init.headers || {} });
    const failure_index = queued_failures.findIndex(
      (item) => (!item.method || item.method === method) && item.path.test(path),
    );
    if (failure_index !== -1) {
      const failure = queued_failures.splice(failure_index, 1)[0];
      if (failure.status === 0) {
        throw new TypeError('Network request failed');
      }
      return answer(failure.status, { error: { code: failure.code, message: failure.code } });
    }
    for (const entry of routes) {
      if (entry.method !== method) {
        continue;
      }
      const match = path.match(entry.regex);
      if (!match) {
        continue;
      }
      const params = {};
      entry.names.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1]);
      });
      try {
        const user = signed_out_paths.includes(path) ? null : whoIs(settings_init.headers);
        const [status, response_body, content_type] = entry.handler({
          user,
          body,
          params,
          query,
          headers: settings_init.headers || {},
        });
        return answer(status, response_body, content_type);
      } catch (error) {
        if (error && error.name === 'ApiError') {
          const error_body = { code: error.code, message: error.message };
          if (error.raw_details) {
            error_body.details = error.raw_details;
          }
          return answer(error.status || 400, { error: error_body });
        }
        throw error;
      }
    }
    return answer(404, {
      error: { code: 'NOT_FOUND', message: 'No route ' + method + ' ' + path },
    });
  }
  fakeFetch.offline = false;
  fakeFetch.calls = [];
  fakeFetch.failNext = (path, status, code, method) =>
    queued_failures.push({
      path: path instanceof RegExp ? path : new RegExp(path),
      status,
      code,
      method,
    });

  // what Stripe's webhooks do on the real server: move a bank payment to processing, succeeded, failed, or
  // returned (failure_reason on failed or returned)
  function setPaymentStatus(payment_id, status, failure_reason) {
    Object.keys(state.ledgers).forEach((owner_id) => {
      state.ledgers[owner_id] = state.ledgers[owner_id].map((ledger) => ({
        ...ledger,
        payments: ledger.payments.map((payment) =>
          payment.id === payment_id
            ? { ...payment, status: status, failure_reason: failure_reason || '' }
            : payment,
        ),
      }));
    });
  }

  return {
    state,
    counts,
    setPaymentStatus,
    fetch: fakeFetch,
    issueSession: (user_id) => issueSession(state.users[user_id]),
    expireAccessTokens: () => access_tokens.forEach((entry) => (entry.expires = 0)),
    revokeRefreshTokens: () => refresh_tokens.forEach((entry) => (entry.used = true)),
    callsTo: (method, pattern) =>
      fakeFetch.calls.filter(
        (call) =>
          call.method === method &&
          (pattern instanceof RegExp ? pattern.test(call.path) : call.path === pattern),
      ),
  };
}

// ----- installing it for a test -----

let saved_fetch = null;
let saved_url;
let installed = false;

export function installFakeApi(seed, options) {
  if (!installed) {
    saved_fetch = global.fetch;
    saved_url = process.env.EXPO_PUBLIC_API_BASE_URL;
    installed = true;
  }
  process.env.EXPO_PUBLIC_API_BASE_URL = test_api_url;
  const server = createFakeApi(seed, options);
  global.fetch = server.fetch;
  return server;
}

export function uninstallFakeApi() {
  if (!installed) {
    return;
  }
  global.fetch = saved_fetch;
  if (saved_url === undefined) {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
  } else {
    process.env.EXPO_PUBLIC_API_BASE_URL = saved_url;
  }
  installed = false;
}

// the seeded server, with today fixed when a test passes one so the ledger numbers are the same every run
export function seededApi(now, options) {
  return installFakeApi(buildApiSeed(now || new Date()), options);
}

// saves a signed-in session for a seeded user on the "phone", so the next App render opens signed in
// like a relaunch, and gives back the session
export async function signInAs(server, user_id, overrides) {
  const issued = server.issueSession(user_id);
  const session = {
    accessToken: issued.tokens.accessToken,
    refreshToken: issued.tokens.refreshToken,
    expiresAt: Date.parse(issued.tokens.accessTokenExpiresAt),
    refreshExpiresAt: Date.parse(issued.tokens.refreshTokenExpiresAt),
    user: { ...issued.user, role: issued.user.role === 'tenant' ? 'tenant' : 'owner' },
    ...(overrides || {}),
  };
  await AsyncStorage.setItem(test_session_key, JSON.stringify(session));
  return { session, email: issued.user.email };
}
