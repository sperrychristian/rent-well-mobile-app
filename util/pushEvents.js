// Phase 5: a push that arrives while the app is open, passed to whatever loaded the data it changes
// (the stores are reloaded by PushManager, this is for the few screens that load their own, like Get paid)
const listeners = new Set();

// lets a screen listen for pushes that arrive while the app is open
export function onPushReceived(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// tells every listener about a push, one broken listener can't stop the rest
export function emitPushReceived(data) {
  listeners.forEach((listener) => {
    try {
      listener(data);
    } catch {
      console.log('A push listener failed');
    }
  });
}
