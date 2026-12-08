import { useState } from 'react';
import { useAuth } from '../../../store/AuthContext';
import { useDemoAvatars } from '../../../store/WorkOrdersContext';
import { useToast } from '../../../components/ui/Toast';
import { pickPhotos } from '../../../util/photoPicker';
import { uploadAvatar, removeAvatar } from '../../../util/data/avatars';
import { hapticSuccess } from '../../../util/haptics';
import {
  avatarErrorMessage,
  profileDeniedMessage,
  profile_picker_options,
} from '../utils/profilePhoto';

// profile photos: picking, uploading, and removing my own photo, for the card in Settings
// status is 'idle', 'saving' (uploading or removing, the buttons wait), or 'error' (the message and Retry show)
// in the demo nothing goes to a server, the picked file just becomes that demo side's photo
export function useProfilePhoto() {
  const auth = useAuth();
  const demo = useDemoAvatars();
  const toast = useToast();
  const [status, setStatus] = useState('idle');
  const [error_message, setErrorMessage] = useState('');
  // what Retry does again: { kind: 'upload', photo } or { kind: 'remove' }
  const [last_try, setLastTry] = useState(null);
  // the permission note, { message, show_settings } or null
  const [notice, setNotice] = useState(null);
  const [progress, setProgress] = useState(0);

  // sends one picked photo, or puts it on the demo side
  async function save(photo) {
    setLastTry({ kind: 'upload', photo: photo });
    setErrorMessage('');
    if (demo.demo_mode) {
      demo.setDemoAvatar(demo.demo_role, photo.uri);
      setStatus('idle');
      hapticSuccess();
      return;
    }
    setStatus('saving');
    setProgress(0);
    try {
      const avatar_url = await uploadAvatar(photo, setProgress);
      auth.updateUser({ avatarUrl: avatar_url });
      setStatus('idle');
      setLastTry(null);
      hapticSuccess();
      toast.show('Profile photo saved', 'checkmark-circle-outline');
    } catch (error) {
      console.log('Could not save the profile photo', error.code);
      setErrorMessage(avatarErrorMessage(error));
      setStatus('error');
    }
  }

  // source is 'camera' or 'library', a cancel changes nothing and a no shows the note
  async function pick(source) {
    setNotice(null);
    const result = await pickPhotos(source, profile_picker_options);
    if (result.status === 'denied') {
      setNotice({
        message: profileDeniedMessage(source, result.can_ask_again),
        show_settings: !result.can_ask_again,
      });
      return;
    }
    if (result.status === 'error') {
      setNotice({ message: result.message, show_settings: false });
      return;
    }
    if (result.status !== 'picked') {
      return;
    }
    const asset = result.assets[0];
    await save({ uri: asset.uri, mime_type: asset.mimeType, width: asset.width });
  }

  // no photo anymore (the screen asks first)
  async function remove() {
    setLastTry({ kind: 'remove' });
    setErrorMessage('');
    if (demo.demo_mode) {
      demo.setDemoAvatar(demo.demo_role, null);
      setStatus('idle');
      return;
    }
    setStatus('saving');
    try {
      await removeAvatar();
      auth.updateUser({ avatarUrl: null });
      setStatus('idle');
      setLastTry(null);
      toast.show('Profile photo removed', 'checkmark-circle-outline');
    } catch (error) {
      console.log('Could not remove the profile photo', error.code);
      setErrorMessage(avatarErrorMessage(error));
      setStatus('error');
    }
  }

  // tries the last upload or remove again, with the same photo
  function retry() {
    if (last_try && last_try.kind === 'upload') {
      return save(last_try.photo);
    }
    if (last_try && last_try.kind === 'remove') {
      return remove();
    }
    setStatus('idle');
    setErrorMessage('');
    return Promise.resolve();
  }

  return {
    status,
    is_saving: status === 'saving',
    error_message,
    notice,
    progress,
    pick,
    remove,
    retry,
    clearNotice: () => setNotice(null),
  };
}
