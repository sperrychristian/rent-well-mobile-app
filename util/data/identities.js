// sign-in methods and account deletion on rent-well-api (Phase 3, the contract summary in docs/BUILD_PROMPT.md,
// the API repo doesn't have these routes yet)
import { api } from '../api';

// { has_password, identities: [{ provider, email, is_private_email, created_at }] }
export async function getIdentities() {
  const data = await api.get('/me/identities');
  return {
    has_password: !!data.hasPassword,
    identities: (data.identities || []).map((identity) => ({
      provider: identity.provider,
      email: identity.email || '',
      is_private_email: !!identity.isPrivateEmail,
      created_at: identity.createdAt || null,
    })),
  };
}

// current_password is only sent when the account has one (the API asks for it so a stolen phone can't add a way in)
export function linkGoogle(id_token, current_password) {
  const body = { idToken: id_token };
  if (current_password) {
    body.currentPassword = current_password;
  }
  return api.post('/me/identities/google', body);
}

export function linkApple(credential, current_password) {
  const body = { identityToken: credential.identityToken, rawNonce: credential.rawNonce };
  if (credential.authorizationCode) {
    body.authorizationCode = credential.authorizationCode;
  }
  if (current_password) {
    body.currentPassword = current_password;
  }
  return api.post('/me/identities/apple', body);
}

// the API refuses to take away the last way to sign in
export function unlinkIdentity(provider) {
  return api.delete('/me/identities/' + encodeURIComponent(provider));
}

// deletes (or anonymizes) the account, refused for a landlord with active tenancies or unsettled payments
export function deleteAccount() {
  return api.delete('/me');
}
