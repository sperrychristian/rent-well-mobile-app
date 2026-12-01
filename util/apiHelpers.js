// pure helpers for talking to the backend, no network or storage in here so they're easy to test

// what the app shows for each error code, the server's own message is a fallback since it's not meant for users
const friendly_messages = {
  NO_ACTIVE_TENANCY: 'Your tenancy has ended, so this is read-only now.',
  TENANCY_EXISTS: 'That tenant already lives in that unit.',
  TENANCY_ENDED: 'That tenancy has already ended.',
  INVALID_END_DATE:
    "The move-out date can't be before they moved in or more than 30 days from today.",
  INVITE_USED: 'A tenant already signed up with that invite, so it can no longer be changed.',
  PROPERTY_HAS_ACTIVE_TENANCY:
    'This property still has tenants living there. Move them or end their tenancies first.',
  PROPERTY_HAS_OPEN_WORK_ORDERS:
    'This property still has open work orders. Resolve them first, then delete it.',
  INVALID_CREDENTIALS: 'Invalid email or password.',
  EMAIL_TAKEN: 'An account with that email already exists. Try logging in instead.',
  INVITE_INVALID:
    "That invite code doesn't work. It may be used or expired, ask your landlord for a new one.",
  RATE_LIMITED: 'Too many tries. Wait a few minutes and try again.',
  REFRESH_TOKEN_INVALID: 'Your session ended. Please log in again.',
  UNAUTHORIZED: 'Your session ended. Please log in again.',
  FORBIDDEN: "Your account can't do that.",
  NOT_FOUND: "That couldn't be found. It may have been removed.",
  ATTACHMENT_INVALID: "The photo didn't upload. Try attaching it again.",
  PAYLOAD_TOO_LARGE: 'That file is too large.',
  INVALID_CURSOR: "Couldn't load older messages. Pull to refresh and try again.",
  WORK_ORDER_NOT_OPEN: 'Photos can only be added while the request is still open.',
  PHOTO_LIMIT: 'A request can have up to 10 photos.',
  NO_TENANCY: "Your account isn't linked to a rental yet. Ask your landlord for an invite.",
  TENANCY_REQUIRED: 'Pick which rental this request is for.',
  INVALID_STATUS_TRANSITION: "That status change isn't allowed.",
  PAYMENT_NOT_PENDING: 'That payment was already confirmed or rejected. Pull to refresh.',
  PAYMENT_NOT_VOIDABLE:
    'Only a confirmed payment you recorded can be voided. Reject a claim instead.',
  ALREADY_VOIDED: 'That charge was already voided.',
  REFUND_EXCEEDS_PAYMENTS:
    "That's more than this tenant has paid in. Void the refund first, or lower the amount.",
  IDEMPOTENCY_KEY_CONFLICT:
    'That payment was already saved with different details. Close the form and try again.',
  LATE_FEE_EXISTS: 'That rent already has its late fee.',
  INVALID_PAID_ON: "The date paid can't be in the future or more than a year ago.",
  INVALID_DUE_DATE: 'The due date has to be within a year of today.',
  INVALID_START_DATE: 'The start date has to be within a year of today.',
  INVALID_LEASE_DATES:
    'Lease dates have to be within 20 years, and a renewal has to end after today and after the current end.',
  LATE_FEE_EXCEEDS_RENT: "The new rent can't be less than the late fee. Lower the late fee first.",
  NO_LEASE: 'There is no lease to renew yet. Set the lease first.',
  NO_RENT_SCHEDULE: 'This tenant has no rent schedule, so the rent can only change from Payments.',
  INVALID_SPENT_ON: "The date can't be in the future or before 2000.",
  WORK_ORDER_PROPERTY_MISMATCH: 'That work order is at a different property than this expense.',
  DUPLICATE_CLIENT_ID: 'That expense was listed twice.',
  NOTHING_OWED:
    "This tenant doesn't owe anything right now, so there's nothing to remind them about.",
  REMINDER_TOO_SOON: 'You can send one reminder every 24 hours.',
  INTERNAL_ERROR: 'Something went wrong on the server. Try again in a moment.',
  NETWORK_ERROR: "Can't reach the server. Check your connection and try again.",
  TIMEOUT: 'The server took too long to answer. Check your connection and try again.',
  NOT_CONFIGURED:
    'The server address is missing. Add EXPO_PUBLIC_API_BASE_URL to .env, then restart Expo with npx expo start -c.',
  MAINTENANCE: 'Rent Well is down for a short update. Try again in a few minutes.',
  TOKEN_INVALID: 'Your session ended. Please log in again.',
  SERVER_ERROR: 'Something went wrong on the server. Try again in a moment.',
  VALIDATION_ERROR: 'Check the form and try again.',
  // Phase 3: sign-in methods and account deletion, the codes from rent-well-api's API.md
  ACCOUNT_EXISTS:
    'You already have a Rent Well account with that email. Log in with your password, then link this sign in from Settings.',
  LAST_LOGIN_METHOD:
    "That's your only way to sign in, so it can't be removed. Link another one first.",
  PASSWORD_REQUIRED: 'Enter your current password to link this sign in.',
  INVALID_CURRENT_PASSWORD: "That password isn't right.",
  IDENTITY_IN_USE:
    'That Google or Apple account is already linked to a different Rent Well account.',
  PROVIDER_ALREADY_LINKED:
    'You already have a different account of that kind linked. Unlink it first, then link this one.',
  EMAIL_REQUIRED:
    "That sign in didn't share an email, so there's nothing to make the account with. Try another way to sign in.",
  SIGNUP_TOKEN_INVALID: 'That sign up took too long and expired. Start again from Log In.',
  OWNER_HAS_ACTIVE_TENANCIES:
    'You still have tenants living in your properties. End their tenancies first, then delete your account.',
  UNSETTLED_PAYMENTS:
    "A payment is still waiting, either a tenant's claim to confirm or a bank payment that hasn't cleared. Try again once it's settled.",
  INVALID_ID_TOKEN: "That sign in couldn't be checked. Try again.",
};

// the friendly words for a code, for errors the app makes itself (no network, a timeout, no address)
export function apiMessage(code) {
  return friendly_messages[code] || friendly_messages.SERVER_ERROR;
}

// every error from the api turns into one of these, so screens can read code, message, and field_errors the same way
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details || [];
    // one message per field, so a form can show it right under the box that's wrong
    this.field_errors = {};
    this.details.forEach((detail) => {
      if (detail.path && !this.field_errors[detail.path]) {
        this.field_errors[detail.path] = detail.message;
      }
    });
  }
}

// turns a failed response into an ApiError, the body can be missing or not even JSON when a proxy or crash answers
export function parseApiError(status, body) {
  const error = body && typeof body === 'object' ? body.error : null;
  if (!error || typeof error.code !== 'string') {
    // a 503 with no error body is the load balancer saying the server is down for an update
    if (status === 503) {
      return new ApiError(status, 'MAINTENANCE', friendly_messages.MAINTENANCE);
    }
    if (status >= 500) {
      return new ApiError(status, 'SERVER_ERROR', friendly_messages.INTERNAL_ERROR);
    }
    return new ApiError(status, 'UNKNOWN_ERROR', 'Something went wrong (error ' + status + ').');
  }

  const details = Array.isArray(error.details) ? error.details : [];
  if (error.code === 'VALIDATION_ERROR') {
    const detail_messages = details.map((detail) => detail.message).filter(Boolean);
    const message =
      detail_messages.length > 0 ? detail_messages.join('\n') : error.message || 'Check the form.';
    return new ApiError(status, error.code, message, details);
  }

  const message = friendly_messages[error.code] || error.message || 'Something went wrong.';
  const api_error = new ApiError(status, error.code, message, details);
  // REMINDER_TOO_SOON sends its details as an object ({ canSendAt }), so it's kept here as is
  if (error.details && !Array.isArray(error.details) && typeof error.details === 'object') {
    api_error.info = error.details;
  }
  return api_error;
}

// fetch throws when the server can't be reached at all, this gives that the same shape as a server error
export function networkError() {
  return new ApiError(0, 'NETWORK_ERROR', friendly_messages.NETWORK_ERROR);
}

// wraps an async function so callers that come in while one call is running all share that same call
// the refresh uses this so parallel 401s never send the same refresh token twice
export function createSingleFlight(run) {
  let in_flight = null;
  return function shared() {
    if (!in_flight) {
      in_flight = Promise.resolve()
        .then(run)
        .finally(() => {
          in_flight = null;
        });
    }
    return in_flight;
  };
}

// builds ?a=1&b=2 and skips anything empty, so an unused cursor never gets sent
export function buildQuery(query) {
  if (!query) {
    return '';
  }
  const parts = Object.keys(query)
    .filter((key) => query[key] !== null && query[key] !== undefined && query[key] !== '')
    .map((key) => encodeURIComponent(key) + '=' + encodeURIComponent(String(query[key])));
  return parts.length > 0 ? '?' + parts.join('&') : '';
}
