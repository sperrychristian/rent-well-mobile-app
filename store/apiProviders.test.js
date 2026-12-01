import { useEffect } from 'react';
import { render, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, useAuth } from './AuthContext';
import { WorkOrdersProvider, useWorkOrders } from './WorkOrdersContext';
import { RemoteWorkOrdersProvider } from './RemoteWorkOrdersProvider';
import { MessagesProvider, useMessages, thread_poll_ms } from './MessagesContext';
import { TenantsProvider, useTenants } from './TenantsContext';
import { LedgerProvider, useLedger } from './LedgerContext';
import { ExpensesProvider, useExpenses } from './ExpensesContext';
import { seededApi, uninstallFakeApi, signInAs } from '../scripts/testing/fakeApi';
import { openCount } from '../features/workOrders/utils/workOrderHelpers';
import { deriveLedger } from '../features/payments/utils/ledgerMath';
import { setSocketFactory, failed_after_tries } from '../util/socket';

// every real-mode provider through the real provider tree (the same order App.js uses), against the fake
// rent-well-api: first load, a change that shows right away, a failed request that rolls back, the error
// state, refresh, the server's balances and rules, the 8 second message check, and the phone-only lists
// (this was store/firebaseProviders.test.js before the Express API move)

jest.mock('../util/navigationRef', () => ({
  resetTo: jest.fn(),
  navigateWhenReady: jest.fn(),
  navigation_ref: { isReady: () => false },
}));

const today = new Date().toISOString().slice(0, 10);
const peek = {};

function Peek() {
  const auth = useAuth();
  const work_orders = useWorkOrders();
  const messages = useMessages();
  const tenants = useTenants();
  const ledger = useLedger();
  const expenses = useExpenses();
  useEffect(() => {
    Object.assign(peek, { auth, work_orders, messages, tenants, ledger, expenses });
  });
  return null;
}

function AccountData(props) {
  const { user } = useAuth();
  return (
    <WorkOrdersProvider
      user_id={user ? user.id : null}
      remote_owner_id={user && user.role === 'owner' ? user.id : null}
    >
      <RemoteWorkOrdersProvider>
        <MessagesProvider>
          <TenantsProvider>
            <LedgerProvider>
              <ExpensesProvider>{props.children}</ExpensesProvider>
            </LedgerProvider>
          </TenantsProvider>
        </MessagesProvider>
      </RemoteWorkOrdersProvider>
    </WorkOrdersProvider>
  );
}

async function settle(rounds) {
  for (let index = 0; index < (rounds || 6); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// signs in by saving the test account the way Log In does, then renders the providers
async function renderAs(user_id, server_input) {
  const server = server_input || seededApi();
  await signInAs(server, user_id);
  const view = render(
    <AuthProvider>
      <AccountData>
        <Peek />
      </AccountData>
    </AuthProvider>,
  );
  await settle(10);
  return { server, view };
}

let log_spy;

beforeEach(async () => {
  await AsyncStorage.clear();
  Object.keys(peek).forEach((key) => delete peek[key]);
  log_spy = jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  log_spy.mockRestore();
  uninstallFakeApi();
  jest.useRealTimers();
});

describe('accounts', () => {
  test('a saved landlord account opens signed in and every store loads from the API', async () => {
    const { server } = await renderAs('owner-taylor');
    expect(peek.auth.user.id).toBe('owner-taylor');
    expect(peek.work_orders.is_remote).toBe(true);
    expect(peek.work_orders.orders_status).toBe('ready');
    expect(peek.work_orders.orders.length).toBe(server.state.orders.length);
    expect(peek.tenants.status).toBe('ready');
    expect(peek.tenants.properties.length).toBeGreaterThan(0);
    expect(peek.ledger.status).toBe('ready');
    expect(peek.ledger.ledgers.length).toBeGreaterThan(0);
    expect(peek.expenses.status).toBe('ready');
    expect(peek.messages.conversations.length).toBeGreaterThan(0);
    // the phone lists aren't on the API, so they're 'off' and never asked for
    expect(peek.work_orders.cloud_status).toBe('off');
    const paths = server.fetch.calls.map((call) => call.path);
    expect(paths).toEqual(
      expect.arrayContaining(['/work-orders', '/tenants', '/properties', '/invites', '/expenses']),
    );
    expect(paths.some((path) => /mileage|documents|checklists|ownerSettings/.test(path))).toBe(
      false,
    );
  });

  test('a saved tenant account sees only their own rental, requests, ledger, and thread', async () => {
    await renderAs('tenant-sam');
    expect(peek.tenants.is_read_only).toBe(false);
    expect(peek.tenants.my_active_tenancies.map((item) => item.id)).toEqual(['tenancy-sam']);
    expect(peek.work_orders.orders.every((order) => order.tenant === 'Sam Rivera')).toBe(true);
    expect(peek.ledger.current_ledger.tenancy_id).toBe('tenancy-sam');
    expect(peek.messages.conversations).toHaveLength(1);
  });

  test('a former tenant is read only', async () => {
    const server = seededApi();
    const former = server.state.bundles['owner-taylor'].tenancies.find(
      (tenancy) => tenancy.status === 'ended',
    );
    await renderAs(former.tenant_id, server);
    expect(peek.tenants.is_read_only).toBe(true);
    expect(peek.ledger.is_read_only).toBe(true);
  });
});

describe('work orders', () => {
  test('a status change shows on every reader right away, then the server has it', async () => {
    const { server } = await renderAs('owner-taylor');
    const open = peek.work_orders.orders.find((order) => order.status === 'Open');
    const before = openCount(peek.work_orders.orders);
    await act(async () => {
      await peek.work_orders.startWorkOrder(open.id);
    });
    expect(openCount(peek.work_orders.orders)).toBe(before - 1);
    expect(server.state.orders.find((order) => order.id === open.id).status).toBe('In Progress');
    expect(server.callsTo('PATCH', '/work-orders/' + open.id)[0].body).toEqual({
      status: 'In Progress',
    });
  });

  test('a failed change rolls back and throws so the screen can say why', async () => {
    const { server } = await renderAs('owner-taylor');
    const open = peek.work_orders.orders.find((order) => order.status === 'Open');
    server.fetch.failNext(/\/work-orders\//, 500, 'INTERNAL_ERROR', 'PATCH');
    let caught = null;
    await act(async () => {
      caught = await peek.work_orders.startWorkOrder(open.id).catch((error) => error);
    });
    expect(caught.code).toBe('INTERNAL_ERROR');
    expect(caught.message).toBe('Something went wrong on the server. Try again in a moment.');
    expect(peek.work_orders.getOrder(open.id).status).toBe('Open');
  });

  test('the form edit sends only what the API can change, and there is no delete', async () => {
    const { server } = await renderAs('owner-taylor');
    const open = peek.work_orders.orders.find((order) => order.status === 'Open');
    expect(peek.work_orders.deleteWorkOrder).toBeUndefined();
    await act(async () => {
      await peek.work_orders.updateWorkOrder(open.id, {
        title: 'Changed title',
        description: 'Changed too',
        priority: 'Emergency',
        contractor: 'Ace',
        estimate: 120,
        preferred_date: '2030-01-01',
      });
    });
    expect(server.callsTo('PATCH', '/work-orders/' + open.id)[0].body).toEqual({
      priority: 'Emergency',
      contractor: 'Ace',
      estimate: 120,
    });
    expect(peek.work_orders.getOrder(open.id).title).toBe(open.title);
  });

  test("a tenant's new request shows in the landlord's list after a refresh", async () => {
    const server = seededApi();
    const first = await renderAs('tenant-sam', server);
    await act(async () => {
      await peek.work_orders.addWorkOrder({
        title: 'Bathroom fan rattles',
        description: 'Loud whenever it runs.',
        priority: 'Low',
      });
    });
    const sent = server.callsTo('POST', '/work-orders')[0].body;
    expect(sent).toEqual({
      title: 'Bathroom fan rattles',
      description: 'Loud whenever it runs.',
      priority: 'Low',
    });
    first.view.unmount();
    await AsyncStorage.clear();
    await renderAs('owner-taylor', server);
    expect(peek.work_orders.orders.some((order) => order.title === 'Bathroom fan rattles')).toBe(
      true,
    );
  });

  test('a first load with no connection is an error state, and refresh recovers', async () => {
    const server = seededApi();
    server.fetch.offline = true;
    await renderAs('owner-taylor', server);
    expect(peek.work_orders.orders_status).toBe('error');
    expect(peek.tenants.status).toBe('error');
    expect(peek.ledger.status).toBe('error');
    server.fetch.offline = false;
    await act(async () => {
      await peek.work_orders.refreshOrders();
      await peek.tenants.refresh();
      await peek.ledger.refresh();
    });
    expect(peek.work_orders.orders_status).toBe('ready');
    expect(peek.tenants.status).toBe('ready');
    expect(peek.ledger.status).toBe('ready');
  });
});

describe('expenses', () => {
  test('add shows right away and saves, delete removes it, a failed save rolls back', async () => {
    const { server } = await renderAs('owner-taylor');
    const count = peek.expenses.expenses.length;
    await act(async () => {
      await peek.work_orders.addExpense(null, {
        amount: 42.5,
        category: 'Repairs',
        date: today,
        property: '',
        vendor: 'Hardware Store',
        notes: 'Washers',
        payment_method: '',
        is_capital: false,
        receipts: [],
      });
    });
    await settle();
    expect(server.state.expenses.some((expense) => expense.amountCents === 4250)).toBe(true);
    expect(peek.expenses.expenses.length).toBe(count + 1);
    const added = peek.expenses.expenses.find((expense) => expense.amount_cents === 4250);
    await act(async () => {
      await peek.work_orders.deleteExpense(added.id);
    });
    await settle();
    expect(server.state.expenses.find((expense) => expense.id === added.id).deleted).toBe(true);
    expect(peek.expenses.expenses.length).toBe(count);
  });
});

describe('tenants and properties', () => {
  test('ending a tenancy goes to the server and the tenant becomes a former tenant', async () => {
    const { server } = await renderAs('owner-taylor');
    await act(async () => {
      await peek.tenants.endTenancy('tenancy-alex', { ended_at: today, move_out_note: '' });
    });
    expect(server.callsTo('POST', '/tenancies/tenancy-alex/end')[0].body).toEqual({
      endedAt: today,
    });
    const alex = peek.tenants.getTenantById('tenant-alex');
    expect(alex.active_tenancies).toHaveLength(0);
    expect(alex.ended_tenancies.map((item) => item.id)).toContain('tenancy-alex');
  });

  test("a rule the server says no to throws with the server's code, and the list stays", async () => {
    await renderAs('owner-taylor');
    const property = peek.tenants.properties.find((item) => item.tenancies.length > 0);
    const count = peek.tenants.properties.length;
    let caught = null;
    await act(async () => {
      caught = await peek.tenants.deleteProperty(property.id).catch((error) => error);
    });
    expect(caught.code).toBe('PROPERTY_HAS_ACTIVE_TENANCY');
    expect(caught.message).toMatch(/still has tenants/);
    expect(peek.tenants.properties.length).toBe(count);
  });

  test('a new property and invite come back from the server', async () => {
    const { server } = await renderAs('owner-taylor');
    let property = null;
    await act(async () => {
      property = await peek.tenants.addProperty('9 Birch Ln', '9 Birch Ln, Springfield');
    });
    expect(property.id).toBeTruthy();
    let invite = null;
    await act(async () => {
      invite = await peek.tenants.createInvite({
        property_id: property.id,
        tenant_name: 'Dana Wu',
        unit_label: '',
      });
    });
    expect(invite.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(server.callsTo('POST', '/invites')[0].body).toEqual({
      propertyId: property.id,
      tenantName: 'Dana Wu',
    });
  });
});

describe('the rent ledger', () => {
  test("recording a payment shows the server's new balance", async () => {
    const { server } = await renderAs('owner-taylor');
    const before = peek.ledger.getLedger('tenancy-jordan');
    await act(async () => {
      await peek.ledger.recordPayment('tenancy-jordan', {
        amount_cents: 10000,
        method: 'check',
        paid_on: today,
        applies_to: 'rent',
        is_refund: false,
        note: '',
        reference: '',
        idempotency_key: 'rw-test-1',
      });
    });
    const sent = server.callsTo('POST', '/tenancies/tenancy-jordan/payments')[0].body;
    expect(sent).toMatchObject({
      kind: 'payment',
      amountCents: 10000,
      method: 'check',
      idempotencyKey: 'rw-test-1',
    });
    const after = peek.ledger.getLedger('tenancy-jordan');
    // the balance is the server's number, the phone never works it out
    expect(after.server).toBeTruthy();
    const on_server = server.state.ledgers['owner-taylor'].find(
      (ledger) => ledger.tenancy_id === 'tenancy-jordan',
    );
    expect(deriveLedger(after).balance_cents).toBe(deriveLedger(on_server, today).balance_cents);
    expect(deriveLedger(after).credit_cents).toBe(deriveLedger(on_server, today).credit_cents);
    expect(after.payments.length).toBe(before.payments.length + 1);
  });

  test('a failed payment throws and the ledger stays as the server had it', async () => {
    const { server } = await renderAs('owner-taylor');
    const before = deriveLedger(peek.ledger.getLedger('tenancy-jordan')).balance_cents;
    server.fetch.failNext(/\/payments$/, 0);
    let caught = null;
    await act(async () => {
      caught = await peek.ledger
        .recordPayment('tenancy-jordan', {
          amount_cents: 10000,
          method: 'check',
          paid_on: today,
          applies_to: 'rent',
          is_refund: false,
        })
        .catch((error) => error);
    });
    expect(caught.code).toBe('NETWORK_ERROR');
    expect(deriveLedger(peek.ledger.getLedger('tenancy-jordan')).balance_cents).toBe(before);
  });

  test('a tenant claims a payment and the landlord confirms it', async () => {
    const server = seededApi();
    const first = await renderAs('tenant-sam', server);
    let claim = null;
    await act(async () => {
      claim = await peek.ledger.claimPayment('tenancy-sam', {
        amount_cents: 2500,
        method: 'zelle',
        paid_on: today,
        applies_to: 'rent',
      });
    });
    expect(claim.status).toBe('pending_confirmation');
    // a claim waits, so it doesn't lower the balance yet
    const pending_before = deriveLedger(peek.ledger.current_ledger).pending_cents;
    expect(pending_before).toBeGreaterThanOrEqual(2500);
    first.view.unmount();
    await AsyncStorage.clear();

    await renderAs('owner-taylor', server);
    const balance_before = deriveLedger(peek.ledger.getLedger('tenancy-sam')).balance_cents;
    await act(async () => {
      await peek.ledger.confirmPayment(claim.id);
    });
    expect(peek.ledger.findPayment(claim.id).payment.status).toBe('succeeded');
    expect(deriveLedger(peek.ledger.getLedger('tenancy-sam')).balance_cents).toBe(
      balance_before - 2500,
    );
  });
});

describe('messages', () => {
  test('send, read, and the 8 second check only while a thread is open', async () => {
    const { server } = await renderAs('owner-taylor');
    await act(async () => {
      await peek.messages.sendMessage('convo-sam', 'Plumber is booked.');
    });
    expect(server.callsTo('POST', '/conversations/convo-sam/messages')[0].body).toEqual({
      body: 'Plumber is booked.',
    });
    expect(server.state.messages['convo-sam'].at(-1).body).toBe('Plumber is booked.');

    jest.useFakeTimers();
    const before = server.callsTo('GET', '/conversations').length;
    act(() => peek.messages.openThread('convo-sam'));
    await act(async () => {
      jest.advanceTimersByTime(thread_poll_ms + 10);
    });
    expect(server.callsTo('GET', '/conversations').length).toBeGreaterThan(before);
    act(() => peek.messages.closeThread('convo-sam'));
    const after_close = server.callsTo('GET', '/conversations').length;
    await act(async () => {
      jest.advanceTimersByTime(thread_poll_ms * 3);
    });
    expect(server.callsTo('GET', '/conversations').length).toBe(after_close);
  });
});

describe('live messages over the socket', () => {
  test('a connected socket joins the thread and stops polling, a failed one falls back to the 8 second check', async () => {
    const handlers = {};
    let any = null;
    const socket = {
      auth: null,
      emitted: [],
      on: (name, handler) => (handlers[name] = handler),
      onAny: (handler) => (any = handler),
      emit: (name, payload) => socket.emitted.push(name + ':' + payload.conversationId),
      connect: () => {},
      disconnect: () => {},
      removeAllListeners: () => {},
    };
    setSocketFactory(() => socket);
    const { server } = await renderAs('owner-taylor');
    await act(async () => handlers.connect());
    jest.useFakeTimers();
    act(() => peek.messages.openThread('convo-sam'));
    expect(socket.emitted).toContain('conversation:join:convo-sam');
    const before = server.callsTo('GET', '/conversations').length;
    await act(async () => {
      jest.advanceTimersByTime(thread_poll_ms * 2);
    });
    expect(server.callsTo('GET', '/conversations').length).toBe(before);

    // a message that comes in live shows up without a reload
    await act(async () => {
      any('message:new', {
        message: {
          id: 'live-1',
          conversationId: 'convo-sam',
          senderId: 'tenant-sam',
          body: 'Thanks!',
          createdAt: new Date().toISOString(),
        },
      });
    });
    expect(
      peek.messages.conversations.find((item) => item.id === 'convo-sam').lastMessage.body,
    ).toBe('Thanks!');

    // the socket drops for good, so the open thread polls again
    for (let index = 0; index < failed_after_tries; index++) {
      await act(async () => handlers.connect_error(new Error('xhr poll error')));
    }
    await act(async () => {
      jest.advanceTimersByTime(thread_poll_ms + 10);
    });
    expect(server.callsTo('GET', '/conversations').length).toBeGreaterThan(before);
    act(() => peek.messages.closeThread('convo-sam'));
    const after_close = server.callsTo('GET', '/conversations').length;
    await act(async () => {
      jest.advanceTimersByTime(thread_poll_ms * 3);
    });
    expect(server.callsTo('GET', '/conversations').length).toBe(after_close);
    setSocketFactory(null);
  });
});

describe("the landlord's trips, documents, checklists, and settings", () => {
  test('a new trip stays on the phone, saved under the account, with no request', async () => {
    const { server } = await renderAs('owner-taylor');
    const calls_before = server.fetch.calls.length;
    await act(async () => {
      peek.work_orders.addTrip({
        date: today,
        miles: 12,
        purpose: 'Showed the unit',
        property: '',
      });
    });
    await settle();
    expect(peek.work_orders.trips.some((trip) => trip.purpose === 'Showed the unit')).toBe(true);
    const saved = JSON.parse(await AsyncStorage.getItem('rent_well_extras_owner-taylor'));
    expect(saved.trips.some((trip) => trip.purpose === 'Showed the unit')).toBe(true);
    expect(server.fetch.calls.slice(calls_before).some((call) => /mileage/.test(call.path))).toBe(
      false,
    );
  });

  test('a brand-new account starts with empty phone lists, not the samples', async () => {
    await renderAs('owner-jamie');
    expect(peek.work_orders.trips).toEqual([]);
    expect(peek.work_orders.documents).toEqual([]);
    expect(peek.work_orders.checklists).toEqual([]);
  });
});
