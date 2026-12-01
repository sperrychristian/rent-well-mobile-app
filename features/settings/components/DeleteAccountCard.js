import { useState } from 'react';
import { Text, Alert } from 'react-native';
import Card from '../../../components/Card';
import Button from '../../../components/ui/Button';
import InlineError from '../../../components/ui/InlineError';
import { useAuth } from '../../../store/AuthContext';
import { deleteAccount } from '../../../util/data/identities';
import { SPACING, TYPE } from '../../../constants/theme';
import { themedStyles } from '../../../util/themedStyles';

export const delete_explanation =
  'This deletes your Rent Well profile and signs you out on this phone. Records other people still need, ' +
  'like rent payments and work orders on a landlord’s ledger, are kept without your name. ' +
  'Sign in with Google or Apple is disconnected too. This can’t be undone.';

// Phase 3: Settings, Delete my account. It asks first and says what goes and what stays, then DELETE /me,
// and on success everything on this phone for the account goes (AuthContext.forgetAccount)
// a landlord with tenants still living there or payments still in progress gets the server's reason instead
function DeleteAccountCard() {
  const { forgetAccount } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function runDelete() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount();
      await forgetAccount();
    } catch (delete_error) {
      setError(delete_error.message);
      setBusy(false);
    }
  }

  function confirm() {
    Alert.alert('Delete your account?', delete_explanation, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Account', style: 'destructive', onPress: runDelete },
    ]);
  }

  return (
    <Card>
      <Text style={styles.heading}>Delete account</Text>
      <Text style={styles.detail}>
        Deletes your profile for good. You&apos;ll be asked to confirm first.
      </Text>
      <InlineError message={error} onRetry={() => setError('')} retry_label="OK" />
      <Button
        title="Delete My Account"
        icon="trash-outline"
        variant="destructive"
        loading={busy}
        onPress={confirm}
        style={styles.button}
      />
    </Card>
  );
}

export default DeleteAccountCard;

const styles = themedStyles((COLORS) => ({
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  detail: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginBottom: SPACING.sm,
  },
  button: {
    marginTop: SPACING.sm,
  },
}));
