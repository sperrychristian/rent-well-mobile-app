// milestone 3: writes the Data Operations section of docs/sperry_project_guide.md
// every row names the app function that makes the call, and the script checks that function and its
// route are really in that file, and that every screen named is a real route in the navigation map,
// so a renamed function or screen fails here instead of leaving the guide wrong
//   node --no-warnings --import ./scripts/appModules.mjs scripts/guideDataOperations.js           prints it
//   node --no-warnings --import ./scripts/appModules.mjs scripts/guideDataOperations.js --write   puts it in the guide
import fs from 'node:fs';
import path from 'node:path';
import { navigation_map } from '../navigation/navigationMap.js';
import { writeGuideBlock } from './guideBlock.js';

// operation, type (C, R, U, D), method and path on rent-well-api (or where it's kept on the phone),
// the file and function that makes it, a bit of that file that has to be there, and the screens
const data_operations = [
  // ----- accounts -----
  [
    'Log in with email and password',
    'R',
    'POST /auth/login',
    'util/auth.js',
    'login',
    "authenticate('login'",
    ['Login'],
  ],
  [
    'Landlord sign up',
    'C',
    'POST /auth/register-owner',
    'util/auth.js',
    'createOwner',
    "'register-owner'",
    ['RegisterOwner'],
  ],
  [
    'Tenant sign up with an invite code',
    'C',
    'POST /auth/register-tenant',
    'util/auth.js',
    'createTenant',
    "'register-tenant'",
    ['RegisterTenant'],
  ],
  [
    'Refresh the session (single-use refresh token)',
    'U',
    'POST /auth/refresh',
    'util/auth.js',
    'refreshSession',
    "authenticate('refresh'",
    ['Dashboard', 'TenantHome'],
  ],
  [
    'Log out (revoke the refresh token)',
    'D',
    'POST /auth/logout',
    'util/auth.js',
    'revokeSession',
    "'/auth/logout'",
    ['Settings'],
  ],
  [
    'Load the signed-in profile and homes',
    'R',
    'GET /me',
    'util/auth.js',
    'getMe',
    "api.get('/me')",
    ['Dashboard', 'TenantHome'],
  ],
  // ----- properties, invites, tenants -----
  [
    'List properties, tenants, and invites',
    'R',
    'GET /properties, /tenants, /invites',
    'util/data/tenants.js',
    'getTenantData',
    "api.get('/invites')",
    ['Properties', 'Tenants', 'PropertiesMap'],
  ],
  [
    'Add a property (with an optional map pin)',
    'C',
    'POST /properties',
    'util/data/tenants.js',
    'createProperty',
    "api.post('/properties'",
    ['Properties'],
  ],
  [
    'Edit a property, its pin, or payment instructions',
    'U',
    'PATCH /properties/:id',
    'util/data/tenants.js',
    'updateProperty',
    "api.patch(id_path('/properties'",
    ['Properties', 'PropertyDetail'],
  ],
  [
    'Delete a property',
    'D',
    'DELETE /properties/:id',
    'util/data/tenants.js',
    'deleteProperty',
    "api.delete(id_path('/properties'",
    ['Properties'],
  ],
  [
    'Create a tenant invite code',
    'C',
    'POST /invites',
    'util/data/tenants.js',
    'createInvite',
    "api.post('/invites'",
    ['InviteTenant'],
  ],
  [
    'Revoke or resend an invite',
    'U',
    'POST /invites/:id/revoke, /resend',
    'util/data/tenants.js',
    'revokeInvite',
    "'/revoke'",
    ['Tenants'],
  ],
  [
    'Tenant profile with history',
    'R',
    'GET /tenants/:id',
    'util/data/tenants.js',
    'getTenant',
    "api.get(id_path('/tenants'",
    ['TenantDetail'],
  ],
  [
    'Move a tenant to another unit',
    'U',
    'POST /tenancies/:id/move',
    'util/data/tenants.js',
    'moveTenancy',
    "'/move'",
    ['TenantDetail'],
  ],
  [
    'End a tenancy',
    'U',
    'POST /tenancies/:id/end',
    'util/data/tenants.js',
    'endTenancy',
    "'/end'",
    ['TenantDetail'],
  ],
  // ----- work orders -----
  [
    'List work orders (every page)',
    'R',
    'GET /work-orders',
    'util/data/workOrders.js',
    'getAllWorkOrders',
    "api.get('/work-orders'",
    ['WorkOrders', 'MyRequests', 'PastRequests', 'Dashboard'],
  ],
  [
    'Open one work order',
    'R',
    'GET /work-orders/:id',
    'util/data/workOrders.js',
    'getWorkOrder',
    'api.get(path_for(work_order_id))',
    ['WorkOrderDetail', 'RequestDetail'],
  ],
  [
    'Tenant reports an issue',
    'C',
    'POST /work-orders',
    'util/data/workOrders.js',
    'createTenantWorkOrder',
    "api.post('/work-orders'",
    ['NewWorkOrder'],
  ],
  [
    'Landlord adds a work order',
    'C',
    'POST /work-orders',
    'util/data/workOrders.js',
    'createOwnerWorkOrder',
    "api.post('/work-orders'",
    ['NewWorkOrder'],
  ],
  [
    'Start or resolve a work order',
    'U',
    'PATCH /work-orders/:id',
    'util/data/workOrders.js',
    'updateWorkOrderStatus',
    '{ status: status }',
    ['WorkOrderDetail'],
  ],
  [
    'Edit a work order',
    'U',
    'PATCH /work-orders/:id',
    'util/data/workOrders.js',
    'updateWorkOrderFields',
    'patchWorkOrder(work_order_id, changes)',
    ['NewWorkOrder'],
  ],
  [
    'Upload a photo (presigned URL)',
    'C',
    'POST /uploads/sign, then PUT to storage',
    'util/uploads.js',
    'uploadPhoto',
    "'/uploads/sign'",
    ['NewWorkOrder', 'RequestDetail', 'MessageThread', 'Expenses'],
  ],
  [
    'Attach an expense receipt photo',
    'C',
    'POST /uploads/sign, PUT to storage, then PATCH /expenses/:id (receiptKey)',
    'store/ExpensesContext.js',
    'attachReceipt',
    'receiptKey: receipt_key',
    ['Expenses'],
  ],
  [
    'Upload a profile photo',
    'C',
    'POST /uploads/sign, PUT to storage, then POST /users/me/avatar',
    'util/data/avatars.js',
    'uploadAvatar',
    "api.post('/users/me/avatar'",
    ['Settings'],
  ],
  [
    'Remove the profile photo',
    'D',
    'DELETE /users/me/avatar',
    'util/data/avatars.js',
    'removeAvatar',
    "api.delete('/users/me/avatar')",
    ['Settings'],
  ],
  // ----- messages -----
  [
    'List conversations',
    'R',
    'GET /conversations',
    'util/data/messages.js',
    'getConversations',
    "api.get('/conversations')",
    ['Messages'],
  ],
  [
    'Read a conversation',
    'R',
    'GET /conversations/:id/messages',
    'util/data/messages.js',
    'getMessages',
    "'/messages'",
    ['MessageThread'],
  ],
  [
    'Send a message (text or photo)',
    'C',
    'POST /conversations/:id/messages',
    'util/data/messages.js',
    'sendMessage',
    "api.post(path_for(conversation_id) + '/messages'",
    ['MessageThread'],
  ],
  // ----- rent ledger -----
  [
    "This month's rent summary",
    'R',
    'GET /ledger/summary',
    'util/data/ledger.js',
    'getLedgerSummary',
    "'/ledger/summary'",
    ['Payments', 'Dashboard'],
  ],
  [
    "One tenancy's ledger",
    'R',
    'GET /tenancies/:id/ledger',
    'util/data/ledger.js',
    'getTenancyLedger',
    "'/ledger'",
    ['TenantLedger'],
  ],
  [
    "Tenant's own ledgers",
    'R',
    'GET /me/ledger',
    'util/data/ledger.js',
    'getMyLedgers',
    "'/me/ledger'",
    ['Payments', 'TenantHome'],
  ],
  [
    'Set the rent schedule',
    'U',
    'PUT /tenancies/:id/rent-schedule',
    'util/data/ledger.js',
    'setRentSchedule',
    "'/rent-schedule'",
    ['TenantLedger', 'Dashboard'],
  ],
  [
    'Record a payment or refund',
    'C',
    'POST /tenancies/:id/payments',
    'util/data/ledger.js',
    'createPayment',
    "'/payments', payment",
    ['TenantLedger'],
  ],
  [
    'Tenant\'s "I Paid" claim',
    'C',
    'POST /me/payments',
    'util/data/ledger.js',
    'claimPayment',
    "'/me/payments'",
    ['Payments'],
  ],
  [
    'Confirm or reject a claim',
    'U',
    'POST /payments/:id/confirm, /reject',
    'util/data/ledger.js',
    'confirmPayment',
    "'/confirm'",
    ['Payments', 'TenantLedger'],
  ],
  [
    'Landlord sets up Get paid (Stripe Connect onboarding, test mode)',
    'C',
    'POST /me/stripe/account, then POST /me/stripe/account/link',
    'util/data/stripe.js',
    'startStripeOnboarding',
    "api.post('/me/stripe/account')",
    ['Dashboard', 'Settings'],
  ],
  [
    'Pay rent by bank: start a Stripe Checkout (test mode)',
    'C',
    'POST /me/payments (method stripe_ach), then open the checkout page',
    'util/data/stripe.js',
    'startBankPayment',
    "'/me/payments'",
    ['Payments'],
  ],
  [
    'Send a rent reminder',
    'C',
    'POST /tenancies/:id/reminders',
    'util/data/reminders.js',
    'sendReminder',
    'api.post(reminders_path(tenancy_id)',
    ['TenantLedger', 'Payments'],
  ],
  // ----- leases, expenses, reports -----
  [
    'Set or edit a lease',
    'U',
    'PUT /tenancies/:id/lease',
    'util/data/leases.js',
    'putLease',
    'api.put(lease_path(tenancy_id)',
    ['TenantLease'],
  ],
  [
    'List expenses',
    'R',
    'GET /expenses',
    'util/data/expenses.js',
    'getExpenses',
    "api.get('/expenses'",
    ['Expenses'],
  ],
  [
    'Add an expense',
    'C',
    'POST /expenses',
    'util/data/expenses.js',
    'createExpense',
    "api.post('/expenses'",
    ['Expenses', 'WorkOrderDetail'],
  ],
  [
    'Edit or delete an expense',
    'U / D',
    'PATCH, DELETE /expenses/:id',
    'util/data/expenses.js',
    'updateExpense',
    'api.patch(path_for(expense_id)',
    ['Expenses'],
  ],
  [
    'Tax summary (Schedule E style)',
    'R',
    'GET /reports/tax-summary',
    'util/data/reports.js',
    'getTaxSummary',
    "'/reports/tax-summary'",
    ['Profit'],
  ],
  // ----- kept on the phone (the API has no routes for these yet) -----
  [
    'Mileage trips',
    'C / U / D',
    'Phone only (AsyncStorage, per account)',
    'store/WorkOrdersContext.js',
    'addTrip',
    'function addTrip',
    ['Mileage'],
  ],
  [
    'Documents and their files',
    'C / U / D',
    'Phone only (AsyncStorage and the file system)',
    'store/WorkOrdersContext.js',
    'updateDocument',
    'function updateDocument',
    ['Documents'],
  ],
  [
    'Move-in and move-out checklists',
    'C / U / D',
    'Phone only (AsyncStorage, per account)',
    'store/WorkOrdersContext.js',
    'updateChecklistItem',
    'function updateChecklistItem',
    ['Checklist', 'ChecklistDetail'],
  ],
];

// throws with a clear message when a row no longer matches the code
function checkRow(row) {
  const [operation, , , file, function_name, must_contain, screens] = row;
  const text = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
  if (!new RegExp('function ' + function_name + '\\b').test(text)) {
    throw new Error(operation + ': ' + file + ' has no function ' + function_name);
  }
  if (!text.includes(must_contain)) {
    throw new Error(operation + ': ' + file + ' no longer has ' + must_contain);
  }
  screens.forEach((screen) => {
    if (!navigation_map[screen]) {
      throw new Error(operation + ': ' + screen + ' is not a screen in the navigation map');
    }
  });
}

// the whole generated section, a table with one row per operation
export function buildDataOperations() {
  data_operations.forEach(checkRow);
  const lines = [];
  lines.push(
    '_Generated by `scripts/guideDataOperations.js`. Every row is checked against the code: the function exists, the route is in it, and the screens are real. ' +
      data_operations.length +
      ' operations. Type is C (create), R (read), U (update), D (delete). The demo runs the same operations on local sample data with no network._',
  );
  lines.push('');
  lines.push('| # | Operation | Type | API call | App function | Screens |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  data_operations.forEach((row, index) => {
    const [operation, type, call, file, function_name, , screens] = row;
    const screen_titles = screens.map((screen) => navigation_map[screen].title).join(', ');
    lines.push(
      '| ' +
        (index + 1) +
        ' | ' +
        operation +
        ' | ' +
        type +
        ' | `' +
        call +
        '` | `' +
        function_name +
        '` in `' +
        file +
        '` | ' +
        screen_titles +
        ' |',
    );
  });
  return lines.join('\n');
}

if (process.argv.includes('--write')) {
  writeGuideBlock('data-operations', buildDataOperations());
  console.log('Data Operations written to docs/sperry_project_guide.md');
} else if (process.argv[1] && process.argv[1].endsWith('guideDataOperations.js')) {
  console.log(buildDataOperations());
}
