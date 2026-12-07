// work orders on rent-well-api (API.md, Work orders): a landlord sees every order on their properties,
// a tenant only the ones on their own tenancies, the server does that scoping from the token
// these hand back the server's camelCase WorkOrder, which the screens' fromApiWorkOrder already reads
import { api } from '../api';
import { ApiError } from '../apiHelpers';

// the path for one work order
const path_for = (work_order_id) => '/work-orders/' + encodeURIComponent(work_order_id);

// one page, newest first, filters is { status, property_id, cursor, limit }
// status can be one status or a list, the server takes them comma separated
export async function getWorkOrders(filters) {
  const settings = filters || {};
  const status = Array.isArray(settings.status) ? settings.status.join(',') : settings.status;
  const data = await api.get('/work-orders', {
    query: {
      status: status,
      propertyId: settings.property_id,
      cursor: settings.cursor,
      limit: settings.limit || 100,
    },
  });
  return { work_orders: data.workOrders || [], next_cursor: data.nextCursor || null };
}

// a small landlord has a handful of orders, so I just follow the cursor to the end (with a cap so it can't run forever)
export async function getAllWorkOrders(filters) {
  const all = [];
  let cursor = null;
  for (let page = 0; page < 20; page++) {
    const result = await getWorkOrders({ ...(filters || {}), cursor: cursor });
    all.push(...result.work_orders);
    cursor = result.next_cursor;
    if (!cursor) {
      break;
    }
  }
  return all;
}

// one work order from the server
export async function getWorkOrder(work_order_id) {
  const data = await api.get(path_for(work_order_id));
  return data.workOrder;
}

// the tenant version, property, unit, and name come from the tenancy so they're never sent
// fields: title, description, priority, photo_keys, tenancy_id (only when the tenant has more than one)
// the preferred date isn't a server field, so it stays on the phone (the form hides it in real mode)
export async function createTenantWorkOrder(fields) {
  const body = { title: fields.title, description: fields.description || '' };
  if (fields.priority) {
    body.priority = fields.priority;
  }
  if (fields.photo_keys && fields.photo_keys.length > 0) {
    body.photoKeys = fields.photo_keys;
  }
  if (fields.tenancy_id) {
    body.tenancyId = fields.tenancy_id;
  }
  const data = await api.post('/work-orders', body);
  return data.workOrder;
}

// the owner version, the property is required and the tenant link and unit are optional
// fields: property_id, title, description, priority, unit_label, tenant_user_id, contractor, estimate, photo_keys
export async function createOwnerWorkOrder(fields) {
  const body = {
    propertyId: fields.property_id,
    title: fields.title,
    description: fields.description || '',
  };
  if (fields.priority) {
    body.priority = fields.priority;
  }
  if (fields.unit_label) {
    body.unitLabel = fields.unit_label;
  }
  if (fields.tenant_user_id) {
    body.tenantUserId = fields.tenant_user_id;
  }
  if (fields.photo_keys && fields.photo_keys.length > 0) {
    body.photoKeys = fields.photo_keys;
  }
  if (fields.contractor) {
    body.contractor = fields.contractor;
  }
  if (fields.estimate !== null && fields.estimate !== undefined && fields.estimate !== '') {
    body.estimate = Number(fields.estimate);
  }
  const data = await api.post('/work-orders', body);
  return data.workOrder;
}

// changes is already in the server's shape, only the fields being changed get sent
async function patchWorkOrder(work_order_id, changes) {
  const data = await api.patch(path_for(work_order_id), changes);
  return data.workOrder;
}

// owner only, the server fills in the started and resolved dates
export function updateWorkOrderStatus(work_order_id, status) {
  return patchWorkOrder(work_order_id, { status: status });
}

// changes a work order's priority
export function updateWorkOrderPriority(work_order_id, priority) {
  return patchWorkOrder(work_order_id, { priority: priority });
}

// saves the landlord's notes on a work order
export function updateWorkOrderNotes(work_order_id, notes) {
  return patchWorkOrder(work_order_id, { ownerNotes: notes });
}

// estimate is a number or null, the server turns away strings
export function updateWorkOrderContractor(work_order_id, contractor, estimate) {
  return patchWorkOrder(work_order_id, {
    contractor: contractor || '',
    estimate:
      estimate === null || estimate === undefined || estimate === '' ? null : Number(estimate),
  });
}

// the work order form's Update for an owner: priority, contractor, and estimate in one PATCH
// (the server can't change the title, description, or preferred date, so the form shows those read only)
export function updateWorkOrderFields(work_order_id, fields) {
  const changes = {};
  if (fields.priority !== undefined) {
    changes.priority = fields.priority;
  }
  if (fields.contractor !== undefined) {
    changes.contractor = fields.contractor || '';
  }
  if (fields.estimate !== undefined) {
    changes.estimate =
      fields.estimate === null || fields.estimate === '' ? null : Number(fields.estimate);
  }
  return patchWorkOrder(work_order_id, changes);
}

// owner or tenant, the keys come from the upload and get added after the photos already there
export function addWorkOrderPhotos(work_order_id, photo_keys) {
  return patchWorkOrder(work_order_id, { addPhotoKeys: photo_keys });
}

// the API has no delete route for work orders, so this says so plainly
// (the remote provider doesn't offer Delete, this is only here so nothing calls a missing function)
export async function deleteWorkOrder() {
  throw new ApiError(405, 'NOT_SUPPORTED', "Work orders can't be deleted yet. Resolve it instead.");
}
