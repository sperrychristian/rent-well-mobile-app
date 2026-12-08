// Phase 5: the words on Settings, Notifications (pure, so the tests can check every case)

// one switch per server category, worded for the role. tenants never get work order requests from others,
// and owners never get rent reminders, but both switches stay so the choice follows them across roles
export function preferenceRows(role) {
  const is_owner = role === 'owner';
  return [
    {
      key: 'messages',
      label: 'Messages',
      detail: is_owner ? 'New messages from tenants.' : 'New messages from your landlord.',
    },
    {
      key: 'workOrders',
      label: is_owner ? 'Work orders' : 'Repair requests',
      detail: is_owner
        ? 'New requests from tenants. Emergencies always come through right away.'
        : 'When work starts on your request, or it gets resolved.',
    },
    {
      key: 'payments',
      label: 'Payments',
      detail: is_owner
        ? 'Rent that comes in, "I paid" claims, and bank payment setup.'
        : 'When a payment is confirmed, goes through, or is refunded.',
    },
    {
      key: 'rentReminders',
      label: is_owner ? 'Overdue rent' : 'Rent reminders',
      detail: is_owner
        ? 'A daily note while any rent is overdue.'
        : 'A few days before rent is due, and when it runs late.',
    },
    {
      key: 'lease',
      label: is_owner ? 'Leases' : 'Lease and home',
      detail: is_owner
        ? 'Leases ending soon.'
        : 'Lease changes, renewals, and changes to your home.',
    },
  ];
}

// what the phone's permission card says, reason is pushUnavailableReason() from util/push.js
export function permissionWords(permission, reason) {
  if (permission === 'loading') {
    return { title: 'Checking...', detail: '' };
  }
  if (permission === 'granted') {
    return {
      title: 'Notifications are on',
      detail: 'Nothing non-urgent comes between 9pm and 8am your time.',
    };
  }
  if (permission === 'denied') {
    return {
      title: 'Notifications are off for Rent Well',
      detail: 'Turn them on in iPhone Settings, Rent Well, Notifications.',
    };
  }
  if (permission === 'undetermined') {
    return {
      title: "You haven't turned them on yet",
      detail: 'Rent Well only asks once, when you tap the button.',
    };
  }
  const why = {
    simulator: "A simulator can't get push notifications. Try it on a phone.",
    expo_go: "Expo Go can't get Rent Well notifications. They work in the Rent Well app build.",
    no_project: "This build isn't set up for notifications yet.",
    disabled: "This build of Rent Well doesn't send push notifications.",
  };
  return {
    title: "This phone can't get notifications here",
    detail: why[reason] || "Push notifications aren't available here.",
  };
}

// the toast after Send test notification
export function testPushWords(devices) {
  if (!devices) {
    return 'No phones are set up yet. Turn on notifications first.';
  }
  return devices === 1 ? 'Sent to 1 phone.' : 'Sent to ' + devices + ' phones.';
}
