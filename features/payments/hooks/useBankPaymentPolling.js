import { useEffect, useRef, useState } from 'react';
import { isBankPaymentMoving, bank_poll_ms, bank_poll_limit_ms } from '../utils/stripeHelpers';

// Phase 4: while a bank payment is pending or processing and its screen is open, ask the server about it
// every few seconds for up to a minute, then stop and say it will update on its own (the socket and pushes
// keep it current after that). refetch is the ledger store's ensurePayment, navigation is the screen's own
// (its focus and blur say whether the screen is showing). gives back { checking, gave_up }
export function useBankPaymentPolling(payment, refetch, navigation) {
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    if (!navigation || !navigation.addListener) {
      return undefined;
    }
    const stop_focus = navigation.addListener('focus', () => setFocused(true));
    const stop_blur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      if (typeof stop_focus === 'function') {
        stop_focus();
      }
      if (typeof stop_blur === 'function') {
        stop_blur();
      }
    };
  }, [navigation]);
  const moving = isBankPaymentMoving(payment);
  const [gave_up, setGaveUp] = useState(false);
  const refetch_ref = useRef(refetch);
  useEffect(() => {
    refetch_ref.current = refetch;
  });
  const payment_id = payment ? payment.id : null;

  useEffect(() => {
    if (!moving || !focused || !payment_id || gave_up) {
      return undefined;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started >= bank_poll_limit_ms) {
        clearInterval(timer);
        setGaveUp(true);
        return;
      }
      Promise.resolve(refetch_ref.current(payment_id)).catch(() => {});
    }, bank_poll_ms);
    return () => clearInterval(timer);
  }, [moving, focused, payment_id, gave_up]);

  return { checking: moving && focused && !gave_up, gave_up: moving && gave_up };
}
