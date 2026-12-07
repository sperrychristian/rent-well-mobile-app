import { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  getConversations,
  getMessages,
  sendMessage as sendMessageRequest,
  markConversationRead,
} from '../util/data/messages';
import {
  connectSocket,
  disconnectSocket,
  onSocketEvent,
  isSocketConnected,
  joinConversation,
  leaveConversation,
} from '../util/socket';
import { uploadPhoto, getAttachmentUrl, forgetAttachmentUrl as forgetUrl } from '../util/uploads';
import { useAuth } from './AuthContext';
import { useWorkOrders } from './WorkOrdersContext';
import {
  applyNewMessage,
  applyRead,
  sortConversations,
  totalUnread,
} from '../features/messages/utils/messageHelpers';
import {
  buildSampleThreads,
  demo_user_id,
  demo_replies,
  demo_landlord,
  demo_landlord_replies,
} from '../features/messages/data/sampleThreads';
import { demo_tenant } from '../features/tenants/data/sampleTenants';

const MessagesContext = createContext(null);
const page_size = 30;
// REST has no live listener in React Native, so an open thread asks for new messages this often
export const thread_poll_ms = 8000;

// picks the mode and gives the store a new key when it changes, so logging out or starting the demo starts it clean
// demo is fully local and never touches the network, real uses the backend, off is signed out
// (the backend is the Firebase Realtime Database since milestone 2)
export function MessagesProvider(props) {
  const { user } = useAuth();
  const { demo_mode, demo_role } = useWorkOrders();
  const mode = demo_mode ? 'demo' : user ? 'real' : 'off';
  const my_user_id = mode === 'demo' ? demo_user_id : user ? user.id : null;
  // switching demo sides keeps the same key, so the landlord and the demo tenant share one set of threads
  // and demo_role only changes whose side of them the screens see
  return (
    <MessagesStore
      key={mode + ':' + my_user_id}
      mode={mode}
      my_user_id={my_user_id}
      demo_role={demo_role}
    >
      {props.children}
    </MessagesStore>
  );
}

// I keep the conversations here, from the server or the demo's sample threads
function MessagesStore(props) {
  const mode = props.mode;
  const my_user_id = props.my_user_id;
  const is_demo = mode === 'demo';
  // the demo keeps its threads from the landlord's side (my_user_id), the tenant side is a view of Sam's thread
  const viewer_is_tenant = is_demo && props.demo_role === 'tenant';
  // who is looking: the landlord (or the real account), or the demo tenant
  const viewer_id = viewer_is_tenant ? demo_tenant.id : my_user_id;
  // the demo's fake replies land after a delay, so they read who is looking from here instead of an old render
  const viewer_ref = useRef(viewer_id);

  // the demo starts on fresh sample threads, real mode starts empty and loads from the server
  const [demo_start] = useState(() => (is_demo ? buildSampleThreads() : null));
  const [conversations, setConversations] = useState(() =>
    demo_start ? demo_start.conversations : [],
  );
  // loading, ready, or error, the list screen shows a retry button for error
  const [status, setStatus] = useState(mode === 'real' ? 'loading' : 'ready');
  const [error_message, setErrorMessage] = useState('');

  // demo messages live here, newest first per thread, same as the server pages them
  const demo_messages = useRef(demo_start ? demo_start.messages_by_id : {});
  const demo_timers = useRef([]);
  // the thread on screen right now, its new messages don't count as unread
  const open_conversation = useRef(null);
  // the thread screens listen here for new messages, read receipts, and reconnects
  const listeners = useRef(new Set());
  const conversations_ref = useRef(conversations);
  // the 8 second timer for the open thread, only in real mode
  const poll_timer = useRef(null);

  useEffect(() => {
    conversations_ref.current = conversations;
  }, [conversations]);

  useEffect(() => {
    viewer_ref.current = viewer_id;
  }, [viewer_id]);

  // tells every open thread about a new message or read receipt
  function emit(event) {
    listeners.current.forEach((listener) => listener(event));
  }

  // lets a thread listen for events, and hands back the way to stop
  function subscribe(listener) {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }

  // quiet is for background refreshes, they shouldn't swap a list that's on screen for a spinner
  async function loadConversations(quiet) {
    if (mode !== 'real') {
      return;
    }
    if (!quiet) {
      setStatus('loading');
    }
    try {
      const list = await getConversations(my_user_id);
      setConversations(sortConversations(list));
      setStatus('ready');
      setErrorMessage('');
    } catch (error) {
      console.log('Could not load conversations', error.message);
      // a quiet refresh that fails keeps whatever was already on screen
      if (!quiet || conversations_ref.current.length === 0) {
        setErrorMessage(error.message);
        setStatus('error');
      }
    }
  }

  // a new message updates the inbox, and reloads it when it's from a conversation I don't have yet
  function handleNewMessage(message) {
    const known = conversations_ref.current.some(
      (conversation) => conversation.id === message.conversationId,
    );
    // the open thread only keeps the landlord's unread at 0 while the landlord is the one looking at it
    const open_for_me = viewer_ref.current === my_user_id ? open_conversation.current : null;
    setConversations((current) => {
      const updated = applyNewMessage(current, message, my_user_id, open_for_me).conversations;
      if (!is_demo) {
        return updated;
      }
      // the demo also keeps the tenant's side: a message from the tenant moves their own read time up,
      // and one from the landlord counts as unread for the tenant unless the tenant has the thread open
      const tenant_looking =
        viewer_ref.current !== my_user_id && open_conversation.current === message.conversationId;
      return updated.map((conversation) => {
        if (conversation.id !== message.conversationId) {
          return conversation;
        }
        if (message.senderId !== my_user_id) {
          return { ...conversation, otherUserLastReadAt: message.createdAt };
        }
        return tenant_looking
          ? conversation
          : { ...conversation, otherUnreadCount: (conversation.otherUnreadCount || 0) + 1 };
      });
    });
    // a thread I haven't seen yet (like a new tenant who just signed up) means the list needs a reload
    if (!known) {
      loadConversations(true);
    }
    emit({ type: 'message:new', message: message });
  }

  // a read receipt updates the seen marker and the unread count
  function handleRead(read_event) {
    setConversations((current) => {
      const updated = applyRead(current, read_event, my_user_id);
      if (!is_demo || read_event.userId === my_user_id) {
        return updated;
      }
      // the demo tenant read it, so nothing is unread on their side anymore
      return updated.map((conversation) =>
        conversation.id === read_event.conversationId
          ? { ...conversation, otherUnreadCount: 0 }
          : conversation,
      );
    });
    emit({ type: 'message:read', read: read_event });
  }

  // the socket callbacks read the newest handlers from here, since this store's effect only runs once
  const handlers = useRef({});
  useEffect(() => {
    handlers.current = { handleNewMessage, handleRead, loadConversations };
  });

  // real mode: load the inbox once, after that it reloads on pull to refresh, when Messages comes back
  // into view, after every send, and every 8 seconds while a thread is open
  // mode never changes inside one store (a new mode gets a new store), so this runs once
  useEffect(() => {
    if (mode !== 'real') {
      return undefined;
    }
    let active = true;
    getConversations(my_user_id)
      .then((list) => {
        if (active) {
          setConversations(sortConversations(list));
          setStatus('ready');
        }
      })
      .catch((error) => {
        console.log('Could not load conversations', error.message);
        if (active) {
          setErrorMessage(error.message);
          setStatus('error');
        }
      });
    return () => {
      active = false;
      if (poll_timer.current) {
        clearInterval(poll_timer.current);
        poll_timer.current = null;
      }
    };
  }, [mode, my_user_id]);

  // Phase 2: real mode opens the socket, new messages and read receipts arrive live, a reconnect reloads
  // the inbox and tells an open thread to fetch its newest messages. when the socket can't connect,
  // the open thread falls back to the 8 second check (startPolling below)
  useEffect(() => {
    if (mode !== 'real') {
      return undefined;
    }
    const stops = [
      onSocketEvent('message:new', (payload) => {
        if (payload && payload.message) {
          handlers.current.handleNewMessage(payload.message);
        }
      }),
      onSocketEvent('message:read', (payload) => {
        if (payload) {
          handlers.current.handleRead(payload);
        }
      }),
      onSocketEvent('connect', () => {
        handlers.current.loadConversations(true);
        emit({ type: 'resync' });
      }),
      onSocketEvent('status', (next) => {
        if (!open_conversation.current) {
          return;
        }
        if (next === 'connected') {
          stopPolling();
        } else if (next === 'failed' || next === 'disconnected') {
          startPolling();
        }
      }),
    ];
    try {
      connectSocket();
    } catch (error) {
      console.log('Could not start live messages', error && error.message);
    }
    return () => {
      stops.forEach((stop) => stop());
      disconnectSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, my_user_id]);

  // the demo's fake replies get cancelled when the demo ends
  useEffect(() => {
    const timers = demo_timers.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  // ----- what the screens call, each one works in both modes -----

  async function fetchMessages(conversation_id, cursor) {
    if (is_demo) {
      const all = demo_messages.current[conversation_id] || [];
      const start = cursor ? all.findIndex((message) => message.id === cursor) + 1 : 0;
      const page = all.slice(start, start + page_size);
      const has_more = start + page_size < all.length;
      return { messages: page, next_cursor: has_more ? page[page.length - 1].id : null };
    }
    return getMessages(conversation_id, cursor);
  }

  // in the demo the tenant reads the message and answers a moment later
  // on the tenant side it's the other way around, the landlord reads it and answers
  function scheduleDemoReply(conversation_id) {
    const conversation = conversations_ref.current.find((item) => item.id === conversation_id);
    if (!conversation) {
      return;
    }
    const replier_id = viewer_is_tenant ? my_user_id : conversation.otherUser.id;
    const replies = viewer_is_tenant ? demo_landlord_replies : demo_replies;
    const read_timer = setTimeout(() => {
      handleRead({
        conversationId: conversation_id,
        userId: replier_id,
        readAt: new Date().toISOString(),
      });
    }, 1200);
    const reply_timer = setTimeout(() => {
      const reply = {
        id: 'demo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        conversationId: conversation_id,
        senderId: replier_id,
        body: replies[Math.floor(Math.random() * replies.length)],
        attachmentKey: null,
        createdAt: new Date().toISOString(),
      };
      demo_messages.current[conversation_id] = [
        reply,
        ...(demo_messages.current[conversation_id] || []),
      ];
      handleNewMessage(reply);
    }, 2500);
    demo_timers.current.push(read_timer, reply_timer);
  }

  // photo is { uri, mime_type } or null, the body is already checked and trimmed by the screen
  async function sendMessage(conversation_id, body, photo) {
    if (is_demo) {
      // the demo shows the photo straight from the phone, nothing gets uploaded
      const message = {
        id: 'demo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        conversationId: conversation_id,
        senderId: viewer_id,
        body: body,
        attachmentKey: photo ? photo.uri : null,
        createdAt: new Date().toISOString(),
      };
      demo_messages.current[conversation_id] = [
        message,
        ...(demo_messages.current[conversation_id] || []),
      ];
      handleNewMessage(message);
      scheduleDemoReply(conversation_id);
      return message;
    }
    // photos wait for Firebase Storage, so a real message is text only (the screen hides the photo button)
    // Phase 2: a photo uploads first (util/uploads.js), then the message carries its key
    const attachment_key = photo ? await uploadPhoto(photo) : null;
    const message = await sendMessageRequest(
      conversation_id,
      my_user_id,
      body,
      null,
      attachment_key,
    );
    handleNewMessage(message);
    return message;
  }

  // a rent reminder is a message from the landlord with metadata saying so
  // real mode: the server sent it, so its copy (from the 201) goes in the thread, the socket repeat gets dropped
  // demo: it's posted from the landlord's side with the same metadata, and nobody fakes a reply to it
  function addReminderMessage(conversation_id, body, metadata, server_message) {
    if (!is_demo) {
      if (server_message) {
        handleNewMessage(server_message);
      }
      return server_message || null;
    }
    const message = {
      id: 'demo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      conversationId: conversation_id,
      senderId: my_user_id,
      body: body,
      attachmentKey: null,
      metadata: metadata,
      createdAt: new Date().toISOString(),
    };
    demo_messages.current[conversation_id] = [
      message,
      ...(demo_messages.current[conversation_id] || []),
    ];
    handleNewMessage(message);
    return message;
  }

  // clears my unread right away, then tells the server (which tells my other phones)
  function markRead(conversation_id) {
    // the demo has no server, so reading is a read event from whichever side is looking:
    // the landlord's clears their unread, the tenant's moves the Seen marker the landlord sees
    if (is_demo) {
      handleRead({
        conversationId: conversation_id,
        userId: viewer_id,
        readAt: new Date().toISOString(),
      });
      return;
    }
    // only a thread with something unread gets written, so the 8 second check doesn't write every time
    const known = conversations_ref.current.find((item) => item.id === conversation_id);
    if (known && !known.unreadCount) {
      return;
    }
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversation_id && conversation.unreadCount !== 0
          ? { ...conversation, unreadCount: 0 }
          : conversation,
      ),
    );
    markConversationRead(conversation_id, my_user_id).catch((error) => {
      console.log('Could not mark the conversation read', error.message);
    });
  }

  // only demo messages have photos (straight from the phone), Firebase waits for Storage
  // Phase 2: a real key is swapped for its short-lived url (cached until just before it runs out)
  async function attachmentUrl(key) {
    return is_demo ? key : getAttachmentUrl(key);
  }

  // forgets a photo's signed link so the next view asks for a fresh one
  function forgetAttachmentUrl(key) {
    forgetUrl(key);
  }

  // step 1: opening a thread starts the 8 second check in real mode, step 2: each check reloads the inbox
  // quietly and tells the thread screen to fetch its newest messages (the 'resync' event)
  // the thread screen closes it when it loses focus or the app goes to the background, so it never runs hidden
  function startPolling() {
    if (poll_timer.current) {
      clearInterval(poll_timer.current);
    }
    poll_timer.current = setInterval(() => {
      handlers.current.loadConversations(true);
      emit({ type: 'resync' });
    }, thread_poll_ms);
  }

  // stops checking the open thread for new messages
  function stopPolling() {
    if (poll_timer.current) {
      clearInterval(poll_timer.current);
      poll_timer.current = null;
    }
  }

  // Phase 2: with the socket connected the thread is joined (so the server skips its pushes) and
  // nothing polls, without it the 8 second check runs like before
  function openThread(conversation_id) {
    open_conversation.current = conversation_id;
    if (mode !== 'real') {
      return;
    }
    joinConversation(conversation_id);
    if (isSocketConnected()) {
      stopPolling();
    } else {
      startPolling();
    }
  }

  // leaves the thread's room when its screen closes
  function closeThread(conversation_id) {
    if (open_conversation.current === conversation_id) {
      open_conversation.current = null;
      leaveConversation(conversation_id);
      stopPolling();
    }
  }

  // Sam's thread from Sam's side: the landlord is the other person, and the two read times and unreads trade places
  function tenantSide(conversation) {
    return {
      ...conversation,
      otherUser: demo_landlord,
      unreadCount: conversation.otherUnreadCount || 0,
      otherUnreadCount: conversation.unreadCount,
      lastReadAt: conversation.otherUserLastReadAt,
      otherUserLastReadAt: conversation.lastReadAt,
    };
  }

  // the demo tenant only sees their own thread with the landlord, everyone else sees the list as it is
  const visible_conversations = viewer_is_tenant
    ? conversations
        .filter((conversation) => conversation.otherUser.id === viewer_id)
        .map(tenantSide)
    : conversations;

  // one conversation by id from the ones this person can see
  function getConversation(conversation_id) {
    return visible_conversations.find((conversation) => conversation.id === conversation_id);
  }

  const value = {
    mode,
    is_demo,
    my_user_id: viewer_id,
    conversations: visible_conversations,
    status,
    error_message,
    unread_total: totalUnread(visible_conversations),
    reloadConversations: () => loadConversations(false),
    // a reload with no spinner, for when a screen comes back into view
    reloadQuietly: () => loadConversations(true),
    getConversation,
    fetchMessages,
    sendMessage,
    addReminderMessage,
    markRead,
    attachmentUrl,
    forgetAttachmentUrl,
    // photos only travel in the demo until Firebase Storage, the thread hides the photo button otherwise
    // Phase 2: real mode uploads to the API, so both modes can send a photo
    can_attach_photos: true,
    is_polling: () => !!poll_timer.current,
    openThread,
    closeThread,
    subscribe,
  };

  return <MessagesContext.Provider value={value}>{props.children}</MessagesContext.Provider>;
}

// screens call this for the inbox, unread count, and message actions
export function useMessages() {
  return useContext(MessagesContext);
}
