// live updates from rent-well-api over Socket.IO (API.md, Socket.IO)
// other features (work orders, the ledger, profit) listen here with onSocketEvent, and the list of listeners
// outlives any one socket, so they can sign up before it connects. 'connect' listeners also hear every reconnect
// Phase 1 of the Express API move only has the listener list, the connection itself comes in Phase 2
const event_listeners = new Map();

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
