import { Component } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from './PrimaryButton';
import { COLORS, FONTS, TYPE, SPACING } from '../constants/theme';
import { themedStyles } from '../util/themedStyles';

// Phase 2: one friendly screen when something in the app throws while drawing, instead of a white screen
// Try Again draws the app again from the top, the error itself is only logged by its name, never its details
// (it's a class because React only catches render errors in a class with getDerivedStateFromError)
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { has_error: false };
    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError() {
    return { has_error: true };
  }

  componentDidCatch(error) {
    console.log('The app hit an error it could not draw past', error && error.name);
    if (this.props.onError) {
      try {
        this.props.onError(error);
      } catch {
        // reporting can't break the friendly screen
      }
    }
  }

  retry() {
    this.setState({ has_error: false });
  }

  render() {
    if (!this.state.has_error) {
      return this.props.children;
    }
    return (
      <View style={styles.screen} accessibilityRole="alert">
        <Ionicons name="alert-circle-outline" size={48} color={COLORS.text_muted} />
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          Rent Well hit a problem drawing this screen. Your data is safe. Try again, and if it keeps
          happening, close the app and open it again.
        </Text>
        <PrimaryButton title="Try Again" icon="refresh-outline" onPress={this.retry} />
      </View>
    );
  }
}

export default ErrorBoundary;

const styles = themedStyles((COLORS) => ({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
    backgroundColor: COLORS.background,
  },
  title: {
    ...TYPE.empty_title,
    color: COLORS.title,
    textAlign: 'center',
  },
  body: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 22,
    color: COLORS.text_muted,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
}));
