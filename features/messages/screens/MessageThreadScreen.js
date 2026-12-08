import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  Image,
  ActivityIndicator,
  Alert,
  AppState,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ImagePicker } from '../../../util/systemPickers';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorState from '../../../components/ErrorState';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
import { useKeyboardHeight } from '../../../util/keyboard';
import MessageBubble from '../components/MessageBubble';
import ImageViewerModal from '../components/ImageViewerModal';
import { useMessages } from '../../../store/MessagesContext';
import { useTenants } from '../../../store/TenantsContext';
import {
  mergeMessages,
  lastSeenMessageId,
  messageBodyToSend,
  dayDividerLabel,
  showsTime,
} from '../utils/messageHelpers';
import { COLORS, SPACING, TYPE, RADIUS, BORDER, SIZES, OPACITY } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';
import ScreenState from '../../../components/ui/ScreenState';
import EmptyState from '../../../components/ui/EmptyState';
import Avatar from '../../../components/ui/Avatar';
import { usePersonAvatar } from '../../profile/hooks/useAvatars';

// the server takes photos up to 10 MB and message text up to 2000 characters
const max_photo_bytes = 10485760;
const max_body_length = 2000;

// one conversation: the messages, Seen, a photo or text to send, and the 8 second check when the socket is down
function MessageThreadScreen(props) {
  const insets = useSafeAreaInsets();
  // the header sits above this screen now, so the keyboard lift has to count its height too
  // milestone 3 device fixes: KeyboardAvoider sits flush with the bottom of the screen, so the header
  // no longer changes how much it lifts, and the header height isn't needed here anymore
  const list_ref = useRef(null);
  const keyboard_height = useKeyboardHeight();
  // when the keyboard opens I bring the newest message back into view (the list is flipped, so it's offset 0)
  useEffect(() => {
    if (keyboard_height > 0 && list_ref.current) {
      list_ref.current.scrollToOffset({ offset: 0, animated: true });
    }
  }, [keyboard_height]);
  const conversation_id = props.route.params.conversationId;
  const {
    is_demo,
    my_user_id,
    getConversation,
    fetchMessages,
    sendMessage,
    markRead,
    openThread,
    closeThread,
    subscribe,
    can_attach_photos,
    reloadQuietly,
  } = useMessages();
  // it can be missing for a moment when a push tap opens the app straight into the thread
  const conversation = getConversation(conversation_id);
  // profile photos: the other person's photo next to their name, a dead url reloads the inbox for a new one
  const other_user = conversation ? conversation.otherUser : null;
  const other_avatar = usePersonAvatar(
    other_user,
    other_user ? other_user.avatarUrl : null,
    reloadQuietly,
    'conversations',
  );

  const [messages, setMessages] = useState([]);
  const [next_cursor, setNextCursor] = useState(null);
  // loading, ready, or error for the first page
  const [status, setStatus] = useState('loading');
  const [error_message, setErrorMessage] = useState('');
  const [loading_older, setLoadingOlder] = useState(false);
  const [older_failed, setOlderFailed] = useState(false);
  const [draft, setDraft] = useState('');
  // { uri, mime_type, size } for the photo waiting to send
  const [photo, setPhoto] = useState(null);
  const [sending, setSending] = useState(false);
  const [viewer_url, setViewerUrl] = useState(null);

  // the screen's own copies of the context functions, the effects below only run on mount so they read these
  // this effect is listed first so it's always filled in before the others run
  const actions = useRef({ fetchMessages, markRead, openThread, closeThread, subscribe });
  useEffect(() => {
    actions.current = { fetchMessages, markRead, openThread, closeThread, subscribe };
  });

  // gets the newest page and merges it in, used when the thread opens and after a reconnect
  const loadNewest = useCallback(
    async (show_errors) => {
      try {
        const page = await actions.current.fetchMessages(conversation_id, null);
        setMessages((current) => mergeMessages(current, page.messages));
        // only the first load sets the cursor, a refresh shouldn't move where older pages pick up
        setNextCursor((current) => (current === null && show_errors ? page.next_cursor : current));
        setStatus('ready');
      } catch (error) {
        console.log('Could not load messages', error.message);
        if (show_errors) {
          setErrorMessage(error.message);
          setStatus('error');
        }
      }
    },
    [conversation_id],
  );

  // opening the thread joins its room (no pushes while I'm looking) and marks it read
  useEffect(() => {
    const current_actions = actions.current;
    current_actions.openThread(conversation_id);
    current_actions.markRead(conversation_id);
    loadNewest(true);

    const stop_listening = current_actions.subscribe((event) => {
      if (event.type === 'message:new' && event.message.conversationId === conversation_id) {
        setMessages((current) => mergeMessages(current, [event.message]));
        // a new message from them while I'm looking counts as read
        if (event.message.senderId !== my_user_id) {
          actions.current.markRead(conversation_id);
        }
      } else if (event.type === 'resync') {
        loadNewest(false);
        actions.current.markRead(conversation_id);
      }
    });

    // in the background I leave the room so pushes start again, coming back joins and catches up
    const app_state = AppState.addEventListener('change', (next_state) => {
      if (next_state === 'active') {
        actions.current.openThread(conversation_id);
        actions.current.markRead(conversation_id);
        loadNewest(false);
      } else if (next_state === 'background') {
        actions.current.closeThread(conversation_id);
      }
    });

    return () => {
      stop_listening();
      app_state.remove();
      actions.current.closeThread(conversation_id);
    };
  }, [conversation_id, loadNewest, my_user_id]);

  // milestone 2: the 8 second check only runs while this screen is the one showing, so opening Payments from a
  // reminder (or any screen on top) stops it, and coming back starts it again and catches up right away
  useEffect(() => {
    const stop_focus = props.navigation.addListener('focus', () => {
      actions.current.openThread(conversation_id);
      loadNewest(false);
    });
    const stop_blur = props.navigation.addListener('blur', () =>
      actions.current.closeThread(conversation_id),
    );
    return () => {
      stop_focus();
      stop_blur();
    };
  }, [props.navigation, conversation_id, loadNewest]);

  // the list is upside down, so its end is the top and reaching it loads older messages
  async function loadOlder() {
    if (!next_cursor || loading_older) {
      return;
    }
    setLoadingOlder(true);
    setOlderFailed(false);
    try {
      const page = await fetchMessages(conversation_id, next_cursor);
      setMessages((current) => mergeMessages(current, page.messages));
      setNextCursor(page.next_cursor);
    } catch (error) {
      console.log('Could not load older messages', error.message);
      setOlderFailed(true);
    }
    setLoadingOlder(false);
  }

  // holds the picked photo for the next send, the server takes up to 10 MB
  function keepPhoto(asset) {
    if (asset.fileSize && asset.fileSize > max_photo_bytes) {
      Alert.alert('Photo too large', 'Pick a photo under 10 MB.');
      return;
    }
    setPhoto({ uri: asset.uri, mime_type: asset.mimeType || 'image/jpeg' });
  }

  // takes a new photo for the message, after asking for the camera
  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera access needed', 'Allow camera access in settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled) {
      keepPhoto(result.assets[0]);
    }
  }

  // picks a photo from the library for the message
  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled) {
      keepPhoto(result.assets[0]);
    }
  }

  // asks camera or library first, so one button covers both
  function pickPhoto() {
    Alert.alert('Add a photo', null, [
      { text: 'Camera', onPress: takePhoto },
      { text: 'Photo Library', onPress: choosePhoto },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  // sends the text and the photo, and keeps the draft if it fails so nothing typed is lost
  async function handleSend() {
    const body = messageBodyToSend(draft, !!photo);
    if (body === '' || sending) {
      return;
    }
    setSending(true);
    try {
      const sent = await sendMessage(conversation_id, body, photo);
      setMessages((current) => mergeMessages(current, [sent]));
      setDraft('');
      setPhoto(null);
    } catch (error) {
      console.log('Could not send message', error.message);
      // the text and photo stay put so nothing has to be typed again
      Alert.alert('Message not sent', error.message);
    }
    setSending(false);
  }

  const seen_id = lastSeenMessageId(
    messages,
    my_user_id,
    conversation ? conversation.otherUserLastReadAt : null,
  );
  const can_send = (draft.trim() !== '' || !!photo) && !sending;
  // a tenant whose rental ended can still read the thread, but not write (owners can always write)
  const { is_read_only } = useTenants();

  let list;
  if (status === 'error' && messages.length === 0) {
    list = (
      <View style={styles.center}>
        <ErrorState message={error_message} onRetry={() => loadNewest(true)} />
      </View>
    );
  } else if (status === 'loading' && messages.length === 0) {
    list = (
      <View style={styles.center}>
        <ScreenState status="loading" label="Loading messages" />
      </View>
    );
  } else if (messages.length === 0) {
    // phone bugs 3: a new conversation drew "No messages yet" upside down on Android. the inverted FlatList
    // already flips its empty component itself (VirtualizedList composes its inversion onto it, and on
    // Android that's scale -1, not scaleY), so my own flip on top got it wrong. now the empty thread isn't a
    // list at all, it's the shared empty state the right way up, and the flipped list only shows up once
    // there's a message. it scrolls so the keyboard can't squash it on a short phone
    list = (
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.empty_content}
        keyboardShouldPersistTaps="handled"
        testID="thread-empty"
      >
        <EmptyState
          illustration="empty_messages"
          title="No messages yet"
          message={
            is_read_only
              ? 'Nothing was sent in this conversation.'
              : 'Say hello! Type a message below to start the conversation.'
          }
        />
      </ScrollView>
    );
  } else {
    list = (
      <FlatList
        ref={list_ref}
        inverted
        style={styles.list}
        data={messages}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        contentContainerStyle={styles.list_content}
        // inverted, so the footer sits at the top above the oldest message
        ListFooterComponent={
          loading_older ? (
            <ActivityIndicator style={styles.older} color={COLORS.title} />
          ) : older_failed ? (
            <Pressable onPress={loadOlder} style={styles.older} accessibilityRole="button">
              <Text style={styles.older_text}>
                {"Couldn't load older messages. Tap to try again."}
              </Text>
            </Pressable>
          ) : null
        }
        renderItem={({ item, index }) => (
          <MessageBubble
            message={item}
            is_mine={item.senderId === my_user_id}
            show_seen={item.id === seen_id}
            onOpenImage={setViewerUrl}
            onOpenPayments={() => props.navigation.navigate('Payments')}
            day_label={dayDividerLabel(messages, index)}
            show_time={showsTime(messages, index)}
          />
        )}
      />
    );
  }

  return (
    // iOS needs padding to lift the composer, Android already resizes the window
    // milestone 3 device fixes: Android 15+ stopped resizing it (edge-to-edge), so KeyboardAvoider pads both.
    // the composer pads the bottom inset itself, so the avoider takes it off and the box sits on the keyboard
    <KeyboardAvoider style={styles.container} testID="message-thread">
      <View style={[styles.inner, { paddingTop: SPACING.md }]}>
        <View style={styles.name_row}>
          {other_user ? (
            <Avatar
              name={other_user.name}
              size={SIZES.header_avatar}
              uri={other_avatar.uri}
              onLoadError={other_avatar.onLoadError}
            />
          ) : null}
          <Text style={styles.name_line} numberOfLines={1}>
            {conversation ? conversation.otherUser.name : 'Messages'}
          </Text>
        </View>
        {is_demo && (
          <View style={styles.demo_strip}>
            <Text style={styles.demo_text}>Demo mode: replies are automatic, nothing is sent</Text>
          </View>
        )}
        {list}

        {is_read_only ? (
          <View style={[styles.read_only, { marginBottom: insets.bottom + SPACING.sm }]}>
            <Text style={styles.read_only_text}>
              Your tenancy has ended, so this conversation is read-only now.
            </Text>
          </View>
        ) : null}

        {!is_read_only && photo && (
          <View style={styles.photo_preview}>
            <Image source={{ uri: photo.uri }} style={styles.photo_thumb} />
            <Text style={styles.photo_text}>Photo ready to send</Text>
            <Pressable
              onPress={() => setPhoto(null)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
            >
              <Ionicons name="close-circle-outline" size={24} color={COLORS.danger_text} />
            </Pressable>
          </View>
        )}

        {!is_read_only && (
          <View style={[styles.composer, { paddingBottom: insets.bottom + SPACING.sm }]}>
            {/* photos wait for Firebase Storage, so only the demo has the camera button */}
            {can_attach_photos ? (
              <Pressable
                onPress={pickPhoto}
                disabled={sending}
                hitSlop={8}
                style={styles.icon_button}
                accessibilityRole="button"
                accessibilityLabel="Attach a photo"
              >
                <Ionicons name="camera-outline" size={26} color={COLORS.title} />
              </Pressable>
            ) : null}
            <TextInput
              style={styles.input}
              placeholder="Message"
              keyboardAppearance="light"
              accessibilityLabel="Message"
              placeholderTextColor={COLORS.text_muted}
              value={draft}
              onChangeText={setDraft}
              multiline
              maxLength={max_body_length}
              editable={!sending}
            />
            <Pressable
              onPress={handleSend}
              disabled={!can_send}
              hitSlop={8}
              style={[styles.send_button, !can_send && styles.send_disabled]}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              {sending ? (
                <ActivityIndicator color={COLORS.text_light} />
              ) : (
                <Ionicons name="send-outline" size={20} color={COLORS.text_light} />
              )}
            </Pressable>
          </View>
        )}
      </View>

      <ImageViewerModal url={viewer_url} onClose={() => setViewerUrl(null)} />
    </KeyboardAvoider>
  );
}

export default MessageThreadScreen;

const styles = themedStyles((COLORS) => ({
  // the header has the screen's title now, so the name gets its own plain line instead of the big card
  // profile photos: the avatar and the name side by side, centered like the name was on its own
  name_row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  name_line: {
    ...TYPE.subheading,
    fontFamily: TYPE.heading.fontFamily,
    color: COLORS.title,
    textAlign: 'center',
    flexShrink: 1,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  inner: {
    flex: 1,
    paddingHorizontal: SPACING.md,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  list: {
    flex: 1,
  },
  list_content: {
    paddingVertical: SPACING.sm,
    flexGrow: 1,
  },
  older: {
    padding: SPACING.md,
    minHeight: SIZES.touch,
    alignItems: 'center',
  },
  older_text: {
    ...TYPE.label,
    color: COLORS.cta,
  },
  // the empty thread's box, centered in the space above the message box
  empty_content: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  demo_strip: {
    backgroundColor: COLORS.warning_tint,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.xs + SPACING.xxs,
    paddingHorizontal: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  demo_text: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.warning_text,
    textAlign: 'center',
  },
  photo_preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  photo_thumb: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.sm,
  },
  photo_text: {
    ...TYPE.body_small,
    flex: 1,
    color: COLORS.text,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: BORDER.hairline,
    borderTopColor: COLORS.border,
  },
  icon_button: {
    width: SIZES.touch,
    height: SIZES.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    ...TYPE.input,
    fontSize: TYPE.body_compact.fontSize,
    backgroundColor: COLORS.surface,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border_strong,
    color: COLORS.text,
    borderRadius: RADIUS.xl + SPACING.xxs,
    flex: 1,
    minHeight: SIZES.touch,
    maxHeight: 120,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm + SPACING.xxs + 1,
    paddingBottom: SPACING.sm + SPACING.xxs + 1,
  },
  send_button: {
    backgroundColor: COLORS.cta,
    borderRadius: RADIUS.pill,
    width: SIZES.touch,
    height: SIZES.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  read_only: {
    backgroundColor: COLORS.surface,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.sm + SPACING.xs,
    marginTop: SPACING.sm,
  },
  read_only_text: {
    ...TYPE.body_small,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.text_muted,
    textAlign: 'center',
  },
  send_disabled: {
    opacity: OPACITY.disabled,
  },
}));
