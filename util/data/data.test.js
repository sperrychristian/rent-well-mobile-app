import * as workOrders from './workOrders';
import * as messages from './messages';
import * as expenses from './expenses';
import * as tenants from './tenants';
import * as leases from './leases';
import * as ledger from './ledger';
import * as reminders from './reminders';
import * as reports from './reports';
import { savePaymentInstructions } from './properties';
import { setAuthToken, clearAuthToken } from '../authToken';

// every util/data module against a recording fetch: the method, the path, the body it sends, and what it
// hands back from the API's answer (the shapes in API.md)

const base = 'https://api.rent-well.test';
const saved_fetch = global.fetch;
let calls = [];
let next_answer = {};

function answer(status, body) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => text,
  };
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = base;
  setAuthToken('token-1', Date.now() + 10 * 60 * 1000);
  calls = [];
  next_answer = {};
  global.fetch = jest.fn(async (url, init) => {
    const parsed = new URL(url);
    calls.push({
      method: init.method,
      path: parsed.pathname,
      query: Object.fromEntries(parsed.searchParams.entries()),
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    const reply = typeof next_answer === 'function' ? next_answer(parsed) : next_answer;
    return answer(reply === null ? 204 : 200, reply === null ? undefined : reply);
  });
});

afterAll(() => {
  global.fetch = saved_fetch;
  clearAuthToken();
});

function last() {
  return calls[calls.length - 1];
}

describe('work orders', () => {
  test('the list follows the cursor to the end and asks for 100 at a time', async () => {
    next_answer = (url) =>
      url.searchParams.get('cursor')
        ? { workOrders: [{ id: 'b' }], nextCursor: null }
        : { workOrders: [{ id: 'a' }], nextCursor: 'a' };
    const all = await workOrders.getAllWorkOrders({ status: ['Open', 'In Progress'] });
    expect(all.map((order) => order.id)).toEqual(['a', 'b']);
    expect(calls[0]).toMatchObject({
      method: 'GET',
      path: '/work-orders',
      query: { status: 'Open,In Progress', limit: '100' },
    });
    expect(calls[1].query.cursor).toBe('a');
  });

  test('a tenant request leaves out what the tenancy fills in', async () => {
    next_answer = { workOrder: { id: 'wo' } };
    expect(
      await workOrders.createTenantWorkOrder({
        title: 'Leak',
        description: 'Drips',
        priority: 'Normal',
        tenancy_id: 't1',
        photo_keys: ['k1'],
      }),
    ).toEqual({ id: 'wo' });
    expect(last()).toEqual({
      method: 'POST',
      path: '/work-orders',
      query: {},
      body: {
        title: 'Leak',
        description: 'Drips',
        priority: 'Normal',
        tenancyId: 't1',
        photoKeys: ['k1'],
      },
    });
  });

  test('an owner order sends the property, unit, tenant, contractor, and a number estimate', async () => {
    next_answer = { workOrder: { id: 'wo' } };
    await workOrders.createOwnerWorkOrder({
      property_id: 'p1',
      title: 'Gutters',
      description: '',
      priority: 'Low',
      unit_label: '2B',
      tenant_user_id: 'u1',
      contractor: 'Ace',
      estimate: '150',
    });
    expect(last().body).toEqual({
      propertyId: 'p1',
      title: 'Gutters',
      description: '',
      priority: 'Low',
      unitLabel: '2B',
      tenantUserId: 'u1',
      contractor: 'Ace',
      estimate: 150,
    });
  });

  test('each PATCH sends only its own fields in the server names', async () => {
    next_answer = { workOrder: { id: 'wo' } };
    await workOrders.updateWorkOrderStatus('wo', 'Resolved');
    expect(last()).toMatchObject({
      method: 'PATCH',
      path: '/work-orders/wo',
      body: { status: 'Resolved' },
    });
    await workOrders.updateWorkOrderNotes('wo', 'Thursday');
    expect(last().body).toEqual({ ownerNotes: 'Thursday' });
    await workOrders.updateWorkOrderContractor('wo', 'Ace', '');
    expect(last().body).toEqual({ contractor: 'Ace', estimate: null });
    await workOrders.updateWorkOrderFields('wo', { title: 'x', priority: 'Low', estimate: '9.5' });
    expect(last().body).toEqual({ priority: 'Low', estimate: 9.5 });
    await workOrders.addWorkOrderPhotos('wo', ['k1']);
    expect(last().body).toEqual({ addPhotoKeys: ['k1'] });
  });

  test('delete says it is not supported and sends nothing', async () => {
    await expect(workOrders.deleteWorkOrder('wo')).rejects.toMatchObject({ code: 'NOT_SUPPORTED' });
    expect(calls).toHaveLength(0);
  });
});

describe('messages', () => {
  test('list, a page with a cursor, send with a photo key, and read', async () => {
    next_answer = { conversations: [{ id: 'c1' }] };
    expect(await messages.getConversations('ignored')).toEqual([{ id: 'c1' }]);
    next_answer = { messages: [{ id: 'm1' }], nextCursor: 'm1' };
    expect(await messages.getMessages('c1', 'm0')).toEqual({
      messages: [{ id: 'm1' }],
      next_cursor: 'm1',
    });
    expect(last()).toMatchObject({
      path: '/conversations/c1/messages',
      query: { limit: '30', cursor: 'm0' },
    });
    next_answer = { message: { id: 'm2' } };
    expect(await messages.sendMessage('c1', 'me', 'Hi', null, 'attachments/u/k.jpg')).toEqual({
      id: 'm2',
    });
    expect(last().body).toEqual({ body: 'Hi', attachmentKey: 'attachments/u/k.jpg' });
    next_answer = { lastReadAt: 'now' };
    await messages.markConversationRead('c1');
    expect(last()).toMatchObject({ method: 'POST', path: '/conversations/c1/read' });
  });
});

describe('expenses', () => {
  test('a page, create, update, delete, and import', async () => {
    next_answer = { expenses: [{ id: 'e1' }], totals: { count: 1 }, nextCursor: null };
    expect(await expenses.getExpenses({ limit: 100, cursor: null })).toEqual({
      expenses: [{ id: 'e1' }],
      totals: { count: 1 },
      nextCursor: null,
    });
    expect(last().query).toEqual({ limit: '100' });
    next_answer = { expense: { id: 'e2' } };
    expect(await expenses.createExpense({ amountCents: 100 })).toEqual({ id: 'e2' });
    await expenses.updateExpense('e2', { vendor: 'Ace' });
    expect(last()).toMatchObject({
      method: 'PATCH',
      path: '/expenses/e2',
      body: { vendor: 'Ace' },
    });
    next_answer = null;
    await expenses.deleteExpense('e2');
    expect(last()).toMatchObject({ method: 'DELETE', path: '/expenses/e2' });
    next_answer = { results: [{ index: 0, status: 'created' }] };
    expect((await expenses.importExpenses([{ clientId: 'x' }])).results).toHaveLength(1);
    expect(last().body).toEqual({ expenses: [{ clientId: 'x' }] });
  });
});

describe('tenants, properties, invites, tenancies', () => {
  test('the bundle loads three lists at once', async () => {
    next_answer = (url) =>
      ({
        '/tenants': { tenants: [{ id: 't' }] },
        '/properties': { properties: [{ id: 'p' }] },
        '/invites': { invites: [{ id: 'i' }] },
      })[url.pathname];
    expect(await tenants.getTenantData()).toEqual({
      tenants: [{ id: 't' }],
      properties: [{ id: 'p' }],
      invites: [{ id: 'i' }],
    });
  });

  test('every action uses its route and leaves out empty optional fields', async () => {
    next_answer = { property: { id: 'p' }, invite: { id: 'i' }, tenancy: { id: 't' } };
    await tenants.createProperty('Maple', '');
    expect(last()).toMatchObject({ path: '/properties', body: { name: 'Maple', address: '' } });
    await tenants.createInvite({ property_id: 'p', tenant_name: 'Dana', unit_label: '' });
    expect(last().body).toEqual({ propertyId: 'p', tenantName: 'Dana' });
    await tenants.assignTenancy('u', 'p', '');
    expect(last()).toMatchObject({
      path: '/tenancies',
      body: { tenantUserId: 'u', propertyId: 'p' },
    });
    next_answer = { tenancy: { id: 't2' }, endedTenancy: { id: 't' } };
    expect(await tenants.moveTenancy('t', { property_id: 'p2', ended_at: '2026-11-01' })).toEqual({
      tenancy: { id: 't2' },
      ended_tenancy: { id: 't' },
    });
    expect(last().body).toEqual({ propertyId: 'p2', endedAt: '2026-11-01' });
    next_answer = { tenancy: { id: 't' } };
    await tenants.endTenancy('t', { move_out_note: 'Keys back' });
    expect(last()).toMatchObject({ path: '/tenancies/t/end', body: { moveOutNote: 'Keys back' } });
    next_answer = { invite: { id: 'i2' }, revokedInvite: { id: 'i' } };
    expect(await tenants.resendInvite('i')).toEqual({
      invite: { id: 'i2' },
      revoked_invite: { id: 'i' },
    });
    next_answer = { property: { id: 'p' } };
    await savePaymentInstructions('p', '');
    expect(last()).toMatchObject({
      method: 'PATCH',
      path: '/properties/p',
      body: { paymentInstructions: '' },
    });
  });
});

describe('leases, ledger, reminders, reports', () => {
  test('leases', async () => {
    next_answer = { lease: { leaseTerm: 'fixed' }, events: [{ id: 'e' }] };
    expect(await leases.getLease('t')).toEqual({
      lease: { leaseTerm: 'fixed' },
      events: [{ id: 'e' }],
    });
    await leases.putLease('t', { leaseTerm: 'month_to_month' });
    expect(last()).toMatchObject({ method: 'PUT', path: '/tenancies/t/lease' });
    await leases.renewLease('t', { newEndOn: '2027-11-01' });
    expect(last()).toMatchObject({
      path: '/tenancies/t/lease/renew',
      body: { newEndOn: '2027-11-01' },
    });
  });

  test('ledger routes', async () => {
    next_answer = { ledger: { tenancy: { id: 't' } }, ledgers: [], summary: { month: '2026-11' } };
    await ledger.getTenancyLedger('t');
    expect(last().path).toBe('/tenancies/t/ledger');
    await ledger.getMyLedgers();
    expect(last().path).toBe('/me/ledger');
    await ledger.getLedgerSummary('2026-11');
    expect(last()).toMatchObject({ path: '/ledger/summary', query: { month: '2026-11' } });
    next_answer = { payment: { id: 'p' }, charge: { id: 'c' }, schedule: { id: 's' } };
    await ledger.createPayment('t', { amountCents: 100 });
    expect(last().path).toBe('/tenancies/t/payments');
    await ledger.claimPayment({ tenancyId: 't', amountCents: 100 });
    expect(last().path).toBe('/me/payments');
    await ledger.rejectPayment('p', 'No match');
    expect(last()).toMatchObject({ path: '/payments/p/reject', body: { reason: 'No match' } });
    await ledger.voidCharge('c', 'Mistake');
    expect(last()).toMatchObject({ path: '/charges/c/void', body: { reason: 'Mistake' } });
    await ledger.setRentSchedule('t', { amountCents: 100 });
    expect(last()).toMatchObject({ method: 'PUT', path: '/tenancies/t/rent-schedule' });
  });

  test('reminders and reports', async () => {
    next_answer = {
      preview: { kind: 'friendly' },
      reminders: [{ id: 'r' }],
      report: { year: 2026 },
    };
    expect(await reminders.getReminderPreview('t', 'friendly')).toEqual({ kind: 'friendly' });
    expect(last()).toMatchObject({
      path: '/tenancies/t/reminders/preview',
      query: { kind: 'friendly' },
    });
    await reminders.sendReminder('t', 'friendly', 'Hi');
    expect(last().body).toEqual({ kind: 'friendly', message: 'Hi' });
    expect(await reminders.getReminderLog('t')).toEqual([{ id: 'r' }]);
    expect(await reports.getProfitReport(2026, 'p')).toEqual({ year: 2026 });
    expect(last()).toMatchObject({
      path: '/reports/profit',
      query: { year: '2026', propertyId: 'p' },
    });
    next_answer = 'Year,Net\n2026,100\n';
    expect(await reports.getTaxSummaryCsv(2026)).toBe('Year,Net\n2026,100\n');
    expect(last().query).toEqual({ year: '2026', format: 'csv' });
  });
});
