import { useState, useEffect } from 'react';
import AuthContent from '../../../components/Auth/AuthContent';
import SocialSignIn from '../../../components/Auth/SocialSignIn';
import { useAuth } from '../../../store/AuthContext';
import { authErrorMessage } from '../../../util/auth';
import { describeAuthFailure } from '../utils/authErrors';

// assignment 12: the lecture's LoginScreen, isAuthenticating shows the "Logging in..." overlay while
// Firebase answers, and AuthContent below it is the form. login comes from AuthContext, which calls util/auth.js
function LoginScreen(props) {
  const { login, session_expired, auth_notice, clearAuthNotice } = useAuth();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  // Phase 3: the words on the overlay while a Google or Apple sign in runs, '' when none is
  const [social_busy, setSocialBusy] = useState('');
  // expired is set when the app sent someone here because their session ran out
  // it comes from the auth context now, so only ids ever travel as route params
  const [server_error, setServerError] = useState(
    session_expired ? authErrorMessage('TOKEN_EXPIRED') : auth_notice || '',
  );
  // Phase 3: a notice (like an expired Finish setup) shows once, then it's cleared
  useEffect(() => {
    if (auth_notice && clearAuthNotice) {
      clearAuthNotice();
    }
  }, [auth_notice, clearAuthNotice]);
  const [server_fields, setServerFields] = useState({});

  // logs in through AuthContext, and shows the server's message or field errors if it says no
  async function loginHandler(credentials) {
    setIsAuthenticating(true);
    setServerError('');
    setServerFields({});
    try {
      await login(credentials.email, credentials.password);
      // reset so back can't return to the login form
      // App.js does that reset itself now: once the user is set it starts a fresh navigator on their home
      // (homeRouteFor), and the signed-out stack doesn't even have the homes to reset to
    } catch (error) {
      const failure = describeAuthFailure(error);
      setServerError(failure.message);
      setServerFields(failure.field_errors);
      setIsAuthenticating(false);
    }
  }

  return (
    <AuthContent
      mode="login"
      subtitle="Log in with your email and password."
      submitTitle="Log In"
      loadingMessage={social_busy || 'Logging in...'}
      isAuthenticating={isAuthenticating || !!social_busy}
      onAuthenticate={loginHandler}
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
      links={[
        { label: 'New landlord? Create an account', to: 'RegisterOwner' },
        { label: 'I have an invite code', to: 'RegisterTenant' },
      ]}
    />
  );
}

export default LoginScreen;
