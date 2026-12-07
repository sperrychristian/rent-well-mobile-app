import { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { useWorkOrders } from './WorkOrdersContext';
import {
  getTenantData,
  getTenant,
  createProperty,
  updateProperty as updatePropertyRequest,
  deleteProperty as deletePropertyRequest,
  createInvite as createInviteRequest,
  revokeInvite as revokeInviteRequest,
  resendInvite as resendInviteRequest,
  assignTenancy,
  moveTenancy as moveTenancyRequest,
  endTenancy as endTenancyRequest,
} from '../util/data/tenants';
import { getLease, putLease, renewLease as renewLeaseRequest } from '../util/data/leases';
import { getMe } from '../util/auth';
import { onApiEvent } from '../util/api';
import { onSocketEvent } from '../util/socket';
import { todayString } from '../util/formatDate';
import { ordersForTenantRecord } from '../features/workOrders/utils/workOrderHelpers';
import {
  fromApiTenant,
  fromApiTenancy,
  fromApiProperty,
} from '../features/tenants/utils/tenantHelpers';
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
} from '../features/tenants/utils/demoTenants';
import { demo_tenant } from '../features/tenants/data/sampleTenants';
import { fromApiLease, fromApiLeaseEvent, toApiLease } from '../features/leases/utils/leaseHelpers';
import { demoSetLease, demoRenewLease, demoLeaseEvents } from '../features/leases/utils/demoLeases';

const TenantsContext = createContext(null);

// ids for things made in the demo, same idea as the local context
function makeId() {
  return 'demo-' + Date.now().toString() + '-' + Math.random().toString(36).slice(2, 7);
}

// the owner's lists from the server, tagged with whose they are so a different login never sees the last one's
const empty_owner_data = {
  key: null,
  tenants: [],
  properties: [],
  invites: [],
  status: 'loading',
  error: '',
};

// the signed-in tenant's own rentals, from GET /me
const empty_me = { key: null, active: [], ended: [], status: 'loading', error: '' };

// one interface for tenants, properties, and invites in both modes
// demo runs every action on the local data with the server's rules, real mode calls the api
// it also knows whether a signed-in tenant still has an active rental, for the read-only mode
// the Express API move: real mode is rent-well-api again (the server runs every rule), the screens see the same shapes
export function TenantsProvider(props) {
  const { user } = useAuth();
  const local = useWorkOrders();
  // this one switch is the whole swap: in 'demo' every action below takes the runDemo path and never reaches
  // util/api.js, which is why the demo works with no account, no server, and no signal
  const mode = local.demo_mode ? 'demo' : user ? 'real' : 'off';
  // the demo can be on either side now, the tenant side reads Sam's rentals from the same demo data
  const role = mode === 'demo' ? local.demo_role : user ? user.role : null;
  const is_demo_tenant = mode === 'demo' && role === 'tenant';
  // whose data this is, the server data is tagged with it so a different login never sees the last one's
  const session_key = mode + ':' + (user ? user.id : '');
  const is_real_owner = mode === 'real' && role === 'owner';
  const is_real_tenant = mode === 'real' && role === 'tenant';

  const [owner_data, setOwnerData] = useState(empty_owner_data);
  const [me, setMe] = useState(empty_me);
  const [refreshing, setRefreshing] = useState(false);

  // ----- loading from the server -----

  // quiet reloads (after a change or when a screen comes back into view) keep what's on screen if they fail
  async function loadOwnerData(key, quiet) {
    try {
      const data = await getTenantData();
      setOwnerData({
        key: key,
        tenants: data.tenants.map(fromApiTenant),
        properties: data.properties.map(fromApiProperty),
        invites: data.invites,
        status: 'ready',
        error: '',
      });
    } catch (error) {
      console.log('Could not load tenants', error.code);
      setOwnerData((current) => {
        const has_data = current.key === key && current.status === 'ready';
        if (has_data) {
          return { ...current, error: error.message };
        }
        return quiet && current.key === key
          ? current
          : { ...empty_owner_data, key: key, status: 'error', error: error.message };
      });
    }
  }

  // loads the tenant's own rentals and read-only state
  async function loadMe(key, quiet) {
    try {
      const api_me = await getMe();
      setMe({
        key: key,
        active: (api_me.activeTenancies || []).map(fromApiTenancy),
        ended: (api_me.endedTenancies || []).map(fromApiTenancy),
        status: 'ready',
        error: '',
      });
    } catch (error) {
      console.log('Could not load your rental', error.code);
      setMe((current) => {
        if (current.key === key && current.status === 'ready') {
          return { ...current, error: error.message };
        }
        return quiet && current.key === key
          ? current
          : { ...empty_me, key: key, status: 'error', error: error.message };
      });
    }
  }

  // reloads whatever this account needs, the landlord's bundle or the tenant's own
  function reloadForSession(quiet) {
    if (is_real_owner) {
      return loadOwnerData(session_key, quiet);
    }
    if (is_real_tenant) {
      return loadMe(session_key, quiet);
    }
    return Promise.resolve();
  }

  // the newest reload for the listeners below, so they never call an old one
  const latest = useRef({ reloadForSession });
  useEffect(() => {
    latest.current = { reloadForSession };
  });

  // loads whenever a different account signs in or the mode changes
  useEffect(() => {
    latest.current.reloadForSession(false);
  }, [session_key]);

  // a tenancy change from the server (socket), a reconnect, or a former tenant's turned-away write reloads quietly
  useEffect(() => {
    if (mode !== 'real') {
      return undefined;
    }
    const reload = () => latest.current.reloadForSession(true);
    const stop_updated = onSocketEvent('tenancy:updated', reload);
    const stop_connect = onSocketEvent('connect', reload);
    const stop_read_only = onApiEvent((event_name) => {
      if (event_name === 'read_only') {
        reload();
      }
    });
    return () => {
      stop_updated();
      stop_connect();
      stop_read_only();
    };
  }, [mode, session_key]);

  // ----- what the screens see -----

  const demo_view = useMemo(
    () =>
      mode === 'demo' && local.demo_tenant_data
        ? buildDemoView(local.demo_tenant_data, local.orders, new Date())
        : null,
    [mode, local.demo_tenant_data, local.orders],
  );

  let view;
  if (demo_view) {
    view = { ...demo_view, status: 'ready', error: '' };
  } else if (is_real_owner && owner_data.key === session_key) {
    view = owner_data;
  } else if (is_real_owner) {
    view = { ...empty_owner_data, status: 'loading' };
  } else if (is_real_tenant) {
    // a tenant has no tenant list, the status is their own rental lookup
    const mine = me.key === session_key ? me : empty_me;
    view = { ...empty_owner_data, status: mine.status, error: mine.error };
  } else {
    view = { ...empty_owner_data, status: 'ready' };
  }

  // pull to refresh, with the spinner
  async function refresh() {
    setRefreshing(true);
    await reloadForSession(false);
    setRefreshing(false);
  }

  // the demo runs the change on the current data first, so a rule it breaks throws before anything is saved
  function runDemo(change) {
    const result = change(local.demo_tenant_data);
    local.setDemoTenantData(result.data || result);
    return result;
  }

  // ----- properties -----

  // assignment 14: coordinates is { latitude, longitude } or null (no spot on the map yet)
  async function addProperty(name, address, coordinates) {
    if (mode === 'demo') {
      const fields = { name, address, ...(coordinates || {}) };
      return runDemo((data) => demoAddProperty(data, fields, makeId)).property;
    }
    const property = fromApiProperty(await createProperty(name, address, coordinates));
    setOwnerData((current) => ({ ...current, properties: [...current.properties, property] }));
    return property;
  }

  // fields is { name, address }
  // assignment 14: plus latitude and longitude together, both null clears the spot on the map
  async function updateProperty(property_id, fields) {
    if (mode === 'demo') {
      runDemo((data) => demoUpdateProperty(data, property_id, fields));
      return;
    }
    const property = fromApiProperty(await updatePropertyRequest(property_id, fields));
    setOwnerData((current) => ({
      ...current,
      properties: current.properties.map((item) => (item.id === property_id ? property : item)),
    }));
    loadOwnerData(session_key, true);
  }

  // deletes a property, in the demo or on the server
  async function deleteProperty(property_id) {
    if (mode === 'demo') {
      runDemo((data) => demoDeleteProperty(data, property_id, local.orders, new Date()));
      return;
    }
    await deletePropertyRequest(property_id);
    setOwnerData((current) => ({
      ...current,
      properties: current.properties.filter((item) => item.id !== property_id),
    }));
    loadOwnerData(session_key, true);
  }

  // ----- invites -----

  // fields: property_id, tenant_name, unit_label, gives back the invite in the server's shape
  async function createInvite(fields) {
    if (mode === 'demo') {
      return runDemo((data) => demoCreateInvite(data, fields, new Date(), makeId, makeInviteCode))
        .invite;
    }
    const invite = await createInviteRequest(fields);
    setOwnerData((current) => ({ ...current, invites: [invite, ...current.invites] }));
    return invite;
  }

  // revokes an invite so its code stops working
  async function revokeInvite(invite_id) {
    if (mode === 'demo') {
      return runDemo((data) => demoRevokeInvite(data, invite_id, new Date())).invite;
    }
    const invite = await revokeInviteRequest(invite_id);
    setOwnerData((current) => ({
      ...current,
      invites: current.invites.map((item) => (item.id === invite_id ? invite : item)),
    }));
    return invite;
  }

  // gives back the new invite, the old one is now revoked
  async function resendInvite(invite_id) {
    if (mode === 'demo') {
      return runDemo((data) =>
        demoResendInvite(data, invite_id, new Date(), makeId, makeInviteCode),
      ).invite;
    }
    const result = await resendInviteRequest(invite_id);
    setOwnerData((current) => ({
      ...current,
      invites: [
        result.invite,
        ...current.invites.map((item) => (item.id === invite_id ? result.revoked_invite : item)),
      ],
    }));
    return result.invite;
  }

  // ----- tenancies -----

  async function assignTenant(tenant_id, property_id, unit_label) {
    if (mode === 'demo') {
      runDemo((data) =>
        demoAssign(data, { tenant_id, property_id, unit_label }, new Date(), makeId),
      );
      return;
    }
    await assignTenancy(tenant_id, property_id, unit_label);
    await loadOwnerData(session_key, true);
  }

  // fields: property_id, unit_label, ended_at, move_out_note
  async function moveTenancy(tenancy_id, fields) {
    if (mode === 'demo') {
      runDemo((data) => demoMove(data, tenancy_id, fields, todayString(), new Date(), makeId));
      return;
    }
    await moveTenancyRequest(tenancy_id, fields);
    await loadOwnerData(session_key, true);
  }

  // fields: ended_at, move_out_note
  async function endTenancy(tenancy_id, fields) {
    if (mode === 'demo') {
      runDemo((data) => demoEnd(data, tenancy_id, fields, todayString()));
      return;
    }
    await endTenancyRequest(tenancy_id, fields);
    await loadOwnerData(session_key, true);
  }

  // ----- leases (owner only) -----

  // the lease and its timeline, oldest event first
  async function fetchLease(tenancy_id) {
    if (mode === 'demo') {
      return {
        events: demoLeaseEvents(local.demo_tenant_data, tenancy_id).map(fromApiLeaseEvent),
      };
    }
    const result = await getLease(tenancy_id);
    return { lease: fromApiLease(result.lease), events: result.events.map(fromApiLeaseEvent) };
  }

  // value: { lease_start_on, lease_end_on, lease_term, renewal_notice_days, lease_notes }
  async function setLease(tenancy_id, value) {
    if (mode === 'demo') {
      runDemo((data) => demoSetLease(data, tenancy_id, value, todayString(), new Date(), makeId));
      return;
    }
    await putLease(tenancy_id, toApiLease(value));
    await loadOwnerData(session_key, true);
  }

  // value: { new_end_on, new_rent_cents (or null) }, has_schedule is only used by the demo,
  // since its rent schedule lives in the ledger store (the renew hook changes it there)
  async function renewLease(tenancy_id, value, has_schedule) {
    if (mode === 'demo') {
      runDemo((data) =>
        demoRenewLease(data, tenancy_id, value, todayString(), new Date(), makeId, has_schedule),
      );
      return;
    }
    const body = { newEndOn: value.new_end_on };
    if (value.new_rent_cents !== null && value.new_rent_cents !== undefined) {
      body.newRentCents = value.new_rent_cents;
    }
    await renewLeaseRequest(tenancy_id, body);
    await loadOwnerData(session_key, true);
  }

  // the detail screen gets the tenant plus their recent work orders, from the shared orders already loaded
  // (real mode asks the server for the tenant fresh, the orders stay the shared ones so every screen agrees)
  async function fetchTenantDetail(tenant_id) {
    let tenant = view.tenants.find((item) => item.id === tenant_id) || null;
    if (mode === 'real') {
      tenant = fromApiTenant(await getTenant(tenant_id));
      setOwnerData((current) => ({
        ...current,
        tenants: current.tenants.map((item) => (item.id === tenant_id ? tenant : item)),
      }));
    }
    if (!tenant) {
      return null;
    }
    const recent =
      mode === 'demo'
        ? local.orders
            .filter((order) => order.tenant === tenant.name)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
        : ordersForTenantRecord(local.orders, tenant);
    return { tenant: tenant, recent_work_orders: recent.slice(0, 10) };
  }

  // one tenant by id
  function getTenantById(tenant_id) {
    return view.tenants.find((tenant) => tenant.id === tenant_id);
  }

  // a tenant with no active rental only gets to read, but only once that's confirmed, so the home doesn't flash
  const me_ready = is_real_tenant && me.key === session_key && me.status === 'ready';
  const is_read_only = me_ready && me.active.length === 0;
  // the demo tenant is Sam, so ending or moving Sam on the landlord side shows up here after switching
  const demo_me = is_demo_tenant
    ? view.tenants.find((tenant) => tenant.id === demo_tenant.id) || null
    : null;

  const value = {
    mode,
    role,
    is_demo: mode === 'demo',
    status: view.status,
    error_message: view.error,
    refreshing,
    tenants: view.tenants,
    properties: view.properties,
    invites: view.invites,
    refresh,
    // a reload with no spinner, for when a screen comes back into view
    reloadQuietly: () => reloadForSession(true),
    getTenantById,
    fetchTenantDetail,
    addProperty,
    updateProperty,
    deleteProperty,
    createInvite,
    revokeInvite,
    resendInvite,
    assignTenant,
    moveTenancy,
    endTenancy,
    fetchLease,
    setLease,
    renewLease,
    // finds one tenancy (active or past) and its tenant, for the lease screens
    findTenancy: (tenancy_id) => {
      for (const tenant of view.tenants) {
        const tenancy = [...tenant.active_tenancies, ...tenant.ended_tenancies].find(
          (item) => item.id === tenancy_id,
        );
        if (tenancy) {
          return { tenant, tenancy };
        }
      }
      return null;
    },
    // the tenant side
    is_read_only: demo_me ? demo_me.active_tenancies.length === 0 : is_read_only,
    my_active_tenancies: demo_me ? demo_me.active_tenancies : me_ready ? me.active : [],
    my_ended_tenancies: demo_me ? demo_me.ended_tenancies : me_ready ? me.ended : [],
    reloadMe: () => (is_real_tenant ? loadMe(session_key, true) : Promise.resolve()),
  };

  return <TenantsContext.Provider value={value}>{props.children}</TenantsContext.Provider>;
}

// screens call this for tenants, properties, invites, and the tenant's own rental
export function useTenants() {
  return useContext(TenantsContext);
}
