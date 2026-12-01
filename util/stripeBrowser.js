// opens a Stripe page (onboarding, Checkout, the Express dashboard) in an in-app browser that closes on its own
// when Stripe sends the person back to one of the app's rentwell:// links
// the app never trusts what the link says: after the browser closes, the screen asks the server again
import * as WebBrowser from 'expo-web-browser';

// the return links rent-well-api is set up with (its STRIPE_RETURN_URL, STRIPE_REFRESH_URL, and
// STRIPE_CHECKOUT_RETURN_URL), the app's scheme is rentwell in app.json
export const stripe_return_url = 'rentwell://stripe/return';
export const stripe_refresh_url = 'rentwell://stripe/refresh';
export const checkout_return_url = 'rentwell://payments/checkout';

// gives back { closed_by: 'redirect' | 'user' | 'failed', url } (url only on a redirect)
export async function openStripePage(url, return_url) {
  try {
    const result = await WebBrowser.openAuthSessionAsync(url, return_url);
    if (result && result.type === 'success') {
      return { closed_by: 'redirect', url: result.url || '' };
    }
    return { closed_by: 'user', url: '' };
  } catch {
    console.log('Could not open the Stripe page');
    return { closed_by: 'failed', url: '' };
  }
}

// the dashboard has no return link, it just opens
export async function openStripeDashboard(url) {
  try {
    await WebBrowser.openBrowserAsync(url);
    return true;
  } catch {
    return false;
  }
}

// true when Stripe sent the owner to the refresh link (the onboarding link ran out before they finished)
export function isRefreshRedirect(result) {
  return !!result && result.closed_by === 'redirect' && result.url.startsWith(stripe_refresh_url);
}
