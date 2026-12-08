import { useState, useRef } from 'react';
import { View, Text, ScrollView, Pressable, Share, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../../../components/Card';
import PrimaryButton from '../../../components/PrimaryButton';
import TextField from '../../../components/TextField';
import ErrorState from '../../../components/ErrorState';
import KeyboardAvoider from '../../../components/forms/KeyboardAvoider';
import { useTenants } from '../../../store/TenantsContext';
import { pendingInvites, formatInviteCode, inviteShareText } from '../utils/inviteHelpers';
import { COLORS, SPACING, TYPE, RADIUS, BORDER, SIZES } from '../../../constants/theme';
import { list_styles } from '../../../components/ui/listStyles';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { useNavigation } from '@react-navigation/native';
import ScreenState from '../../../components/ui/ScreenState';

// the landlord makes an invite code for a tenant, shares it, and sees the ones still waiting
function InviteTenantScreen() {
  const focus_navigation = useNavigation();
  // Firebase has no live updates, so this screen reloads quietly when it comes back into view
  useRefreshOnFocus(focus_navigation, ['tenants']);
  const insets = useSafeAreaInsets();
  // the header sits above this screen now, so the keyboard lift has to count its height too
  // milestone 3 device fixes: KeyboardAvoider sits flush with the bottom of the screen, so the header
  // no longer changes how much it lifts, and the header height isn't needed here anymore
  const keyboard_scroll_ref = useRef(null);

  // properties and invites come from the shared tenants data, so this works the same in the demo and for real
  const {
    status: tenants_status,
    error_message,
    properties,
    invites,
    refresh,
    addProperty,
    createInvite,
  } = useTenants();
  // loading, ready, or error for the first load of properties and invites
  const status = tenants_status;
  const [picked_property_id, setPropertyId] = useState(null);
  // the add property form shows on its own when there are no properties yet
  const [adding_property, setAddingProperty] = useState(false);
  const [property_name, setPropertyName] = useState('');
  const [property_address, setPropertyAddress] = useState('');
  const [tenant_name, setTenantName] = useState('');
  const [unit_label, setUnitLabel] = useState('');
  const [field_errors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [created_invite, setCreatedInvite] = useState(null);

  // the first property is picked until another one is tapped
  const property_id =
    picked_property_id && properties.some((property) => property.id === picked_property_id)
      ? picked_property_id
      : properties.length > 0
        ? properties[0].id
        : null;
  const show_property_form = adding_property || properties.length === 0;

  // Try Again on the error loads the properties and invites again
  function retry() {
    refresh();
  }

  // the property's name for an invite, or '' if it was deleted
  function propertyName(id) {
    const property = properties.find((item) => item.id === id);
    return property ? property.name : '';
  }

  // adds a property right here, so a brand new landlord can invite without leaving the screen
  async function handleAddProperty() {
    const errors = {};
    if (property_name.trim() === '' || property_name.trim().length > 120) {
      errors.name = 'Enter a property name (up to 120 characters).';
    }
    if (property_address.trim() === '' || property_address.trim().length > 300) {
      errors.address = 'Enter the address (up to 300 characters).';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setBusy(true);
    try {
      const property = await addProperty(property_name.trim(), property_address.trim());
      setPropertyId(property.id);
      setAddingProperty(false);
      setPropertyName('');
      setPropertyAddress('');
    } catch (error) {
      setFieldErrors(error.field_errors || {});
      Alert.alert('Property not added', error.message);
    }
    setBusy(false);
  }

  // checks the fields, makes the invite, and shows its code to share
  async function handleCreateInvite() {
    const errors = {};
    if (!property_id) {
      errors.property = 'Pick a property first.';
    }
    if (tenant_name.trim() === '' || tenant_name.trim().length > 100) {
      errors.tenantName = "Enter the tenant's name (up to 100 characters).";
    }
    if (unit_label.trim().length > 50) {
      errors.unitLabel = 'Keep the unit under 50 characters.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setBusy(true);
    try {
      const invite = await createInvite({
        property_id: property_id,
        tenant_name: tenant_name.trim(),
        unit_label: unit_label.trim(),
      });
      setCreatedInvite(invite);
      setTenantName('');
      setUnitLabel('');
    } catch (error) {
      setFieldErrors(error.field_errors || {});
      Alert.alert('Invite not created', error.message);
    }
    setBusy(false);
  }

  // opens the share sheet with the code and how to sign up
  async function shareInvite(invite) {
    try {
      await Share.share({ message: inviteShareText(invite, propertyName(invite.propertyId)) });
    } catch (error) {
      console.log('Could not open the share sheet', error.message);
    }
  }

  let content;
  if (status === 'loading') {
    content = (
      <ScreenState status="loading" label="Loading your properties" style={styles.spinner} />
    );
  } else if (status === 'error') {
    content = <ErrorState message={error_message} onRetry={retry} />;
  } else {
    const pending = pendingInvites(invites);
    content = (
      <View>
        {/* the newest code stays up top until another invite is made */}
        {created_invite && (
          <Card>
            <Text style={styles.label}>Invite code for {created_invite.tenantName}</Text>
            <Text style={styles.code} selectable>
              {formatInviteCode(created_invite.code)}
            </Text>
            <Text style={styles.helper}>
              Works once. Expires {created_invite.expiresAt.slice(0, 10)}.
            </Text>
            <PrimaryButton
              title="Share Code"
              icon="share-outline"
              variant="primary"
              onPress={() => shareInvite(created_invite)}
              style={styles.share_button}
            />
          </Card>
        )}

        <Card>
          <Text style={styles.heading}>{show_property_form ? 'Add a Property' : 'New Invite'}</Text>
          {show_property_form ? (
            <View>
              {properties.length === 0 && (
                <Text style={styles.helper_block}>
                  Add the property first, then you can invite its tenants.
                </Text>
              )}
              <TextField
                label="Property name"
                value={property_name}
                onChangeText={setPropertyName}
                error={field_errors.name}
                placeholder="e.g. Maple Court"
              />
              <TextField
                label="Address"
                value={property_address}
                onChangeText={setPropertyAddress}
                error={field_errors.address}
                placeholder="e.g. 12 Maple St, Springfield"
              />
              <View style={styles.button_row}>
                {properties.length > 0 && (
                  <PrimaryButton
                    title="Cancel"
                    variant="secondary"
                    onPress={() => {
                      setAddingProperty(false);
                      setFieldErrors({});
                    }}
                    style={styles.cancel_button}
                  />
                )}
                <PrimaryButton
                  title={busy ? 'Saving...' : 'Add Property'}
                  variant="primary"
                  loading={busy}
                  onPress={busy ? undefined : handleAddProperty}
                  style={styles.save_button}
                />
              </View>
            </View>
          ) : (
            <View>
              <Text style={styles.label}>Property</Text>
              <View style={styles.wrap_row}>
                {properties.map((property) => (
                  <Pressable
                    key={property.id}
                    onPress={() => setPropertyId(property.id)}
                    hitSlop={{ top: 8, bottom: 8 }}
                    style={[styles.chip, property_id === property.id && styles.chip_active]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: property_id === property.id }}
                  >
                    <Text style={styles.chip_text}>{property.name}</Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => {
                    setAddingProperty(true);
                    setFieldErrors({});
                  }}
                  hitSlop={{ top: 8, bottom: 8 }}
                  style={styles.chip}
                  accessibilityRole="button"
                >
                  <Text style={styles.chip_text}>+ Add property</Text>
                </Pressable>
              </View>
              {field_errors.property ? (
                <Text style={styles.error}>{field_errors.property}</Text>
              ) : null}
              <TextField
                label="Tenant name"
                value={tenant_name}
                onChangeText={setTenantName}
                error={field_errors.tenantName}
                placeholder="Full name"
              />
              <TextField
                label="Unit (optional)"
                value={unit_label}
                onChangeText={setUnitLabel}
                error={field_errors.unitLabel}
                placeholder="e.g. Unit 2B"
              />
              <PrimaryButton
                title={busy ? 'Creating...' : 'Create Invite'}
                icon="person-add-outline"
                variant="primary"
                loading={busy}
                onPress={busy ? undefined : handleCreateInvite}
                style={styles.create_button}
              />
            </View>
          )}
        </Card>

        <Text style={styles.section_label}>Pending invites</Text>
        {pending.length === 0 ? (
          <Text style={styles.empty_text}>No pending invites.</Text>
        ) : (
          pending.map((invite) => (
            <View key={invite.id} style={styles.invite_row}>
              <View style={styles.invite_text}>
                <Text style={styles.invite_code}>{formatInviteCode(invite.code)}</Text>
                <Text style={styles.detail}>{invite.tenantName}</Text>
                <Text style={styles.detail}>
                  {propertyName(invite.propertyId) +
                    (invite.unitLabel ? ', ' + invite.unitLabel : '')}
                </Text>
                <Text style={styles.detail}>Expires {invite.expiresAt.slice(0, 10)}</Text>
              </View>
              <Pressable
                onPress={() => shareInvite(invite)}
                hitSlop={4}
                style={styles.share_icon}
                accessibilityRole="button"
                accessibilityLabel={'Share invite for ' + invite.tenantName}
              >
                <Ionicons name="share-outline" size={24} color={COLORS.cta} />
              </Pressable>
            </View>
          ))
        )}
      </View>
    );
  }

  return (
    // iOS needs padding to lift the form, Android already resizes the window
    <KeyboardAvoider
      style={styles.container}
      content_pads_inset={false}
      scroll_ref={keyboard_scroll_ref}
    >
      <ScrollView
        ref={keyboard_scroll_ref}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.lg }]}
      >
        {content}
      </ScrollView>
    </KeyboardAvoider>
  );
}

export default InviteTenantScreen;

const styles = themedStyles((COLORS) => ({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: SIZES.screen_padding,
    width: '100%',
    maxWidth: SIZES.content_max_width,
    alignSelf: 'center',
  },
  spinner: {
    marginTop: SPACING.lg,
  },
  heading: {
    ...TYPE.heading,
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
  label: {
    ...TYPE.label,
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  helper: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    textAlign: 'center',
  },
  helper_block: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginBottom: SPACING.sm,
  },
  code: {
    fontFamily: TYPE.display.fontFamily,
    fontSize: TYPE.figure.fontSize,
    lineHeight: TYPE.figure.lineHeight,
    color: COLORS.cta,
    backgroundColor: COLORS.surface_sunken,
    borderRadius: RADIUS.md,
    borderWidth: BORDER.hairline,
    borderColor: COLORS.border,
    overflow: 'hidden',
    paddingVertical: SPACING.sm,
    textAlign: 'center',
    marginVertical: SPACING.sm,
  },
  share_button: {
    marginTop: SPACING.md,
    marginHorizontal: 0,
  },
  wrap_row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  chip: {
    ...list_styles.chip,
  },
  chip_active: {
    ...list_styles.chip_active,
  },
  chip_text: {
    ...list_styles.chip_text,
  },
  error: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.danger_text,
    marginBottom: SPACING.sm,
  },
  button_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  cancel_button: {
    flex: 1,
    marginHorizontal: 0,
  },
  save_button: {
    flex: 1,
    marginHorizontal: 0,
  },
  create_button: {
    marginHorizontal: 0,
    marginTop: SPACING.sm,
  },
  section_label: {
    ...TYPE.label,
    color: COLORS.text_muted,
    textTransform: 'uppercase',
    letterSpacing: TYPE.overline.letterSpacing,
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
    marginLeft: SPACING.xs,
  },
  empty_text: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginLeft: SPACING.xs,
  },
  // the Hearth pass: a ruled row on the paper, no box
  invite_row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: SIZES.row_min_height,
    paddingVertical: SPACING.md,
    borderTopWidth: BORDER.hairline,
    borderTopColor: COLORS.hairline,
  },
  invite_text: {
    flex: 1,
  },
  invite_code: {
    ...TYPE.title,
    color: COLORS.cta,
    letterSpacing: 1,
  },
  detail: {
    ...list_styles.detail,
  },
  // a full 44pt circle so share is easy to hit
  share_icon: {
    width: SIZES.touch,
    height: SIZES.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
