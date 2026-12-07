import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../../store/AuthContext';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { useMessages } from '../../../store/MessagesContext';
import { useLedger } from '../../../store/LedgerContext';
import { useTenants } from '../../../store/TenantsContext';
import { useAppLock } from '../../../store/AppLockContext';
import { navigateWhenReady, openPushTarget } from '../../../util/navigationRef';
import { addLogoutTask } from '../../../util/logoutTasks';
import { emitPushReceived } from '../../../util/pushEvents';
import {
  isPushSupported,
  permissionState,
  askPermission,
  registerThisPhone,
  unregisterThisPhone,
  setupNotificationHandler,
  listenForPushes,
  listenForTokenChanges,
  pushDataOf,
  pushIdOf,
  setBadge,
} from '../../../util/push';
import { routeForPush, storesForPush } from '../utils/pushRoutes';
import PushPromptSheet from './PushPromptSheet';

// the explanation sheet shows once per account, this remembers it was shown
export function pushAskedKey(user_id) {
  return 'rent_well_push_asked_' + user_id;
}

// how long after sign in the explanation waits, so it never lands on top of the first screen drawing
export const prompt_delay_ms = 1500;
// after a sign in the navigator starts over on the home, the held tap waits for that before it opens
export const after_sign_in_delay_ms = 600;

// a tap that came in signed out (or before the saved session was read), opened after sign in
let held_tap = null;

// the push tap waiting for a sign in, if there is one
export function heldPushTap() {
  return held_tap;
}

// for the tests
export function clearHeldPushTap() {
  held_tap = null;
}

// Phase 5: push for a signed-in account, drawn once next to the navigator (never in the demo)
// registers this phone, reloads what a push changes while the app is open, opens a tapped push's screen
// (also after a cold start, or after signing in when it was tapped signed out), and keeps the badge on the
// unread message count. every part does nothing where push can't work (demo, Expo Go, a simulator)
function PushManager() {
  const auth = useAuth();
  const orders = useWorkOrders();
  const messages = useMessages();
  const ledger = useLedger();
  const tenants = useTenants();
  const lock = useAppLock();
  const [asking, setAsking] = useState(false);
  const user = auth ? auth.user : null;
  const demo_mode = !!(orders && orders.demo_mode);
  const signed_in = !!user && !demo_mode;
  const user_id = signed_in ? user.id : null;

  // the newest values for the listeners, which are set up once
  const latest = useRef({});
  // I refresh it in an effect instead of during render (React doesn't allow writing a ref while rendering),
  // and it's declared before the listener effects below, so it still runs first after every render
  useEffect(() => {
    latest.current = {
      status: auth ? auth.status : 'restoring',
      user: signed_in ? user : null,
      demo_mode: demo_mode,
      orders: orders,
      messages: messages,
      ledger: ledger,
      tenants: tenants,
      reloadUser: auth ? auth.reloadUser : null,
    };
  });
  // a tap is handled once, even when the cold start answer and the listener both pass it along
  const handled = useRef(new Set());

  // opens the screen a tapped push is about, or holds it until someone signs in
  function openTap(data) {
    const now = latest.current;
    if (now.demo_mode || !data) {
      return;
    }
    if (now.status === 'restoring' || !now.user) {
      // signed out: keep it, show Login, and open it after sign in
      held_tap = data;
      if (now.status !== 'restoring') {
        navigateWhenReady('Login');
      }
      return;
    }
    openPushTarget(routeForPush(data, now.user.role));
  }

  // reloads only the stores a push changed, quietly, so the screen updates without a spinner
  function reloadFor(data) {
    const now = latest.current;
    if (!now.user) {
      return;
    }
    const stores = storesForPush(data);
    const quietly = (store) =>
      store && store.reloadQuietly
        ? Promise.resolve(store.reloadQuietly()).catch(() => null)
        : null;
    if (stores.includes('messages')) {
      quietly(now.messages);
    }
    if (stores.includes('orders')) {
      quietly(now.orders);
    }
    if (stores.includes('ledger')) {
      quietly(now.ledger);
    }
    if (stores.includes('tenants')) {
      quietly(now.tenants);
    }
    if (stores.includes('user') && now.user.role === 'tenant' && now.reloadUser) {
      now.reloadUser();
    }
    emitPushReceived(data);
  }

  // listeners for the whole app run, a push in the foreground shows its banner (setupNotificationHandler)
  useEffect(() => {
    setupNotificationHandler();
    return listenForPushes(
      (data) => reloadFor(data),
      (response) => {
        const id = pushIdOf(response);
        if (id && handled.current.has(id)) {
          return;
        }
        if (id) {
          handled.current.add(id);
        }
        openTap(pushDataOf(response));
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a cold start tap came in before the saved session was read, and there was none, so it waits on Login
  const auth_status = auth ? auth.status : 'restoring';
  useEffect(() => {
    if (auth_status === 'signed_out' && held_tap && !demo_mode) {
      navigateWhenReady('Login');
    }
  }, [auth_status, demo_mode]);

  // a tap that waited for sign in (or for the saved session) opens once there's an account
  useEffect(() => {
    if (!user_id || !held_tap) {
      if (demo_mode) {
        held_tap = null;
      }
      return undefined;
    }
    const data = held_tap;
    held_tap = null;
    const timer = setTimeout(() => openTap(data), after_sign_in_delay_ms);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user_id, demo_mode]);

  // register this phone when allowed, or show the explanation once, then again whenever the app comes back
  // (someone may have turned notifications on in iOS Settings) and whenever the token changes
  useEffect(() => {
    if (!user_id || !isPushSupported()) {
      return undefined;
    }
    let active = true;
    const stop_logout = addLogoutTask('push', unregisterThisPhone);

    // registers the phone if push is allowed, or shows the explanation once if it was never asked
    async function check(may_ask) {
      const state = await permissionState();
      if (!active) {
        return;
      }
      if (state === 'granted') {
        await registerThisPhone();
        return;
      }
      if (state !== 'undetermined' || !may_ask) {
        return;
      }
      const asked = await AsyncStorage.getItem(pushAskedKey(user_id)).catch(() => 'yes');
      if (active && !asked) {
        setAsking(true);
      }
    }

    const timer = setTimeout(() => check(true), prompt_delay_ms);
    const app_state = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        check(false);
      }
    });
    const stop_token = listenForTokenChanges(() => check(false));
    return () => {
      active = false;
      clearTimeout(timer);
      app_state.remove();
      stop_token();
      stop_logout();
      setAsking(false);
    };
  }, [user_id]);

  // the app icon's number is the unread messages, the API's unreadCount on each conversation added up
  const unread_total = messages ? messages.unread_total || 0 : 0;
  useEffect(() => {
    if (user_id && isPushSupported()) {
      setBadge(unread_total);
    }
  }, [user_id, unread_total]);

  // closes the explanation, remembers it was shown, and only then shows the system prompt if they said yes
  async function finishAsking(allow) {
    setAsking(false);
    if (user_id) {
      await AsyncStorage.setItem(pushAskedKey(user_id), 'yes').catch(() => null);
    }
    if (allow && (await askPermission())) {
      await registerThisPhone();
    }
  }

  // only drawn while it's up, it sits outside the navigator (and its safe area) the rest of the time
  const shows_prompt = asking && signed_in && !(lock && lock.locked);
  if (!shows_prompt) {
    return null;
  }
  return (
    <PushPromptSheet
      visible
      role={user ? user.role : 'owner'}
      onAllow={() => finishAsking(true)}
      onLater={() => finishAsking(false)}
    />
  );
}

export default PushManager;
