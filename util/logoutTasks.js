// things that have to happen on log out while the token still works (unregister this phone's push token,
// sign out of Google), registered by the module that owns them so AuthContext doesn't import each one
// every task runs, a task that fails or hangs never stops the log out
const tasks = new Map();

export const logout_task_timeout_ms = 4000;

// name keeps a module from adding itself twice, gives back a function that removes it
export function addLogoutTask(name, task) {
  tasks.set(name, task);
  return () => {
    if (tasks.get(name) === task) {
      tasks.delete(name);
    }
  };
}

// gives a log out task a few seconds, then moves on without it
function withTimeout(promise) {
  let timer = null;
  const limit = new Promise((resolve) => {
    timer = setTimeout(resolve, logout_task_timeout_ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// runs every log out task at once, a failing one never stops the log out
export async function runLogoutTasks() {
  const running = Array.from(tasks.entries()).map(async ([name, task]) => {
    try {
      await withTimeout(Promise.resolve().then(task));
    } catch {
      console.log('A log out step failed: ' + name);
    }
  });
  await Promise.all(running);
}

// for the tests
export function clearLogoutTasks() {
  tasks.clear();
}
