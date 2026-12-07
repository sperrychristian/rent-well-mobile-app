// sign-in methods and account deletion on rent-well-api (API.md, Sign in with Google and Apple)
import { api } from '../api';

// the server's { hasPassword, identities } in the app's shape:
// { has_password, identities: [{ provider, email, is_private_email, created_at }] }
export function fromApiIdentities(data) {
  const value = data || {};
  return {
    has_password: !!value.hasPassword,
    identities: (value.identities || []).map((identity) => ({
      provider: identity.provider,
      email: identity.email || '',
      is_private_email: !!identity.isPrivateEmail,
      created_at: identity.createdAt || null,
    })),
  };
}

// which sign-in methods are linked to this account
export async function getIdentities() {
  return fromApiIdentities(await api.get('/me/identities'));
}

// the first try goes without a password: the server doesn't need one when Google's verified email is the
// account's own. When it does, it answers 400 PASSWORD_REQUIRED and the screen asks and tries again
// all three answer with the new list, so the card never has to reload it
export async function linkGoogle(id_token, current_password) {
  const body = { idToken: id_token };
  if (current_password) {
    body.currentPassword = current_password;
  }
  return fromApiIdentities(await api.post('/me/identities/google', body));
}

// an Apple relay address never counts as the account's email, so a password account is always asked
export async function linkApple(credential, current_password) {
  const body = { identityToken: credential.identityToken, rawNonce: credential.rawNonce };
  if (credential.authorizationCode) {
    body.authorizationCode = credential.authorizationCode;
  }
  if (current_password) {
    body.currentPassword = current_password;
  }
  return fromApiIdentities(await api.post('/me/identities/apple', body));
}

// 409 LAST_LOGIN_METHOD when it's the only way left to sign in, unlinking Apple also revokes it at Apple
export async function unlinkIdentity(provider) {
  return fromApiIdentities(await api.delete('/me/identities/' + encodeURIComponent(provider)));
}

// 204, or 409 OWNER_HAS_ACTIVE_TENANCIES or UNSETTLED_PAYMENTS
export function deleteAccount() {
  return api.delete('/me');
}
