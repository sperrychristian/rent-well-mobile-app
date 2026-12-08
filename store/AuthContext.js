import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { setSessionUser } from '../util/data/session';
import {
  login as loginRequest,
  createOwner,
  createTenant,
  refreshSession,
  revokeSession,
  getMe,
  sessionUserFrom,
  AuthError,
  isRejectedRefresh,
  googleSignIn,
  appleSignIn,
  completeSocialSignUp as completeSocialRequest,
} from '../util/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  signInWithGoogle as googleSheet,
  signOutOfGoogle,
  isGoogleCancel,
} from '../util/googleAuth';
import {
  signInWithApple as appleSheet,
  isAppleCancel,
  isAppleCredentialRevoked,
  apple_user_key,
} from '../util/appleAuth';
import { saveSession, readSession, clearSession } from '../util/sessionStorage';
import {
  setAuthToken,
  clearAuthToken,
  setTokenRefresher,
  needsRefresh,
  forceRefresh,
} from '../util/authToken';
import { resetTo } from '../util/navigationRef';
import { runLogoutTasks, addLogoutTask } from '../util/logoutTasks';
import { updateSocketToken } from '../util/socket';
import { setCrashUser } from '../util/crashReporting';

const AuthContext = createContext(null);

// assignment 12: the token lives here (app-wide state), the lecture's AuthContext had token, isAuthenticated,
// authenticate(token) and logout(), this one keeps those and adds the user record, the refresh, and the restore
// the Express API move: the session saved on the phone is { accessToken, refreshToken, expiresAt,
// refreshExpiresAt, user }, util/sessionStorage.js, and every token comes from rent-well-api's /auth routes

// owners land on the existing dashboard and tenants get their own home
export function homeRouteFor(user) {
  return user && user.role === 'tenant' ? 'TenantHome' : 'Dashboard';
}

// I keep the signed-in user and session here and hand out log in, sign up, and log out
export function AuthProvider(props) {
  // restoring until the saved session has been read, then signed_in or signed_out
  const [status, setStatus] = useState('restoring');
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  // set when the session ran out on its own, so the app opens on Login with a note instead of Welcome
  const [session_expired, setSessionExpired] = useState(false);
  // set by log out, so the app comes back on Login instead of Welcome
  const [opens_on_login, setOpensOnLogin] = useState(false);
  // the newest session for the refresh, which can run from util/api.js at any moment
  const session_ref = useRef(null);
  // Phase 3: a Google or Apple sign in with no Rent Well account yet waits here for Finish setup
  // { provider, signup_token, email, name }, only ever in memory, never saved on the phone
  const [pending_social, setPendingSocial] = useState(null);
  // a one-time line Login shows (like "that sign up expired"), cleared once it's been read
  const [auth_notice, setAuthNotice] = useState('');

  // step 1: the data modules read who's signed in from here, so it changes together with the state
  // the token goes to util/api.js and the user to the data modules before the state changes,
  // so no provider ever loads without them
  function applySession(next) {
    session_ref.current = next;
    setAuthToken(next.accessToken, next.expiresAt);
    setSessionUser(next.user);
    // Phase 6: a crash report only carries the account id
    setCrashUser(next.user.id);
    setSession(next);
    setUser(next.user);
    setStatus('signed_in');
    setSessionExpired(false);
    setOpensOnLogin(false);
    saveSession(next).catch(() => console.log('Could not save the session on this phone'));
    return next.user;
  }

  // the lecture's authenticate: takes a session (with its user) and signs in with it
  function authenticate(next) {
    return applySession(next);
  }

  // forgets everything in memory and on the phone, expired says whether Login shows the "session ended" note
  async function signOutLocal(expired) {
    session_ref.current = null;
    clearAuthToken();
    setSessionUser(null);
    setCrashUser(null);
    setSession(null);
    setUser(null);
    setStatus('signed_out');
    setSessionExpired(expired);
    await clearSession();
  }

  // step 2: trade the refresh token for a new session, util/api.js calls this through util/authToken.js
  // refresh tokens are single use, so the new one is saved before anything else can use it
  // turned down for good means sign out and go to Login with the note, a network failure keeps the session
  async function refresh() {
    const saved = session_ref.current;
    if (!saved) {
      throw new AuthError('REFRESH_TOKEN_INVALID', 401);
    }
    try {
      const fresh = await refreshSession(saved.refreshToken);
      // the refresh sends a fresh user too, but it doesn't have a tenant's rentals, so the old extras stay
      const next = { ...saved, ...fresh, user: { ...saved.user, ...fresh.user } };
      session_ref.current = next;
      setAuthToken(next.accessToken, next.expiresAt);
      // an open socket reconnects with the new token next time (Phase 2)
      updateSocketToken(next.accessToken);
      setSession(next);
      // profile photos: the refresh brings a freshly signed photo url, so the user in state takes it too
      setSessionUser(next.user);
      setUser(next.user);
      await saveSession(next).catch(() => console.log('Could not save the refreshed session'));
      return next.accessToken;
    } catch (error) {
      if (isRejectedRefresh(error) && session_ref.current === saved) {
        await signOutLocal(true);
        resetTo('Login');
      }
      throw error;
    }
  }

  // the refresh function always reads the newest session from the ref, so handing it over once is enough
  const refresh_ref = useRef(refresh);
  useEffect(() => {
    refresh_ref.current = refresh;
  });
  useEffect(() => {
    setTokenRefresher(() => refresh_ref.current());
    return () => setTokenRefresher(null);
  }, []);

  // Phase 3: log out also signs out of Google (so the account picker shows next time) and forgets the
  // Apple id the launch check uses
  useEffect(() => {
    const stop_google = addLogoutTask('google', signOutOfGoogle);
    const stop_apple = addLogoutTask('apple', () => AsyncStorage.removeItem(apple_user_key));
    return () => {
      stop_google();
      stop_apple();
    };
  }, []);

  useEffect(() => {
    // signs out if Apple says this account's credential was revoked
    async function checkAppleCredential() {
      try {
        const apple_user = await AsyncStorage.getItem(apple_user_key);
        if (apple_user && (await isAppleCredentialRevoked(apple_user)) && session_ref.current) {
          await runLogoutTasks();
          await signOutLocal(true);
          resetTo('Login');
        }
      } catch {
        console.log('Could not check the Apple sign in');
      }
    }

    // I sign in with the saved user right away so the app opens even offline, then check the session in the background
    async function restoreSession() {
      const saved = await readSession();
      if (!saved || !saved.user || !saved.user.id) {
        setStatus('signed_out');
        return;
      }
      applySession(saved);
      // a token that ran out gets refreshed now, a network failure just waits for the next request
      if (needsRefresh(saved.expiresAt)) {
        try {
          await forceRefresh();
        } catch (error) {
          if (isRejectedRefresh(error)) {
            return;
          }
        }
      }
      // Phase 3: someone who signed in with Apple and then stopped using it in iOS Settings is signed out,
      // best effort, it never holds up the launch (it runs after the app already opened signed in)
      checkAppleCredential();
      try {
        const fresh = await getMe();
        if (session_ref.current === null) {
          return;
        }
        applySession({ ...session_ref.current, user: sessionUserFrom(fresh) });
      } catch (error) {
        // the account is gone on the server, so this session can't be used anymore
        if (error.code === 'UNAUTHORIZED' && session_ref.current !== null) {
          await signOutLocal(true);
          resetTo('Login');
          return;
        }
        console.log('Could not check the saved account', error.code);
      }
    }
    restoreSession();
  }, []);

  // step 3: log in with email and password, the API hands back the user and both tokens in one answer
  async function login(email, password) {
    const fresh = await loginRequest(email.trim(), password);
    return applySession(fresh);
  }

  // fields: name, email, password
  async function registerOwner(fields) {
    const fresh = await createOwner({ ...fields, email: fields.email.trim() });
    return applySession(fresh);
  }

  // fields: invite_code, name, email, password
  async function registerTenant(fields) {
    const fresh = await createTenant({ ...fields, email: fields.email.trim() });
    return applySession(fresh);
  }

  // step 4: log out forgets the token in memory and on the phone, and the app comes back on Login
  // the logout tasks (push token, Google) run first while the token still works, then the server revokes
  // the refresh token. neither one can stop the log out, a failure only gets noted
  async function logout() {
    const saved = session_ref.current;
    await runLogoutTasks();
    if (saved) {
      try {
        await revokeSession(saved.refreshToken);
      } catch (error) {
        console.log('Could not revoke the session on the server', error.code);
      }
    }
    // set in the same update as the sign out, so the fresh navigator already opens on Login
    setOpensOnLogin(true);
    await signOutLocal(false);
  }

  // a sign in method that hands back a whole session (Google, Apple, Finish setup) uses this, Phase 3
  function signInWithSession(fresh) {
    return applySession(fresh);
  }

  // Phase 3: what a social sign in gives the screen back: { user } when it signed in, { needs_profile }
  // when Finish setup has to come next, or { cancelled } when the person closed the sheet (no message)
  function socialOutcome(result, provider) {
    if (result.needs_profile) {
      setPendingSocial({
        ...result.needs_profile,
        provider: result.needs_profile.provider || provider,
      });
      return { needs_profile: true };
    }
    return { user: applySession(result.session) };
  }

  // opens Google sign in and trades its token for a Rent Well session
  async function signInWithGoogle() {
    let google;
    try {
      google = await googleSheet();
    } catch (error) {
      if (isGoogleCancel(error)) {
        return { cancelled: true };
      }
      throw error;
    }
    return socialOutcome(await googleSignIn(google.idToken), 'google');
  }

  // opens Sign in with Apple and trades its credential for a Rent Well session
  async function signInWithApple() {
    let credential;
    try {
      credential = await appleSheet();
    } catch (error) {
      if (isAppleCancel(error)) {
        return { cancelled: true };
      }
      throw error;
    }
    const outcome = socialOutcome(await appleSignIn(credential), 'apple');
    if (credential.user) {
      AsyncStorage.setItem(apple_user_key, credential.user).catch(() => {});
    }
    return outcome;
  }

  // Finish setup: fields are { role, name, invite_code }, the signup token comes from memory
  // an expired token clears it and sends the person back to Login with a line saying so
  async function completeSocialSignUp(fields) {
    if (!pending_social) {
      throw new AuthError('SIGNUP_TOKEN_INVALID', 401);
    }
    try {
      const fresh = await completeSocialRequest({
        ...fields,
        signup_token: pending_social.signup_token,
      });
      setPendingSocial(null);
      return applySession(fresh);
    } catch (error) {
      if (error.code === 'SIGNUP_TOKEN_INVALID') {
        setPendingSocial(null);
        setAuthNotice(error.message);
      }
      throw error;
    }
  }

  // drops a half-finished Google or Apple sign up
  function cancelSocialSignUp() {
    setPendingSocial(null);
  }

  // the account was deleted on the server, so everything local goes and the app opens on Welcome
  // (the logout tasks sign out of Google, forget the Apple id, and unregister push, then every key saved
  // for this account on the phone is removed)
  async function forgetAccount() {
    const user_id =
      session_ref.current && session_ref.current.user ? session_ref.current.user.id : null;
    await runLogoutTasks();
    if (user_id) {
      try {
        const keys = await AsyncStorage.getAllKeys();
        const mine = keys.filter((key) => key.endsWith('_' + user_id));
        if (mine.length > 0) {
          await AsyncStorage.multiRemove(mine);
        }
      } catch {
        console.log('Could not clear everything saved for the account');
      }
    }
    await signOutLocal(false);
  }

  // Phase 5: a lease or tenancy push changes a tenant's homes, which come with GET /me, so this reloads them
  // a failure keeps the user already loaded
  async function reloadUser() {
    if (!session_ref.current) {
      return;
    }
    try {
      const fresh = await getMe();
      if (session_ref.current) {
        applySession({ ...session_ref.current, user: sessionUserFrom(fresh) });
      }
    } catch {
      console.log('Could not reload the account');
    }
  }

  // profile photos: changes the signed-in user in place (a new photo url, or null after Remove), so the
  // photo shows everywhere right away. the url is left out of what's saved, see util/sessionStorage.js
  function updateUser(changes) {
    const saved = session_ref.current;
    if (!saved) {
      return;
    }
    const next = { ...saved, user: { ...saved.user, ...changes } };
    session_ref.current = next;
    setSessionUser(next.user);
    setSession(next);
    setUser(next.user);
    saveSession(next).catch(() => console.log('Could not save the session on this phone'));
  }

  // profile photos: the photo urls run out after 5 minutes, so coming back to the app after a while
  // reloads the user for a fresh one. only from the background, the Face ID sheet makes the app inactive
  // without it ever leaving
  const reload_user_ref = useRef(reloadUser);
  useEffect(() => {
    reload_user_ref.current = reloadUser;
  });
  useEffect(() => {
    let last_state = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next_state) => {
      if (last_state === 'background' && next_state === 'active' && session_ref.current) {
        reload_user_ref.current();
      }
      last_state = next_state;
    });
    return () => subscription.remove();
  }, []);

  const value = {
    status,
    user,
    session_expired,
    opens_on_login,
    role: user ? user.role : null,
    token: session ? session.accessToken : null,
    isAuthenticated: status === 'signed_in' && !!session,
    authenticate,
    refresh,
    login,
    registerOwner,
    registerTenant,
    logout,
    signInWithSession,
    forgetAccount,
    signInWithGoogle,
    signInWithApple,
    completeSocialSignUp,
    cancelSocialSignUp,
    pending_social,
    auth_notice,
    clearAuthNotice: () => setAuthNotice(''),
    reloadUser,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{props.children}</AuthContext.Provider>;
}

// screens call this for the signed-in user and the login and logout actions
export function useAuth() {
  return useContext(AuthContext);
}
