import {
  connectSocket,
  disconnectSocket,
  setSocketFactory,
  onSocketEvent,
  socketStatus,
  isSocketConnected,
  joinConversation,
  leaveConversation,
  updateSocketToken,
  failed_after_tries,
} from './socket';
import { setAuthToken, clearAuthToken, setTokenRefresher } from './authToken';

// util/socket.js with a pretend socket.io: the token on the handshake, the backoff settings, the one
// refresh on UNAUTHORIZED, the rejoin after a reconnect, 'failed' after a few tries, and the event bus

function fakeSocket() {
  const handlers = {};
  let any = null;
  const socket = {
    auth: null,
    emitted: [],
    on: jest.fn((name, handler) => {
      handlers[name] = handler;
    }),
    onAny: jest.fn((handler) => {
      any = handler;
    }),
    emit: jest.fn((name, payload, ack) => {
      socket.emitted.push({ name, payload });
      if (ack) {
        ack({ ok: true });
      }
    }),
    connect: jest.fn(),
    disconnect: jest.fn(),
    removeAllListeners: jest.fn(),
    fire: (name, payload) => handlers[name] && handlers[name](payload),
    fireAny: (name, payload) => any && any(name, payload),
  };
  return socket;
}

let created;
let factory;

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.rent-well.test';
  setAuthToken('access-1', Date.now() + 10 * 60 * 1000);
  created = [];
  factory = jest.fn((url, options) => {
    const socket = fakeSocket();
    socket.url = url;
    socket.options = options;
    socket.auth = options.auth;
    created.push(socket);
    return socket;
  });
  setSocketFactory(factory);
});

afterEach(() => {
  disconnectSocket();
  setSocketFactory(null);
  setTokenRefresher(null);
  clearAuthToken();
});

test('the token goes on the handshake, over websocket, with a backoff', () => {
  connectSocket();
  expect(factory).toHaveBeenCalledTimes(1);
  const [url, options] = factory.mock.calls[0];
  expect(url).toBe('https://api.rent-well.test');
  expect(options.auth).toEqual({ token: 'access-1' });
  expect(options.transports).toEqual(['websocket']);
  expect(options.reconnection).toBe(true);
  expect(options.reconnectionDelayMax).toBeGreaterThan(options.reconnectionDelay);
  expect(socketStatus()).toBe('connecting');
});

test('signed out (no token) never opens a socket', () => {
  clearAuthToken();
  connectSocket();
  expect(factory).not.toHaveBeenCalled();
  expect(socketStatus()).toBe('off');
});

test('connect says so to the listeners, and an open thread is joined again after a reconnect', () => {
  const heard = [];
  const stop_status = onSocketEvent('status', (value) => heard.push(value));
  const stop_connect = onSocketEvent('connect', () => heard.push('connect event'));
  connectSocket();
  joinConversation('c1');
  const socket = created[0];
  expect(socket.emitted).toHaveLength(0);
  socket.fire('connect');
  expect(isSocketConnected()).toBe(true);
  expect(socket.emitted).toEqual([
    { name: 'conversation:join', payload: { conversationId: 'c1' } },
  ]);
  socket.fire('disconnect');
  socket.fire('connect');
  expect(socket.emitted.filter((item) => item.name === 'conversation:join')).toHaveLength(2);
  leaveConversation('c1');
  expect(socket.emitted.at(-1)).toEqual({
    name: 'conversation:leave',
    payload: { conversationId: 'c1' },
  });
  expect(heard).toEqual(
    expect.arrayContaining(['connecting', 'connected', 'connect event', 'disconnected']),
  );
  stop_status();
  stop_connect();
});

test('an expired token refreshes once and reconnects with the new one', async () => {
  const refresher = jest.fn(async () => {
    setAuthToken('access-2', Date.now() + 15 * 60 * 1000);
    return 'access-2';
  });
  setTokenRefresher(refresher);
  connectSocket();
  const socket = created[0];
  await socket.fire('connect_error', new Error('UNAUTHORIZED'));
  expect(refresher).toHaveBeenCalledTimes(1);
  expect(socket.auth).toEqual({ token: 'access-2' });
  expect(socket.connect).toHaveBeenCalledTimes(1);
  // a second UNAUTHORIZED before a good connect doesn't loop
  await socket.fire('connect_error', new Error('UNAUTHORIZED'));
  expect(refresher).toHaveBeenCalledTimes(1);
});

test('a few failed tries in a row is failed, so the thread polls instead', async () => {
  connectSocket();
  const socket = created[0];
  for (let index = 0; index < failed_after_tries; index++) {
    await socket.fire('connect_error', new Error('xhr poll error'));
  }
  expect(socketStatus()).toBe('failed');
  socket.fire('connect');
  expect(socketStatus()).toBe('connected');
});

test('server events reach whoever listens, and a broken listener never stops the others', () => {
  const log_spy = jest.spyOn(console, 'log').mockImplementation(() => {});
  const got = [];
  const stop_bad = onSocketEvent('workorder:updated', () => {
    throw new Error('boom');
  });
  const stop_good = onSocketEvent('workorder:updated', (payload) => got.push(payload.workOrder.id));
  connectSocket();
  created[0].fireAny('workorder:updated', { workOrder: { id: 'wo-1' } });
  expect(got).toEqual(['wo-1']);
  stop_bad();
  stop_good();
  log_spy.mockRestore();
});

test('a refreshed token is used for the next reconnect, and disconnect closes it', () => {
  connectSocket();
  const socket = created[0];
  updateSocketToken('access-9');
  expect(socket.auth).toEqual({ token: 'access-9' });
  disconnectSocket();
  expect(socket.disconnect).toHaveBeenCalled();
  expect(socketStatus()).toBe('off');
});
