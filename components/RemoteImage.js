import { useState, useEffect } from 'react';
import { View, Image, Pressable, ActivityIndicator, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, TYPE, SPACING, RADIUS } from '../constants/theme';
import { themedStyles } from '../util/themedStyles';
import { getAttachmentUrl, forgetAttachmentUrl, urlForLog } from '../util/uploads';

// shows an uploaded photo from its key, the key gets swapped for a short-lived url first
// props: attachment_key, style (size and corners), onPress (gets the url, optional)
// milestone 2: there's no upload server anymore, so the key is the photo's own uri (demo photos stay on the
// phone), Firebase records don't have photos until Storage is added
// Phase 2: a key from the API (attachments/...) is swapped for its 5 minute url again, a phone uri is used as is
// the states in order: a spinner while the link loads, the photo with a spinner on top until it draws, and
// if it breaks, one automatic try with a fresh link (an expired link is the usual cause) before the
// "Photo didn't load" box, which retries on a tap. The log line drops the url's query, since that's where the
// signature lives and anyone holding it could open the photo until it runs out
function RemoteImage(props) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  // goes up on a retry so the effect asks for the url again
  const [attempt, setAttempt] = useState(0);
  // true once the Image has drawn, the spinner stays on top until then
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    getAttachmentUrl(props.attachment_key)
      .then((fresh_url) => {
        if (active) {
          setUrl(fresh_url || null);
          setFailed(!fresh_url);
        }
      })
      .catch((error) => {
        console.log('Could not get a photo link for', props.attachment_key, error && error.message);
        if (active) {
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [props.attachment_key, attempt]);

  // an expired link is the usual reason a photo stops loading, so I throw it out and get a new one
  function retry() {
    forgetAttachmentUrl(props.attachment_key);
    setUrl(null);
    setFailed(false);
    setLoaded(false);
    setAttempt((current) => current + 1);
  }

  if (failed) {
    return (
      <Pressable
        style={[styles.frame, props.style, styles.center]}
        onPress={retry}
        accessibilityRole="button"
        accessibilityLabel="Photo didn't load. Tap to try again"
        testID="remote-image-failed"
      >
        <Ionicons name="image-outline" size={24} color={COLORS.text_muted} />
        <Text style={styles.retry_text}>{"Photo didn't load"}</Text>
        <Text style={styles.retry_text}>Tap to retry</Text>
      </Pressable>
    );
  }

  if (!url) {
    return (
      <View style={[styles.frame, props.style, styles.center]} testID="remote-image-loading">
        <ActivityIndicator color={COLORS.text_muted} />
      </View>
    );
  }

  const image = (
    <View style={[styles.frame, props.style, styles.clip]}>
      <Image
        source={{ uri: url }}
        style={styles.fill}
        onLoad={() => setLoaded(true)}
        onError={(event) => {
          // the url without its query, so the signature never ends up in a log
          const reason = event && event.nativeEvent ? event.nativeEvent.error : '';
          console.log('Photo failed to load', urlForLog(url), reason || '');
          if (attempt === 0) {
            retry();
          } else {
            setFailed(true);
          }
        }}
        testID="remote-image"
      />
      {!loaded && (
        <View style={[styles.center, styles.cover]}>
          <ActivityIndicator color={COLORS.text_muted} />
        </View>
      )}
    </View>
  );

  if (!props.onPress) {
    return image;
  }
  return (
    <Pressable
      onPress={() => props.onPress(url)}
      accessibilityRole="imagebutton"
      accessibilityLabel="Open photo"
    >
      {image}
    </Pressable>
  );
}

export default RemoteImage;

const styles = themedStyles((COLORS) => ({
  frame: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  clip: {
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  cover: {
    pointerEvents: 'none',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  retry_text: {
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: TYPE.micro.fontSize,
    marginTop: SPACING.xxs,
  },
}));
