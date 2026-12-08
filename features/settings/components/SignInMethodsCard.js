import { useEffect, useState } from 'react';
import { View, Text, Alert, ActivityIndicator } from 'react-native';
import Card from '../../../components/Card';
import Button from '../../../components/ui/Button';
import InlineError from '../../../components/ui/InlineError';
import AuthInput from '../../../components/Auth/AuthInput';
import {
  getIdentities,
  linkGoogle,
  linkApple,
  unlinkIdentity,
} from '../../../util/data/identities';
import { isGoogleAvailable, signInWithGoogle, isGoogleCancel } from '../../../util/googleAuth';
import {
  isAppleAvailable,
  signInWithApple,
  isAppleCancel,
  displayEmail,
  apple_user_key,
} from '../../../util/appleAuth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { googleSignInEnabled, appleSignInEnabled } from '../../../constants/features';
import { SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';

const provider_names = { google: 'Google', apple: 'Apple' };

// how many ways this account can sign in, the last one can't be taken away
export function methodCount(info) {
  if (!info) {
    return 0;
  }
  return (info.has_password ? 1 : 0) + info.identities.length;
}

// Phase 3: Settings, Sign-in methods. Email shows whether there's a password, Google and Apple show the
// linked address (a Hide My Email one reads "Hidden by Apple"), Link tries without a password and only asks
// for it when the server says PASSWORD_REQUIRED, and Unlink asks first and is off when it's the only way
// left to sign in
function SignInMethodsCard() {
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // the provider waiting for the password before it links, null when none is
  const [linking, setLinking] = useState(null);
  // the Google or Apple answer from the first try, reused when the password comes so the sheet doesn't show twice
  const [held, setHeld] = useState(null);
  const [password, setPassword] = useState('');
  const [apple_ok, setAppleOk] = useState(false);
  const google_ok = isGoogleAvailable();

  // loads which sign-in methods are linked to this account
  async function load() {
    try {
      setInfo(await getIdentities());
      setStatus('ready');
      setError('');
    } catch (load_error) {
      setStatus(info ? 'ready' : 'error');
      setError(load_error.message);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the methods when the card opens is the point
    load();
    let active = true;
    isAppleAvailable().then((available) => active && setAppleOk(available));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the linked identity for google or apple, or null
  function identityFor(provider) {
    return info ? info.identities.find((item) => item.provider === provider) || null : null;
  }

  // step 1: the provider's own sheet, step 2: the API links it, step 3: if the server wants the password,
  // the box shows and the same credential goes again with it
  async function sendLink(provider, credential, current_password) {
    const next =
      provider === 'google'
        ? await linkGoogle(credential.idToken, current_password)
        : await linkApple(credential, current_password);
    setInfo(next);
    setLinking(null);
    setHeld(null);
    setPassword('');
  }

  // opens Google or Apple sign in, then links what comes back
  async function startLink(provider) {
    setBusy(true);
    setError('');
    let credential = null;
    try {
      credential = provider === 'google' ? await signInWithGoogle() : await signInWithApple();
      await sendLink(provider, credential, null);
    } catch (link_error) {
      if (link_error && link_error.code === 'PASSWORD_REQUIRED' && credential) {
        setHeld(credential);
        setLinking(provider);
        setPassword('');
      } else if (!isGoogleCancel(link_error) && !isAppleCancel(link_error)) {
        setError(link_error.message);
      }
    }
    setBusy(false);
  }

  // sends the link again with the password the server asked for
  async function finishLink() {
    setBusy(true);
    setError('');
    try {
      await sendLink(linking, held, password);
    } catch (link_error) {
      setError(link_error.message);
    }
    setBusy(false);
  }

  // asks before unlinking a sign-in method
  function confirmUnlink(provider) {
    Alert.alert(
      'Unlink ' + provider_names[provider] + '?',
      "You won't be able to sign in with " + provider_names[provider] + ' until you link it again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unlink',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            setError('');
            try {
              setInfo(await unlinkIdentity(provider));
              // the launch check has nothing to ask Apple about anymore
              if (provider === 'apple') {
                AsyncStorage.removeItem(apple_user_key).catch(() => {});
              }
            } catch (unlink_error) {
              setError(unlink_error.message);
            }
            setBusy(false);
          },
        },
      ],
    );
  }

  if (status === 'loading') {
    return (
      <Card>
        <Text style={styles.heading}>Sign-in methods</Text>
        <ActivityIndicator
          accessibilityRole="progressbar"
          accessibilityLabel="Loading sign-in methods"
        />
      </Card>
    );
  }

  if (status === 'error') {
    return (
      <Card>
        <Text style={styles.heading}>Sign-in methods</Text>
        <InlineError message={error} onRetry={load} />
      </Card>
    );
  }

  const is_last = methodCount(info) <= 1;

  // one row for a provider: its name, whether it's linked, and the button
  function providerRow(provider, available) {
    const identity = identityFor(provider);
    return (
      <View style={styles.row} key={provider}>
        <View style={styles.row_text}>
          <Text style={styles.body}>{provider_names[provider]}</Text>
          <Text style={styles.detail}>
            {identity ? displayEmail(identity.email) || 'Linked' : 'Not linked'}
          </Text>
          {identity && is_last ? (
            <Text style={styles.detail}>
              {"It's your only way to sign in, so it can't be unlinked."}
            </Text>
          ) : null}
        </View>
        {identity ? (
          <Button
            title="Unlink"
            variant="tertiary"
            size="small"
            disabled={busy || is_last}
            onPress={() => confirmUnlink(provider)}
            accessibilityLabel={'Unlink ' + provider_names[provider]}
          />
        ) : available ? (
          <Button
            title="Link"
            variant="secondary"
            size="small"
            disabled={busy}
            onPress={() => startLink(provider)}
            accessibilityLabel={'Link ' + provider_names[provider]}
          />
        ) : null}
      </View>
    );
  }

  return (
    <Card>
      <Text style={styles.heading}>Sign-in methods</Text>
      <InlineError message={error} onRetry={() => setError('')} retry_label="OK" />
      <View style={styles.row}>
        <View style={styles.row_text}>
          <Text style={styles.body}>Email and password</Text>
          <Text style={styles.detail}>{info.has_password ? 'On' : 'No password set'}</Text>
        </View>
      </View>
      {!info.has_password ? (
        <Text style={styles.detail}>
          You sign in with Google or Apple, so there&apos;s no password to change or reset.
        </Text>
      ) : null}
      {providerRow('google', google_ok)}
      {providerRow('apple', apple_ok)}
      {linking ? (
        <View style={styles.link_box}>
          <AuthInput
            label="Current password"
            value={password}
            onUpdateValue={setPassword}
            secure
            autoComplete="current-password"
            textContentType="password"
            helperText={
              'To link ' +
              provider_names[linking] +
              ', so nobody else can add a way into your account.'
            }
          />
          <Button
            title="Confirm Password"
            disabled={busy || password === ''}
            onPress={finishLink}
          />
          <Button
            title="Cancel"
            variant="tertiary"
            disabled={busy}
            onPress={() => {
              setLinking(null);
              setHeld(null);
            }}
          />
        </View>
      ) : null}
    </Card>
  );
}

// milestone 3 follow-ups: with Google and Apple both off in this build the card would only say "Email
// and password: On" with nothing to tap, so Settings leaves it out (and never asks the server for the list)
export function hasSignInChoices(options) {
  return googleSignInEnabled(options) || appleSignInEnabled(options);
}

// the card, or nothing when there's no Google or Apple to link in this build
function SignInMethodsSection() {
  if (!hasSignInChoices()) {
    return null;
  }
  return <SignInMethodsCard />;
}

export default SignInMethodsSection;

const styles = themedStyles((COLORS) => ({
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  row_text: {
    flex: 1,
  },
  body: {
    ...TYPE.body,
    color: COLORS.text,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
  },
  link_box: {
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
}));
