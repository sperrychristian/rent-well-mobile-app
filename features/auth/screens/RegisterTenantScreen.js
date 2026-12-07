import { useState } from 'react';
import AuthContent from '../../../components/Auth/AuthContent';
import SocialSignIn from '../../../components/Auth/SocialSignIn';
import { useAuth } from '../../../store/AuthContext';
import { normalizeInviteCode } from '../utils/authValidation';
import { describeAuthFailure } from '../utils/authErrors';

// assignment 12: the lecture's SignupScreen for tenants: the invite code from the landlord comes first
// (checked against the invites node after the Firebase account is made), then the name, email, and passwords
function RegisterTenantScreen(props) {
  const { registerTenant } = useAuth();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  // Phase 3: the words on the overlay while a Google or Apple sign in runs, '' when none is
  const [social_busy, setSocialBusy] = useState('');
  const [server_error, setServerError] = useState('');
  const [server_fields, setServerFields] = useState({});

  // makes a tenant account with the landlord's invite code, cleaned up first so dashes and case don't matter
  async function signupHandler(credentials) {
    setIsAuthenticating(true);
    setServerError('');
    setServerFields({});
    try {
      await registerTenant({
        invite_code: normalizeInviteCode(credentials.invite_code),
        name: credentials.name,
        email: credentials.email,
        password: credentials.password,
      });
      // App.js starts a fresh navigator on the new account's home (homeRouteFor) as soon as it's signed in
    } catch (error) {
      const failure = describeAuthFailure(error);
      setServerError(failure.message);
      setServerFields(failure.field_errors);
      setIsAuthenticating(false);
    }
  }

  return (
    <AuthContent
      mode="tenant"
      subtitle="Join your rental with the code from your landlord."
      submitTitle="Join"
      loadingMessage={social_busy || 'Creating user...'}
      isAuthenticating={isAuthenticating || !!social_busy}
      onAuthenticate={signupHandler}
      serverError={server_error}
      serverFieldErrors={server_fields}
      belowForm={
        <SocialSignIn
          disabled={isAuthenticating}
          onBusy={setSocialBusy}
          onError={(failure) => {
            setServerError(failure.message);
            setServerFields(failure.field_errors);
          }}
        />
      }
      links={[{ label: 'Already have an account? Log in', to: 'Login' }]}
    />
  );
}

export default RegisterTenantScreen;
