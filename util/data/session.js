// who is signed in, for the data modules: the old server read this from the token, here AuthContext sets it
// a landlord's records are scoped by their own id, a tenant's by their id and their landlord's (ownerId)
let current_user = null;

// remembers who's signed in for the data modules
export function setSessionUser(user) {
  current_user = user || null;
}

// who's signed in, or null
export function sessionUser() {
  return current_user;
}
