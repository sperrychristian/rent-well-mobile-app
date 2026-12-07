// properties, invites, tenants, and tenancies on rent-well-api (owner only, API.md sections of the same names)
// these hand back the server's camelCase shapes, features/tenants/utils/tenantHelpers.js maps them
// (fromApiTenant, fromApiProperty, fromApiTenancy), and the server runs every rule (TENANCY_EXISTS and the rest)
import { api } from '../api';

// a base path with an encoded id on the end
const id_path = (base, id) => base + '/' + encodeURIComponent(id);

// ----- properties -----

export async function getProperties() {
  const data = await api.get('/properties');
  return data.properties || [];
}

// assignment 14: coordinates is { latitude, longitude } or null, the server takes both or neither
export async function createProperty(name, address, coordinates) {
  const body = { name: name, address: address || '' };
  if (coordinates) {
    body.latitude = coordinates.latitude;
    body.longitude = coordinates.longitude;
  }
  const data = await api.post('/properties', body);
  return data.property;
}

// send only what changed, fields is { name, address, paymentInstructions }
// assignment 14: plus latitude and longitude together, both null clears them
export async function updateProperty(property_id, fields) {
  const data = await api.patch(id_path('/properties', property_id), fields);
  return data.property;
}

// a soft delete, the server turns it away while tenants live there or work orders are open
export async function deleteProperty(property_id) {
  await api.delete(id_path('/properties', property_id));
}

// ----- invites -----

export async function getInvites() {
  const data = await api.get('/invites');
  return data.invites || [];
}

// fields: property_id, tenant_name, unit_label (optional, an empty one would fail the 1 to 50 character rule)
export async function createInvite(fields) {
  const body = { propertyId: fields.property_id, tenantName: fields.tenant_name };
  if (fields.unit_label) {
    body.unitLabel = fields.unit_label;
  }
  const data = await api.post('/invites', body);
  return data.invite;
}

// revoking just stops the code, resending makes a brand new code and revokes the old one
export async function revokeInvite(invite_id) {
  const data = await api.post(id_path('/invites', invite_id) + '/revoke');
  return data.invite;
}

// sends the invite again with a new code, the old one is revoked
export async function resendInvite(invite_id) {
  const data = await api.post(id_path('/invites', invite_id) + '/resend');
  return { invite: data.invite, revoked_invite: data.revokedInvite };
}

// ----- tenants and tenancies -----

// every tenant I have or had, current ones first
export async function getTenants() {
  const data = await api.get('/tenants');
  return data.tenants || [];
}

// one tenant plus up to 10 of their recent work orders, tenant_id is their user id
export async function getTenant(tenant_id) {
  const data = await api.get(id_path('/tenants', tenant_id));
  return data.tenant;
}

// the landlord's whole picture in one go (three requests at once), for TenantsContext's first load
export async function getTenantData() {
  const [tenants, properties, invites] = await Promise.all([
    getTenants(),
    getProperties(),
    getInvites(),
  ]);
  return { tenants, properties, invites };
}

// unit_label is optional, an empty one would fail the 1 to 50 character rule
export async function assignTenancy(tenant_id, property_id, unit_label) {
  const body = { tenantUserId: tenant_id, propertyId: property_id };
  if (unit_label) {
    body.unitLabel = unit_label;
  }
  const data = await api.post('/tenancies', body);
  return data.tenancy;
}

// fields: property_id, unit_label, ended_at (YYYY-MM-DD), move_out_note, only the filled ones get sent
export async function moveTenancy(tenancy_id, fields) {
  const body = { propertyId: fields.property_id };
  if (fields.unit_label) {
    body.unitLabel = fields.unit_label;
  }
  if (fields.ended_at) {
    body.endedAt = fields.ended_at;
  }
  if (fields.move_out_note) {
    body.moveOutNote = fields.move_out_note;
  }
  const data = await api.post(id_path('/tenancies', tenancy_id) + '/move', body);
  return { tenancy: data.tenancy, ended_tenancy: data.endedTenancy };
}

// fields: ended_at (YYYY-MM-DD), move_out_note, both optional
export async function endTenancy(tenancy_id, fields) {
  const body = {};
  if (fields && fields.ended_at) {
    body.endedAt = fields.ended_at;
  }
  if (fields && fields.move_out_note) {
    body.moveOutNote = fields.move_out_note;
  }
  const data = await api.post(id_path('/tenancies', tenancy_id) + '/end', body);
  return data.tenancy;
}
