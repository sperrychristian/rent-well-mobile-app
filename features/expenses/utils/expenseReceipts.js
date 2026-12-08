// final demo pass: receipt photos on expenses again. they were hidden in real mode since milestone 2 (Firebase
// had no Storage), and the API move never turned them back on even though rent-well-api keeps one receiptKey
// per expense. these are the pure pieces the form and ExpensesContext share
import { isReceiptKey } from './expenseApi';

// the server keeps one receipt per expense, the phone's own list (the demo) can hold as many as you like
export function maxReceipts(is_remote) {
  return is_remote ? 1 : Infinity;
}

// the words for a turned down camera or library, said for receipts instead of a repair
export function receiptDeniedMessage(source, can_ask_again) {
  const base =
    source === 'camera'
      ? 'Rent Well needs the camera to take a photo of the receipt. ' +
        'You can still choose one from your library, or save the expense without it.'
      : 'Rent Well needs your photo library to attach a receipt you already took. ' +
        'You can still take a new photo, or save the expense without it.';
  return can_ask_again
    ? base
    : base + ' Access was turned off, so turn it on for Rent Well in Settings.';
}

// what to send for the receipts on the form: the key already on the server (kept as it is), and a photo on
// the phone that still has to go up after the save. only the first receipt counts in real mode
export function receiptPlan(receipts) {
  const first = (receipts || [])[0];
  if (!first) {
    return { receipt_key: null, local_uri: null };
  }
  if (isReceiptKey(first)) {
    return { receipt_key: first, local_uri: null };
  }
  return { receipt_key: null, local_uri: first };
}
