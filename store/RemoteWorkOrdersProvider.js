import { useState, useEffect, useRef, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RemoteWorkOrdersContext } from './remoteWorkOrdersContext';
import { useWorkOrders } from './WorkOrdersContext';
import { useAuth } from './AuthContext';
import {
  getAllWorkOrders,
  getWorkOrder,
  createTenantWorkOrder,
  createOwnerWorkOrder,
  updateWorkOrderStatus,
  updateWorkOrderPriority,
  updateWorkOrderNotes,
  updateWorkOrderContractor,
  updateWorkOrderFields,
  addWorkOrderPhotos,
} from '../util/data/workOrders';
import { onSocketEvent } from '../util/socket';
import { uploadPhotos } from '../util/uploads';
import { storageKey } from '../util/storageKeys';
import { todayString } from '../util/formatDate';
import {
  fromApiWorkOrder,
  mergeWorkOrders,
  replaceWorkOrder,
  applyStatus,
  openCount,
  activeCount,
  legacyExpensesFor,
} from '../features/workOrders/utils/workOrderHelpers';

// the last list from the server, so the screen isn't empty when the server can't be reached for a bit
const cache_key = 'rent_well_work_orders_cache';
const cache_version = 1;

// real mode gets its own store, keyed by the account so logging in as someone else starts clean
// demo and signed out get null, which makes useWorkOrders() hand back the local data like before
export function RemoteWorkOrdersProvider(props) {
  const { user } = useAuth();
  const local = useWorkOrders();
  const real = !!user && !local.demo_mode;
  if (!real) {
    return (
      <RemoteWorkOrdersContext.Provider value={null}>
        {props.children}
      </RemoteWorkOrdersContext.Provider>
    );
  }
  return (
    <RemoteStore key={user.id} user={user} local={local}>
      {props.children}
    </RemoteStore>
  );
}

// the signed-in account's work orders from the server, cached and optimistic
function RemoteStore(props) {
  const user = props.user;
  const local = props.local;
  const is_tenant = user.role === 'tenant';

  const [orders, setOrders] = useState([]);
  // loading, ready, or error for the list
  const [status, setStatus] = useState('loading');
  const [error_message, setErrorMessage] = useState('');
  // true while the list on screen is the saved copy because the server couldn't be reached
  const [from_cache, setFromCache] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const orders_ref = useRef(orders);
  // only save the cache once the server has answered at least once, so an old cache never overwrites itself with less
  const synced = useRef(false);

  useEffect(() => {
    orders_ref.current = orders;
  }, [orders]);

  // merges the server's copy of one order into the list
  function upsert(api_order) {
    const order = fromApiWorkOrder(api_order);
    setOrders((current) => mergeWorkOrders(current, [order]));
    return order;
  }

  // a full reload from the server, quiet ones keep the list on screen if they fail
  async function loadOrders(quiet) {
    try {
      const api_orders = await getAllWorkOrders();
      synced.current = true;
      setOrders(mergeWorkOrders([], api_orders.map(fromApiWorkOrder)));
      setStatus('ready');
      setFromCache(false);
      setErrorMessage('');
    } catch (error) {
      console.log('Could not load work orders', error.message);
      setErrorMessage(error.message);
      if (orders_ref.current.length > 0) {
        // keep showing what I had and say it might be out of date
        setFromCache(true);
        setStatus('ready');
      } else if (!quiet) {
        setStatus('error');
      }
    }
  }

  // the saved list shows first, then the server's copy replaces it
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey(cache_key, user.id))
      .then((text) => {
        const saved = text ? JSON.parse(text) : null;
        if (active && saved && saved.version === cache_version && !synced.current) {
          setOrders(saved.orders);
          setFromCache(true);
          setStatus('ready');
        }
      })
      .catch((error) => console.log('Could not read the saved work orders', error))
      .finally(() => {
        if (active) {
          loadOrders(false);
        }
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  // keeps the saved copy up to date with every change from the server or the socket
  useEffect(() => {
    if (!synced.current) {
      return;
    }
    // profile photos: the tenants' photo urls die after 5 minutes, so the saved copy leaves them out and
    // the next load brings fresh ones
    const saved_orders = orders.map((order) =>
      order.tenant_avatar_url ? { ...order, tenant_avatar_url: null } : order,
    );
    AsyncStorage.setItem(
      storageKey(cache_key, user.id),
      JSON.stringify({ version: cache_version, orders: saved_orders }),
    ).catch((error) => console.log('Could not save the work orders', error));
  }, [orders, user.id]);

  // the socket sends the whole order on every change, so I just put it in place by id
  // after a reconnect I reload quietly in case something changed while I was offline
  // (restored from the Express-era provider, a tapped push is handled in one place in Phase 5)
  const latest = useRef({ upsert, loadOrders });
  useEffect(() => {
    latest.current = { upsert, loadOrders };
  });
  useEffect(() => {
    const stop_new = onSocketEvent('workorder:new', (payload) => {
      if (payload && payload.workOrder) {
        latest.current.upsert(payload.workOrder);
      }
    });
    const stop_updated = onSocketEvent('workorder:updated', (payload) => {
      if (payload && payload.workOrder) {
        latest.current.upsert(payload.workOrder);
      }
    });
    const stop_connect = onSocketEvent('connect', () => latest.current.loadOrders(true));
    return () => {
      stop_new();
      stop_updated();
      stop_connect();
    };
  }, []);

  // ----- actions, they all give back a promise and throw an ApiError the screen can show -----

  async function refreshOrders() {
    setRefreshing(true);
    await loadOrders(false);
    setRefreshing(false);
  }

  // a push tap can open an order that isn't in the list yet, so the detail screen asks for it here
  async function ensureOrder(order_id) {
    const found = orders_ref.current.find((order) => order.id === order_id);
    if (found) {
      return found;
    }
    return upsert(await getWorkOrder(order_id));
  }

  // shows the change right away, then swaps in the server's copy, or puts the old one back if it failed
  async function changeOrder(order_id, makeChange, sendChange) {
    const before = orders_ref.current.find((order) => order.id === order_id);
    if (before) {
      setOrders((current) => replaceWorkOrder(current, makeChange(before)));
    }
    try {
      upsert(await sendChange());
    } catch (error) {
      if (before) {
        setOrders((current) => replaceWorkOrder(current, before));
      }
      throw error;
    }
  }

  // moves an order to In Progress
  function startWorkOrder(order_id) {
    return changeOrder(
      order_id,
      (order) => applyStatus(order, 'In Progress', todayString()),
      () => updateWorkOrderStatus(order_id, 'In Progress'),
    );
  }

  // moves an order to Resolved
  function resolveWorkOrder(order_id) {
    return changeOrder(
      order_id,
      (order) => applyStatus(order, 'Resolved', todayString()),
      () => updateWorkOrderStatus(order_id, 'Resolved'),
    );
  }

  // changes an order's priority
  function setPriority(order_id, priority) {
    return changeOrder(
      order_id,
      (order) => ({ ...order, priority: priority }),
      () => updateWorkOrderPriority(order_id, priority),
    );
  }

  // saves the landlord's notes on an order
  function setNotes(order_id, notes) {
    return changeOrder(
      order_id,
      (order) => ({ ...order, notes: notes }),
      () => updateWorkOrderNotes(order_id, notes),
    );
  }

  // saves the contractor and estimate on an order
  function setContractorInfo(order_id, contractor, estimate) {
    return changeOrder(
      order_id,
      (order) => ({ ...order, contractor: contractor, estimate: estimate }),
      () => updateWorkOrderContractor(order_id, contractor, estimate),
    );
  }

  // the work order form's Update, owners only (the server takes nothing but photos from a tenant after it's sent)
  // step 1: show the new priority, contractor, and estimate right away
  // step 2: send them in one PATCH, step 3: changeOrder puts the old order back if the server says no
  // the Express API move: the server can't change the title, description, or date, so only these three go
  function updateWorkOrder(order_id, changes) {
    const server_changes = {
      priority: changes.priority,
      contractor: changes.contractor,
      estimate: changes.estimate,
    };
    return changeOrder(
      order_id,
      (order) => ({ ...order, ...server_changes }),
      () => updateWorkOrderFields(order_id, server_changes),
    );
  }

  // the tenant's Report an Issue, request is { title, description, priority, tenancy_id, photos }
  // the Express API move: the preferred date isn't a server field
  // Phase 2: photos are { uri, mime_type }, they go up first and only then does the request get created
  // an owner's request also has property_id, unit_label, and tenant_user_id, since there's no tenancy to read them from
  async function addWorkOrder(request, onProgress) {
    const photo_keys = await uploadPhotos(request.photos || [], onProgress);
    if (!is_tenant) {
      return upsert(
        await createOwnerWorkOrder({
          property_id: request.property_id,
          title: request.title,
          description: request.description,
          priority: request.priority,
          unit_label: request.unit_label,
          tenant_user_id: request.tenant_user_id,
          contractor: request.contractor,
          estimate: request.estimate,
          photo_keys: photo_keys,
        }),
      );
    }
    const api_order = await createTenantWorkOrder({
      title: request.title,
      description: request.description,
      priority: request.priority,
      tenancy_id: request.tenancy_id,
      photo_keys: photo_keys,
    });
    return upsert(api_order);
  }

  // Phase 2: owner or tenant, the photos go up one at a time, then their keys get added to the order
  async function addOrderPhotos(order_id, photos, onProgress) {
    const photo_keys = await uploadPhotos(photos, onProgress);
    return upsert(await addWorkOrderPhotos(order_id, photo_keys));
  }

  // expenses stay on the phone (saved per account), they link to the server's orders by work_order_id
  const orders_with_expenses = useMemo(
    () =>
      orders.map((order) => ({ ...order, expenses: legacyExpensesFor(local.expenses, order.id) })),
    [orders, local.expenses],
  );

  // the pickers and filters also need the properties that only show up on server orders
  const properties = useMemo(
    () =>
      [...new Set([...local.properties, ...orders.map((order) => order.property)])]
        .filter(Boolean)
        .sort(),
    [local.properties, orders],
  );

  // one order by id, with its expenses attached
  function getOrder(order_id) {
    return orders_with_expenses.find((order) => order.id === order_id);
  }

  // the same shape as the local context, with the work order parts coming from the server
  const value = {
    ...local,
    orders: orders_with_expenses,
    properties,
    getOrder,
    startWorkOrder,
    resolveWorkOrder,
    setPriority,
    setNotes,
    setContractorInfo,
    addWorkOrder,
    updateWorkOrder,
    // the API has no delete route, so real mode has no deleteWorkOrder (the phone's one is covered up)
    // and Work Order hides the button
    deleteWorkOrder: undefined,
    // only real mode has these, screens check is_remote before using them
    is_remote: true,
    role: user.role,
    orders_status: status,
    orders_error: error_message,
    orders_from_cache: from_cache,
    refreshing_orders: refreshing,
    refreshOrders,
    // a reload with no spinner, for when a screen comes back into view
    reloadQuietly: () => loadOrders(true),
    ensureOrder,
    addOrderPhotos,
    open_count: openCount(orders),
    active_count: activeCount(orders),
  };

  return (
    <RemoteWorkOrdersContext.Provider value={value}>
      {props.children}
    </RemoteWorkOrdersContext.Provider>
  );
}
