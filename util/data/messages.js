// conversations and messages on rent-well-api (API.md, Conversations and messages)
// these hand back the server's camelCase Conversation and Message, the shape MessagesContext reads
// the user id arguments are left over from the Firebase version, the server knows who I am from the token
import { api } from '../api';

// the path for one conversation
const path_for = (conversation_id) => '/conversations/' + encodeURIComponent(conversation_id);

// every conversation this account is in
export async function getConversations() {
  const data = await api.get('/conversations');
  return data.conversations || [];
}

// newest first, next_cursor is null when there's nothing older
export async function getMessages(conversation_id, cursor) {
  const data = await api.get(path_for(conversation_id) + '/messages', {
    query: { limit: 30, cursor: cursor },
  });
  return { messages: data.messages || [], next_cursor: data.nextCursor || null };
}

// sender_id and metadata are left over from Firebase (a rent reminder goes through POST /tenancies/:id/reminders)
// attachment_key comes from an upload (Phase 2), body can be empty when there's a photo
export async function sendMessage(conversation_id, sender_id, body, metadata, attachment_key) {
  const request_body = { body: body || '' };
  if (attachment_key) {
    request_body.attachmentKey = attachment_key;
  }
  const data = await api.post(path_for(conversation_id) + '/messages', request_body);
  return data.message;
}

// marks a conversation read up to now
export async function markConversationRead(conversation_id) {
  return api.post(path_for(conversation_id) + '/read');
}
