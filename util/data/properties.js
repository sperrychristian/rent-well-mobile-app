// a property's payment instructions (what tenants see on their ledger), PATCH /properties/:id on rent-well-api
// the rest of the property routes live in util/data/tenants.js with the tenants they belong to
import { updateProperty } from './tenants';

// an empty text clears them (the server takes "" as none)
export async function savePaymentInstructions(property_id, text) {
  return updateProperty(property_id, { paymentInstructions: text || '' });
}
