// rent reminders on rent-well-api (API.md, Rent reminders), owner only
// the server works out what's owed, the suggested text, and the 24 hour window, then posts the message in the
// thread and pushes the tenant, so the phone just previews, edits, and sends
import { api } from '../api';

// the reminders path for one tenancy
const reminders_path = (tenancy_id) =>
  '/tenancies/' + encodeURIComponent(tenancy_id) + '/reminders';

// kind is friendly or overdue_notice, gives back the suggested text and whether it can go now
export async function getReminderPreview(tenancy_id, kind) {
  const data = await api.get(reminders_path(tenancy_id) + '/preview', { query: { kind: kind } });
  return data.preview;
}

// message is the owner's edited text, gives back { reminder, message } as the server sends it
export function sendReminder(tenancy_id, kind, message) {
  return api.post(reminders_path(tenancy_id), { kind: kind, message: message });
}

// one tenancy's history, newest first
export async function getReminderLog(tenancy_id) {
  const data = await api.get(reminders_path(tenancy_id));
  return data.reminders || [];
}
