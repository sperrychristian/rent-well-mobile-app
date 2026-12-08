import { useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RemoteExpensesContext } from './remoteExpensesContext';
import { useAuth } from './AuthContext';
import { useWorkOrders, useLocalWorkOrders } from './WorkOrdersContext';
import { useTenants } from './TenantsContext';
import {
  getExpenses,
  createExpense,
  updateExpense as updateExpenseRequest,
  deleteExpense as deleteExpenseRequest,
  importExpenses,
} from '../util/data/expenses';
import { legacyExpensesFor } from '../features/workOrders/utils/workOrderHelpers';
import {
  fromApiExpense,
  toApiExpense,
  toImportItem,
  findPropertyId,
  legacyExpenses,
  inBatches,
  server_categories,
  server_payment_methods,
} from '../features/expenses/utils/expenseApi';
import { expense_categories, payment_methods } from '../data/expenseOptions';
import { receiptPlan } from '../features/expenses/utils/expenseReceipts';
import { uploadPhoto } from '../util/uploads';

// expenses on the server for a real landlord, the phone's own list everywhere else (the demo, tenants, signed out)
// the screens keep calling useWorkOrders() and useExpenses() the same way in both modes

// the last list the server sent, per account, so Expenses still opens offline
function cacheKey(user_id) {
  return 'rent_well_expenses_cache_' + user_id;
}

// a real-mode landlord gets the server's expenses, everyone else keeps the phone's
export function ExpensesProvider(props) {
  const { user } = useAuth();
  const local = useLocalWorkOrders();
  const is_real_owner = !!user && !local.demo_mode && user.role === 'owner';
  if (!is_real_owner) {
    return props.children;
  }
  // a new key starts the store over for a different account
  return (
    <RemoteExpensesStore key={user.id} user={user}>
      {props.children}
    </RemoteExpensesStore>
  );
}

// the landlord's expenses from the server, cached per user, with optimistic saves
function RemoteExpensesStore(props) {
  const user_id = props.user.id;
  const local = useLocalWorkOrders();
  const { properties } = useTenants();
  const [expenses, setExpenses] = useState([]);
  const [status, setStatus] = useState('loading');
  const [from_cache, setFromCache] = useState(false);
  const [error_message, setErrorMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [importing, setImporting] = useState(null);
  const list_ref = useRef([]);

  // keeps the ref and the state in step so rollbacks see the latest list
  function keep(next) {
    list_ref.current = next;
    setExpenses(next);
  }

  // every page, newest first, then the copy for offline goes in AsyncStorage
  async function loadAll(quiet) {
    try {
      const all = [];
      let cursor = null;
      do {
        const page = await getExpenses({ limit: 100, cursor: cursor });
        all.push(...page.expenses.map(fromApiExpense));
        cursor = page.nextCursor;
      } while (cursor);
      keep(all);
      setStatus('ready');
      setFromCache(false);
      setErrorMessage('');
      AsyncStorage.setItem(cacheKey(user_id), JSON.stringify(all)).catch((error) =>
        console.log('Could not save the expenses copy', error.message),
      );
    } catch (error) {
      console.log('Could not load expenses', error.message);
      setErrorMessage(error.message);
      if (!quiet && list_ref.current.length === 0) {
        setStatus('error');
      }
    }
  }

  const latest = useRef({ loadAll });
  useEffect(() => {
    latest.current = { loadAll };
  });

  // the saved copy shows right away, then the server's list replaces it
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(cacheKey(user_id))
      .then((text) => {
        if (active && text && list_ref.current.length === 0) {
          keep(JSON.parse(text));
          setFromCache(true);
          setStatus('ready');
        }
      })
      .catch(() => {})
      .finally(() => latest.current.loadAll(false));
    return () => {
      active = false;
    };
  }, [user_id]);

  // the screens don't wait on a save, so a failed one says so here and the list goes back to how it was
  function failed(title, error) {
    console.log(title, error.message);
    Alert.alert(title, error.message);
  }

  // the property has to be one of the landlord's, or blank for a general expense
  function propertyIdOrAlert(name) {
    const property_id = findPropertyId(name, properties);
    if (property_id === undefined) {
      Alert.alert(
        'Pick one of your properties',
        '"' +
          name +
          '" isn\'t one of your properties. Pick one, or leave it blank for a general expense.',
      );
    }
    return property_id;
  }

  // puts one expense's receipts in the list, the rest of it stays the same
  function showReceipts(expense_id, receipts) {
    keep(
      list_ref.current.map((item) =>
        item.id === expense_id ? { ...item, receipts: receipts } : item,
      ),
    );
  }

  // final demo pass: the receipt photo goes up after the expense is saved, the same sign, PUT, then key steps
  // as every other photo (util/uploads.js shrinks it to a JPEG and checks its real byte length first, so an
  // empty file never goes up), then a PATCH puts the key on the expense. the expense is already safe on the
  // server, so a failed upload only loses the photo, and the alert offers Retry
  async function attachReceipt(expense_id, local_uri) {
    // what the server has now, so a failed upload can put it back (an edit keeps the old receipt)
    const before = list_ref.current.find((item) => item.id === expense_id);
    const server_receipts = before
      ? (before.receipts || []).filter((uri) => uri !== local_uri)
      : [];
    showReceipts(expense_id, [local_uri]);
    try {
      const receipt_key = await uploadPhoto({ uri: local_uri, mime_type: 'image/jpeg' });
      const saved = await updateExpenseRequest(expense_id, { receiptKey: receipt_key });
      keep(list_ref.current.map((item) => (item.id === expense_id ? fromApiExpense(saved) : item)));
      return true;
    } catch (error) {
      console.log("Couldn't upload the receipt", error.message);
      // the list shows what the server really has, so the photo that didn't go up comes off it
      showReceipts(expense_id, server_receipts);
      Alert.alert(
        "The receipt photo didn't upload",
        (error.message || 'Check your connection.') + ' The expense itself is saved.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Retry', onPress: () => attachReceipt(expense_id, local_uri) },
        ],
      );
      return false;
    }
  }

  // adds an expense right away on screen, then on the server, and rolls back if it fails
  async function addExpense(order_id, fields) {
    const property_id = propertyIdOrAlert(fields.property);
    if (property_id === undefined) {
      return false;
    }
    const temp_id = 'pending-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const shown = {
      category: 'Repairs',
      vendor: '',
      notes: '',
      receipts: [],
      is_capital: false,
      ...fields,
      id: temp_id,
      work_order_id: order_id || null,
    };
    keep([shown, ...list_ref.current]);
    try {
      // receipts are photos, they wait for Firebase Storage, so none is saved with the expense
      // final demo pass: they're back. a key already on the server goes with the expense, and a photo on the
      // phone goes up once the expense exists (attachReceipt), so the screen never waits on the upload
      const plan = receiptPlan(shown.receipts);
      const receipt_key = plan.receipt_key;
      const created = await createExpense(
        toApiExpense({ ...shown, work_order_id: order_id || null }, property_id, receipt_key),
      );
      keep(list_ref.current.map((item) => (item.id === temp_id ? fromApiExpense(created) : item)));
      if (plan.local_uri) {
        attachReceipt(created.id, plan.local_uri);
      }
      return true;
    } catch (error) {
      keep(list_ref.current.filter((item) => item.id !== temp_id));
      failed("Couldn't save the expense", error);
      return false;
    }
  }

  // edits an expense right away on screen, then on the server, and rolls back if it fails
  async function updateExpense(expense_id, changes) {
    const before = list_ref.current.find((item) => item.id === expense_id);
    if (!before) {
      return false;
    }
    const merged = { ...before, ...changes };
    const property_id = propertyIdOrAlert(merged.property);
    if (property_id === undefined) {
      return false;
    }
    keep(list_ref.current.map((item) => (item.id === expense_id ? merged : item)));
    try {
      // a new photo from the phone keeps the old key until it's up, a removed one sends null
      const plan = receiptPlan(merged.receipts);
      const receipt_key = plan.local_uri
        ? receiptPlan(before.receipts).receipt_key
        : plan.receipt_key;
      const saved = await updateExpenseRequest(
        expense_id,
        toApiExpense(merged, property_id, receipt_key),
      );
      keep(list_ref.current.map((item) => (item.id === expense_id ? fromApiExpense(saved) : item)));
      if (plan.local_uri) {
        attachReceipt(expense_id, plan.local_uri);
      }
      return true;
    } catch (error) {
      keep(list_ref.current.map((item) => (item.id === expense_id ? before : item)));
      failed("Couldn't save the change", error);
      return false;
    }
  }

  // removes an expense right away on screen, then on the server, and puts it back if it fails
  async function deleteExpense(expense_id) {
    const before = list_ref.current;
    keep(before.filter((item) => item.id !== expense_id));
    try {
      await deleteExpenseRequest(expense_id);
      return true;
    } catch (error) {
      keep(before);
      failed("Couldn't delete the expense", error);
      return false;
    }
  }

  // ----- moving the phone's old expenses up -----

  const legacy = legacyExpenses(local.expenses);

  // uploads every old phone expense (with its first receipt), 500 at a time, then clears only the ones the
  // server says it has (created or existing), so a failure never loses anything and a retry never doubles up
  async function importLegacy() {
    const items = legacyExpenses(local.expenses);
    if (items.length === 0 || importing) {
      return { imported: 0, failed: 0 };
    }
    setImporting({ done: 0, total: items.length });
    const kept_failures = [];
    let imported = 0;
    try {
      const prepared = [];
      for (const expense of items) {
        try {
          // the receipt photo stays on the phone until Firebase Storage, the expense itself goes up
          const receipt_key = null;
          prepared.push({ expense, item: toImportItem(expense, properties, receipt_key) });
        } catch (error) {
          // a receipt that won't upload keeps that expense on the phone for the next try
          kept_failures.push({ expense, message: error.message });
        }
        setImporting({ done: prepared.length + kept_failures.length, total: items.length });
      }
      for (const batch of inBatches(prepared, 500)) {
        const result = await importExpenses(batch.map((entry) => entry.item));
        result.results.forEach((row) => {
          const entry = batch[row.index];
          if (row.status === 'created' || row.status === 'existing') {
            imported++;
            local.deleteExpense(entry.expense.id);
          } else {
            kept_failures.push({
              expense: entry.expense,
              message: row.error ? row.error.message : 'Not imported',
            });
          }
        });
      }
    } catch (error) {
      setImporting(null);
      failed("Couldn't upload the expenses", error);
      return { imported: imported, failed: items.length - imported };
    }
    setImporting(null);
    await loadAll(true);
    return { imported: imported, failed: kept_failures.length, failures: kept_failures };
  }

  const property_names = properties.map((property) => property.name);

  // the useWorkOrders() value with the server's expenses in it, so every screen that reads expenses
  // (Expenses, Year-End, the Dashboard, and the work order screens' order.expenses) gets the server's list
  function withServerExpenses(base) {
    const orders = base.orders.map((order) => ({
      ...order,
      expenses: legacyExpensesFor(expenses, order.id),
    }));
    return {
      ...base,
      orders: orders,
      getOrder: (order_id) => orders.find((order) => order.id === order_id),
      expenses: expenses,
      addExpense: addExpense,
      updateExpense: updateExpense,
      deleteExpense: deleteExpense,
      // the server has no undelete, so the Expenses screen asks first instead of offering undo
      restoreExpense: () => {},
      expenses_remote: true,
    };
  }

  // a plain object every render: the provider only renders again when its own data or a context above it
  // changes, and every screen reading expenses renders again then anyway
  const value = {
    withServerExpenses: withServerExpenses,
    status: status,
    from_cache: from_cache,
    error_message: error_message,
    refreshing: refreshing,
    refresh: async () => {
      setRefreshing(true);
      await loadAll(false);
      setRefreshing(false);
    },
    // a reload with no spinner, for when a screen comes back into view
    reloadQuietly: () => loadAll(true),
    property_names: property_names,
    legacy_count: legacy.length,
    importing: importing,
    importLegacy: importLegacy,
    expenses: expenses,
  };

  return (
    <RemoteExpensesContext.Provider value={value}>{props.children}</RemoteExpensesContext.Provider>
  );
}

// the one expenses interface for both modes: the list and its actions, plus what the form offers
// (the server's 10 categories and payment methods in real mode, the phone's longer lists otherwise)
export function useExpenses() {
  const all = useWorkOrders();
  const remote = useContext(RemoteExpensesContext);
  return {
    expenses: all.expenses,
    addExpense: all.addExpense,
    updateExpense: all.updateExpense,
    deleteExpense: all.deleteExpense,
    restoreExpense: all.restoreExpense,
    is_remote: !!remote,
    status: remote ? remote.status : 'ready',
    from_cache: remote ? remote.from_cache : false,
    error_message: remote ? remote.error_message : '',
    refreshing: remote ? remote.refreshing : false,
    refresh: remote ? remote.refresh : () => Promise.resolve(),
    categories: remote ? server_categories.map((item) => item.label) : expense_categories,
    payment_methods: remote ? server_payment_methods.map((item) => item.label) : payment_methods,
    property_names: remote ? remote.property_names : all.properties,
    legacy_count: remote ? remote.legacy_count : 0,
    importing: remote ? remote.importing : null,
    importLegacy: remote ? remote.importLegacy : () => Promise.resolve({ imported: 0, failed: 0 }),
  };
}

// the Firebase expenses store itself (null in the demo, for tenants, and signed out), for the focus reload
export function useRemoteExpenses() {
  return useContext(RemoteExpensesContext);
}
