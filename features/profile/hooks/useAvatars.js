import { useAuth } from '../../../store/AuthContext';
import { useDemoAvatars } from '../../../store/WorkOrdersContext';
import { demoAvatarFor, refreshOnce } from '../utils/profilePhoto';

// profile photos: what an Avatar needs, { uri, onLoadError }. in the demo the photo is the file picked on
// the phone, with an account it's the server's signed url, and a url that won't load (they last 5 minutes)
// reloads the data it came from, at most once every 30 seconds per kind of data

// my own photo, for the home's top bar and Settings
export function useMyAvatar() {
  const auth = useAuth();
  const demo = useDemoAvatars();
  if (demo.demo_mode) {
    return { uri: demo.demo_avatars ? demo.demo_avatars[demo.demo_role] : null, onLoadError: null };
  }
  const user = auth ? auth.user : null;
  return {
    uri: user ? user.avatarUrl : null,
    onLoadError: auth ? () => refreshOnce('me', auth.reloadUser) : null,
  };
}

// someone else's photo, without a hook, for rows drawn inside a list's map. demo is what useDemoAvatars()
// gave back, person is { id, name } (the demo matches the demo landlord and Sam by these), avatar_url is
// what the server sent with them, reload fetches that data again, refresh_key names it
export function avatarFor(demo, person, avatar_url, reload, refresh_key) {
  if (demo && demo.demo_mode) {
    return { uri: demoAvatarFor(demo.demo_avatars, person), onLoadError: null };
  }
  return {
    uri: avatar_url || null,
    onLoadError: reload ? () => refreshOnce(refresh_key || 'people', reload) : null,
  };
}

// the same as avatarFor, as a hook for a screen or a row component
export function usePersonAvatar(person, avatar_url, reload, refresh_key) {
  const demo = useDemoAvatars();
  return avatarFor(demo, person, avatar_url, reload, refresh_key);
}
