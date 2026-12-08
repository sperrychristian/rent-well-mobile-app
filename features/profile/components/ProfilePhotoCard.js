import { View, Text, ActivityIndicator, Alert } from 'react-native';
import Avatar from '../../../components/ui/Avatar';
import Button from '../../../components/ui/Button';
import ButtonRow from '../../../components/ui/ButtonRow';
import InlineError from '../../../components/ui/InlineError';
import PermissionNotice from '../../../components/PermissionNotice';
import { useMyAvatar } from '../hooks/useAvatars';
import { useProfilePhoto } from '../hooks/useProfilePhoto';
import { COLORS, SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';

// profile photos: the photo part of Settings' Profile card, for owners, tenants, and both demo sides
// props: name (for the initials when there's no photo)
function ProfilePhotoCard(props) {
  const avatar = useMyAvatar();
  const photo = useProfilePhoto();
  const has_photo = !!avatar.uri;

  // removing asks first, since the photo is gone for good
  function confirmRemove() {
    Alert.alert('Remove your profile photo?', 'Your initials show instead.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => photo.remove() },
    ]);
  }

  // what the line under "Profile photo" says right now
  let status_line = has_photo
    ? 'Shows next to your name in the app.'
    : 'No photo yet, your initials show.';
  if (photo.is_saving) {
    status_line =
      photo.progress > 0 && photo.progress < 1
        ? 'Uploading ' + Math.round(photo.progress * 100) + '%'
        : 'Saving your photo...';
  }

  return (
    <View style={styles.box} testID="profile-photo">
      <View style={styles.top}>
        <Avatar name={props.name} size={72} uri={avatar.uri} onLoadError={avatar.onLoadError} />
        <View style={styles.text}>
          <Text style={styles.label}>Profile photo</Text>
          <View style={styles.status_row} accessibilityLiveRegion="polite">
            {photo.is_saving ? (
              <ActivityIndicator size="small" color={COLORS.cta} style={styles.spinner} />
            ) : null}
            <Text style={styles.detail}>{status_line}</Text>
          </View>
        </View>
      </View>

      <InlineError message={photo.error_message} onRetry={photo.retry} style={styles.error} />
      <PermissionNotice
        message={photo.notice ? photo.notice.message : ''}
        show_settings={photo.notice ? photo.notice.show_settings : false}
        onDismiss={photo.clearNotice}
        testID="profile-photo-notice"
      />

      <ButtonRow style={styles.buttons}>
        <Button
          title="Choose from library"
          icon="images-outline"
          variant="secondary"
          size="small"
          disabled={photo.is_saving}
          onPress={() => photo.pick('library')}
        />
        <Button
          title="Take a photo"
          icon="camera-outline"
          variant="secondary"
          size="small"
          disabled={photo.is_saving}
          onPress={() => photo.pick('camera')}
        />
      </ButtonRow>
      {has_photo ? (
        <Button
          title="Remove photo"
          icon="trash-outline"
          variant="tertiary"
          size="small"
          disabled={photo.is_saving}
          onPress={confirmRemove}
          accessibilityHint="Asks before removing"
          style={styles.remove}
        />
      ) : null}
    </View>
  );
}

export default ProfilePhotoCard;

const styles = themedStyles((COLORS) => ({
  box: {
    marginBottom: SPACING.md,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  text: {
    flex: 1,
  },
  label: {
    ...TYPE.label,
    color: COLORS.text,
  },
  status_row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.xxs,
  },
  spinner: {
    marginRight: SPACING.xs,
  },
  detail: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    flexShrink: 1,
  },
  error: {
    marginTop: SPACING.sm,
  },
  buttons: {
    marginTop: SPACING.md,
  },
  remove: {
    alignSelf: 'flex-start',
    marginHorizontal: 0,
    marginTop: SPACING.xs,
  },
}));
