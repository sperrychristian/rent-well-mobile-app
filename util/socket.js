// live updates from rent-well-api over Socket.IO (API.md, Socket.IO)
// other features (work orders, the ledger, tenants, profit) listen here with onSocketEvent, and the list of
// listeners outlives any one socket, so they can sign up before it connects. 'connect' listeners also hear
// every reconnect, and 'status' listeners hear 'connected', 'disconnected', or 'failed'
// the messages store opens the socket after sign in and closes it on log out. when it can't connect, the
// open thread falls back to the 8 second check (MessagesContext), so nothing depends on the socket working
// socket.io-client is plain JavaScript, so unlike push this works the same in Expo Go as in a dev build
import { io } from 'socket.io-client';
import { apiBaseUrl } from '../constants/config';
import { currentAuthToken, forceRefresh } from './authToken';

// how long a reconnect waits, doubling from the first to the last (socket.io adds a little randomness)
export const reconnect_delay_ms = 1000;
export const reconnect_delay_max_ms = 30000;
// after this many failed tries in a row the status is 'failed', so the thread knows to poll
// (socket.io keeps trying in the background with the backoff above)
export const failed_after_tries = 3;

const event_listeners = new Map();
let socket = null;
// set while a thread is open, so it can be joined again after a reconnect (socket.io doesn't keep rooms)
let joined_conversation_id = null;
// stops a bad token from refreshing over and over, it resets once a connect works
let refreshed_for_connect = false;
let failed_tries = 0;
let status = 'off';
// the tests hand in a pretend io
let make_socket = io;

// swaps in a fake socket for tests
export function setSocketFactory(factory) {
  make_socket = factory || io;
}

// gives back a function that stops listening
export function onSocketEvent(event_name, listener) {
  if (!event_listeners.has(event_name)) {
    event_listeners.set(event_name, new Set());
  }
  event_listeners.get(event_name).add(listener);
  return () => event_listeners.get(event_name).delete(listener);
}

// hands an event to everyone listening for it, a listener that throws never stops the others
export function dispatchSocketEvent(event_name, payload) {
  const listeners = event_listeners.get(event_name);
  if (!listeners) {
    return;
  }
  Array.from(listeners).forEach((listener) => {
    try {
      listener(payload);
    } catch (error) {
      console.log('A socket listener failed for ' + event_name, error && error.message);
    }
  });
}

// updates the connection status and tells the listeners
function setStatus(next) {
  if (status !== next) {
    status = next;
    dispatchSocketEvent('status', next);
  }
}

// 'off', 'connecting', 'connected', 'disconnected', or 'failed'
export function socketStatus() {
  return status;
}

// true while the socket is connected
export function isSocketConnected() {
  return status === 'connected';
}

// joins a conversation's room so its messages come in live
function emitJoin(conversation_id) {
  try {
    socket.emit('conversation:join', { conversationId: conversation_id }, (ack) => {
      if (ack && !ack.ok) {
        console.log('Could not join the conversation', ack.error);
      }
    });
  } catch {
    // a socket that went away mid emit just means the thread polls instead
  }
}

// step 1: one socket for the signed-in account, the token goes on the handshake
export function connectSocket() {
  disconnectSocket();
  const base = apiBaseUrl();
  const token = currentAuthToken();
  if (!base || !token) {
    return;
  }
  try {
    socket = make_socket(base, {
      auth: { token: token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: reconnect_delay_ms,
      reconnectionDelayMax: reconnect_delay_max_ms,
    });
  } catch (error) {
    console.log('Could not open the socket', error && error.message);
    socket = null;
    setStatus('failed');
    return;
  }
  setStatus('connecting');
  const this_socket = socket;

  this_socket.on('connect', () => {
    refreshed_for_connect = false;
    failed_tries = 0;
    setStatus('connected');
    if (joined_conversation_id) {
      emitJoin(joined_conversation_id);
    }
    dispatchSocketEvent('connect');
  });

  this_socket.on('disconnect', () => {
    if (socket === this_socket) {
      setStatus('disconnected');
    }
  });

  // step 2: the server turns away an expired token with UNAUTHORIZED, so I refresh once and connect again
  // other errors (the server being down, no network) count toward 'failed' and retry with the backoff
  this_socket.on('connect_error', async (error) => {
    failed_tries++;
    if (failed_tries >= failed_after_tries) {
      setStatus('failed');
    }
    if (!error || error.message !== 'UNAUTHORIZED' || refreshed_for_connect) {
      return;
    }
    refreshed_for_connect = true;
    try {
      const fresh = await forceRefresh();
      if (socket === this_socket && fresh) {
        this_socket.auth = { token: fresh };
        this_socket.connect();
      }
    } catch {
      // the refresh was turned down (AuthContext signs out) or there's no network, the thread polls
      console.log('The socket could not refresh its token');
    }
  });

  // everything the server sends goes to whoever signed up for it
  this_socket.onAny((event_name, payload) => {
    dispatchSocketEvent(event_name, payload);
  });
}

// step 3: after any refresh the next reconnect should use the newest token
export function updateSocketToken(token) {
  if (socket && token) {
    socket.auth = { token: token };
  }
}

// closes the socket, on log out
export function disconnectSocket() {
  if (socket) {
    try {
      socket.removeAllListeners();
      socket.disconnect();
    } catch {
      // already gone
    }
    socket = null;
  }
  joined_conversation_id = null;
  refreshed_for_connect = false;
  failed_tries = 0;
  setStatus('off');
}

// being joined tells the server I'm looking at the thread, so it skips push notifications for it
export function joinConversation(conversation_id) {
  joined_conversation_id = conversation_id;
  if (socket && status === 'connected') {
    emitJoin(conversation_id);
  }
}

// leaves the conversation's room when the thread closes
export function leaveConversation(conversation_id) {
  if (joined_conversation_id === conversation_id) {
    joined_conversation_id = null;
  }
  if (socket && status === 'connected') {
    try {
      socket.emit('conversation:leave', { conversationId: conversation_id });
    } catch {
      // nothing to leave
    }
  }
}
