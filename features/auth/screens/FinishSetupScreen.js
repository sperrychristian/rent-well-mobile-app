import { useState } from 'react';
import { View, Text } from 'react-native';
import AuthLayout from '../components/AuthLayout';
import AuthInput from '../../../components/Auth/AuthInput';
import LoadingOverlay from '../../../components/Auth/LoadingOverlay';
import Button from '../../../components/ui/Button';
import ChoiceChips from '../../../components/forms/ChoiceChips';
import { useAuth } from '../../../store/AuthContext';
import { checkName, checkInviteCode, normalizeInviteCode } from '../utils/authValidation';
import { describeAuthFailure } from '../utils/authErrors';
import { displayEmail } from '../../../util/appleAuth';
import { SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';

const role_options = [
  { key: 'owner', label: 'Landlord', spoken: "I'm a landlord" },
  { key: 'tenant', label: 'Tenant', spoken: "I'm a tenant with an invite code" },
];

// Phase 3: a Google or Apple sign in with no Rent Well account yet ends up here
// the email from Google or Apple is read only, the name starts filled in, and a tenant adds their invite code
// with the same checks as Tenant Sign Up. the signup token stays in AuthContext's memory, never on the phone,
// and when it's gone (expired or never there) this goes back to Login with a line saying why
function FinishSetupScreen(props) {
  const { pending_social, completeSocialSignUp, cancelSocialSignUp } = useAuth();
  const [name, setName] = useState(pending_social ? pending_social.name : '');
  const [role, setRole] = useState(null);
  const [invite_code, setInviteCode] = useState('');
  const [errors, setErrors] = useState({});
  const [server_error, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!pending_social) {
    return (
      <AuthLayout subtitle="Finish setting up your account." error="">
        <Text style={styles.body}>
          That sign up isn&apos;t here anymore. Start again from Log In.
        </Text>
        <Button title="Back to Log In" onPress={() => props.navigation.replace('Login')} />
      </AuthLayout>
    );
  }

  // checks the name and role, then finishes the Google or Apple sign up with the API
  async function submit() {
    if (busy) {
      return;
    }
    const next_errors = {
      name: checkName(name, true),
      role: role ? null : 'Pick landlord or tenant.',
      invite_code: role === 'tenant' ? checkInviteCode(invite_code) : null,
    };
    Object.keys(next_errors).forEach((key) => !next_errors[key] && delete next_errors[key]);
    setErrors(next_errors);
    if (Object.keys(next_errors).length > 0) {
      return;
    }
    setBusy(true);
    setServerError('');
    try {
      await completeSocialSignUp({
        role: role,
        name: name.trim(),
        invite_code: role === 'tenant' ? normalizeInviteCode(invite_code) : undefined,
      });
      // App.js starts a fresh navigator on the new account's home once it's signed in
    } catch (error) {
      setBusy(false);
      if (error.code === 'SIGNUP_TOKEN_INVALID') {
        props.navigation.replace('Login');
        return;
      }
      const failure = describeAuthFailure(error);
      setServerError(failure.message);
      setErrors((current) => ({ ...current, ...failure.field_errors }));
    }
  }

  // drops the half-done social sign up and goes back to Log In
  function cancel() {
    cancelSocialSignUp();
    props.navigation.replace('Login');
  }

  const provider_label = pending_social.provider === 'apple' ? 'Apple' : 'Google';

  return (
    <View style={styles.fill}>
      <AuthLayout
        subtitle={'You signed in with ' + provider_label + '. A few details and you are in.'}
        error={server_error}
      >
        <View style={styles.form}>
          <AuthInput
            label="Email"
            value={displayEmail(pending_social.email)}
            onUpdateValue={() => {}}
            editable={false}
            helperText={'From ' + provider_label + ", it can't be changed here."}
          />
          <AuthInput
            label="Your name"
            value={name}
            onUpdateValue={(text) => {
              setName(text);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
            isInvalid={!!errors.name}
            errorText={errors.name}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
          />
          <ChoiceChips
            label="I am a"
            options={role_options}
            selected={role}
            onSelect={(key) => {
              setRole(key);
              setErrors((current) => ({ ...current, role: undefined }));
            }}
            invalid={!!errors.role}
            errorText={errors.role}
          />
          {role === 'tenant' ? (
            <AuthInput
              label="Invite code"
              value={invite_code}
              onUpdateValue={(text) => {
                setInviteCode(text);
                setErrors((current) => ({ ...current, invite_code: undefined }));
              }}
              isInvalid={!!errors.invite_code}
              errorText={errors.invite_code}
              autoCapitalize="characters"
              placeholder="K7M2-QX9P"
            />
          ) : null}
          <Button title="Finish Setup" onPress={submit} disabled={busy} />
          <Button title="Cancel" variant="tertiary" onPress={cancel} disabled={busy} />
        </View>
      </AuthLayout>
      {busy ? <LoadingOverlay message="Setting up your account..." /> : null}
    </View>
  );
}

export default FinishSetupScreen;

const styles = themedStyles((COLORS) => ({
  fill: {
    flex: 1,
  },
  form: {
    gap: SPACING.md,
  },
  body: {
    ...TYPE.body,
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
}));
