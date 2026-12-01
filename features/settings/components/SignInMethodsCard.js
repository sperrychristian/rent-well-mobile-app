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
} from '../../../util/appleAuth';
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
// linked address (a Hide My Email one reads "Hidden by Apple"), Link asks for the password first when the
// account has one, and Unlink asks first and is off when it's the only way left to sign in
function SignInMethodsCard() {
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // the provider waiting for the password before it links, null when none is
  const [linking, setLinking] = useState(null);
  const [password, setPassword] = useState('');
  const [apple_ok, setAppleOk] = useState(false);
  const google_ok = isGoogleAvailable();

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

  function identityFor(provider) {
    return info ? info.identities.find((item) => item.provider === provider) || null : null;
  }

  // step 1: the provider's own sheet, step 2: the API links it (with the password when there is one)
  async function link(provider, current_password) {
    setBusy(true);
    setError('');
    try {
      if (provider === 'google') {
        const google = await signInWithGoogle();
        await linkGoogle(google.idToken, current_password);
      } else {
        const credential = await signInWithApple();
        await linkApple(credential, current_password);
      }
      setLinking(null);
      setPassword('');
      await load();
    } catch (link_error) {
      if (!isGoogleCancel(link_error) && !isAppleCancel(link_error)) {
        setError(link_error.message);
      }
    }
    setBusy(false);
  }

  function startLink(provider) {
    if (info && info.has_password) {
      setLinking(provider);
      setPassword('');
      return;
    }
    link(provider, null);
  }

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
              await unlinkIdentity(provider);
              await load();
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
            helperText={'So nobody else can add a way into your account.'}
          />
          <Button
            title={'Continue to ' + provider_names[linking]}
            disabled={busy || password === ''}
            onPress={() => link(linking, password)}
          />
          <Button
            title="Cancel"
            variant="tertiary"
            disabled={busy}
            onPress={() => setLinking(null)}
          />
        </View>
      ) : null}
    </Card>
  );
}

export default SignInMethodsCard;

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
