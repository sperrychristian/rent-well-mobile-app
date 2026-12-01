import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useNavigation } from '@react-navigation/native';
import GoogleButton from './GoogleButton';
import { useAuth } from '../../store/AuthContext';
import { useTheme } from '../../store/ThemeContext';
import { isGoogleAvailable } from '../../util/googleAuth';
import { isAppleAvailable } from '../../util/appleAuth';
import { describeAuthFailure } from '../../features/auth/utils/authErrors';
import { SIZES, RADIUS, SPACING, TYPE } from '../../constants/theme';
import { themedStyles } from '../../util/themedStyles';

// Phase 3: the "or" line and the Sign in with Apple and Google buttons under the email form
// each button only shows when it can work (Apple on iOS with support, Google with its native module and ids),
// and none of it shows in the demo. props:
//   onBusy(message or ''), the screen shows its LoadingOverlay while it's set
//   onError({ message, field_errors }), the screen shows it in its error line
//   disabled, while the email form is sending
function SocialSignIn(props) {
  const navigation = useNavigation();
  const { signInWithGoogle, signInWithApple } = useAuth();
  const theme = useTheme();
  const [apple_ok, setAppleOk] = useState(false);
  const google_ok = isGoogleAvailable({ is_demo: props.is_demo });

  useEffect(() => {
    let active = true;
    isAppleAvailable({ is_demo: props.is_demo }).then((available) => {
      if (active) {
        setAppleOk(available);
      }
    });
    return () => {
      active = false;
    };
  }, [props.is_demo]);

  // a cancel is quiet, a new person goes to Finish setup, anything else shows in the screen's error line
  async function run(sign_in, busy_message) {
    props.onError({ message: '', field_errors: {} });
    props.onBusy(busy_message);
    try {
      const outcome = await sign_in();
      props.onBusy('');
      if (outcome && outcome.needs_profile) {
        navigation.navigate('FinishSetup');
      }
    } catch (error) {
      props.onBusy('');
      props.onError(describeAuthFailure(error));
    }
  }

  if (!apple_ok && !google_ok) {
    return null;
  }

  return (
    <View style={styles.block}>
      <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no">
        <View style={styles.line} />
        <Text style={styles.or}>or</Text>
        <View style={styles.line} />
      </View>
      {apple_ok ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={
            theme.is_dark
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={RADIUS.button}
          style={styles.apple}
          onPress={() => !props.disabled && run(signInWithApple, 'Signing in with Apple...')}
        />
      ) : null}
      {google_ok ? (
        <GoogleButton
          disabled={props.disabled}
          onPress={() => run(signInWithGoogle, 'Signing in with Google...')}
        />
      ) : null}
    </View>
  );
}

export default SocialSignIn;

const styles = themedStyles((COLORS) => ({
  block: {
    gap: SPACING.md,
    marginTop: SPACING.lg,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.hairline,
  },
  or: {
    ...TYPE.caption,
    color: COLORS.text_muted,
  },
  apple: {
    height: SIZES.button_medium,
    width: '100%',
  },
}));
