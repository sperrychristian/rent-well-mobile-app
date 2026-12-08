import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CommonActions } from '@react-navigation/native';
import { DrawerContentScrollView } from '@react-navigation/drawer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Wordmark from '../components/ui/Wordmark';
import SectionHeader from '../components/ui/SectionHeader';
import LogoutButton from '../features/auth/components/LogoutButton';
import { useAppRole } from '../features/auth/hooks/useAppRole';
import { useWorkOrders } from '../store/WorkOrdersContext';
import { useAuth } from '../store/AuthContext';
import Avatar from '../components/ui/Avatar';
import { useMyAvatar } from '../features/profile/hooks/useAvatars';
import { demo_landlord } from '../features/messages/data/sampleThreads';
import { demo_tenant } from '../features/tenants/data/sampleTenants';
import { navigation_map, hubs, tabs_route } from './navigationMap';
import { COLORS, SPACING, TYPE, BORDER, SIZES } from '../constants/theme';
import { themedStyles } from '../util/themedStyles';

// the drawer's state with its history cut back to the tabs and the picked screen, same routes and keys,
// so picking from the menu starts that section fresh: back goes to the tabs and the header shows the menu button
// (a link inside a section still adds to the history, so the screen it opens gets a back arrow)
export function menuPickState(state, route_name) {
  const tabs = state.routes.find((route) => route.name === tabs_route);
  const target = state.routes.find((route) => route.name === route_name) || tabs;
  const history = [{ type: 'route', key: tabs.key }];
  if (target.key !== tabs.key) {
    history.push({ type: 'route', key: target.key });
  }
  return { ...state, index: state.routes.indexOf(target), history };
}

// the words under the wordmark, so you always know which side you're on
export function roleLabel(role, demo_mode) {
  if (demo_mode) {
    return role === 'tenant' ? 'Demo, tenant view' : 'Demo, landlord view';
  }
  return role === 'tenant' ? 'Tenant' : 'Landlord';
}

// one plain row: a green line icon, the label, a hairline on top, and a soft fill on the one you're on
function DrawerRow(props) {
  const screen = navigation_map[props.route_name];
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={screen.nav_label}
      accessibilityState={{ selected: props.selected }}
      testID={'drawer-' + props.route_name}
      style={({ pressed }) => [
        styles.row,
        props.last && styles.last,
        (pressed || props.selected) && styles.row_on,
      ]}
    >
      <Ionicons name={screen.nav_icon} size={SIZES.row_icon} color={COLORS.cta} />
      <Text style={[styles.label, props.selected && styles.label_on]} numberOfLines={1}>
        {screen.nav_label}
      </Text>
    </Pressable>
  );
}

// the drawer: the wordmark and the role, the tab destinations first (so a drawer screen can get back to them),
// then the occasional sections in groups, all as plain rows on the paper with no cards or shadows
function DrawerContent(props) {
  const role = useAppRole() === 'tenant' ? 'tenant' : 'owner';
  const { demo_mode } = useWorkOrders();
  // final demo pass: my photo and name at the top of the drawer, a tap opens Settings where the photo changes
  const { user } = useAuth();
  const avatar = useMyAvatar();
  const demo_name = role === 'tenant' ? demo_tenant.name : demo_landlord.name;
  const my_name = user && user.name ? user.name : demo_mode ? demo_name : '';
  const state = props.state;
  const focused = state.routes[state.index];
  // which tab is showing, when the tabs are the drawer screen in front
  const tab_state = focused.name === tabs_route && focused.state ? focused.state : null;
  const current_tab = tab_state ? tab_state.routes[tab_state.index].name : hubs[role].tabs[0];

  // a tab picked from the drawer: close the drawer on the tab bar, then open that tab by name
  function pickTab(route_name) {
    props.navigation.dispatch({
      ...CommonActions.reset(menuPickState(state, tabs_route)),
      target: state.key,
    });
    // the root stack's router knows a tab lives inside Main, so the plain name is enough
    props.navigation.navigate(route_name);
  }

  // a drawer section picked from the menu: reset the drawer to it so back goes where people expect
  function pickSection(route_name) {
    props.navigation.dispatch({
      ...CommonActions.reset(menuPickState(state, route_name)),
      target: state.key,
    });
  }

  // my paddingBottom replaces the library's, which had the bottom inset in it, so I add the inset back here
  // (the left side keeps the library's notch padding on its own, paddingStart wins over paddingHorizontal)
  const insets = useSafeAreaInsets();
  const sections = [
    { title: 'Main', screens: hubs[role].tabs, is_tabs: true },
    ...hubs[role].drawer,
  ];

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={[styles.content, { paddingBottom: SPACING.xl + insets.bottom }]}
    >
      <View style={styles.top}>
        <Wordmark size="small" align="left" tagline={null} />
        <Text style={styles.role}>{roleLabel(role, demo_mode)}</Text>
        <Pressable
          onPress={() => pickSection('Settings')}
          accessibilityRole="button"
          accessibilityLabel={(my_name ? my_name + ', ' : '') + 'profile and settings'}
          testID="drawer-profile"
          style={({ pressed }) => [styles.profile, pressed && styles.row_on]}
        >
          <Avatar
            name={my_name}
            size={SIZES.header_avatar}
            uri={avatar.uri}
            onLoadError={avatar.onLoadError}
          />
          <View style={styles.profile_text}>
            {my_name ? <Text style={styles.profile_name}>{my_name}</Text> : null}
            <Text style={styles.role}>Profile and settings</Text>
          </View>
        </Pressable>
      </View>
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <SectionHeader title={section.title} />
          {section.screens.map((route_name, index) => (
            <DrawerRow
              key={route_name}
              route_name={route_name}
              last={index === section.screens.length - 1}
              selected={
                section.is_tabs
                  ? focused.name === tabs_route && current_tab === route_name
                  : focused.name === route_name
              }
              onPress={() => (section.is_tabs ? pickTab(route_name) : pickSection(route_name))}
            />
          ))}
        </View>
      ))}
      {/* assignment 12: a clear way out at the bottom of the menu, for both roles (Exit Demo in the demo) */}
      {/* it sits right under the Account section (Settings), so it doesn't get a second Account header */}
      <View style={styles.logout}>
        <LogoutButton as_row />
      </View>
    </DrawerContentScrollView>
  );
}

export default DrawerContent;

const styles = themedStyles((COLORS) => ({
  content: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  top: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  role: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
    marginTop: SPACING.xs,
  },
  section: {
    marginTop: SPACING.sm,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: SIZES.drawer_row,
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.sm,
  },
  profile_text: {
    flex: 1,
  },
  profile_name: {
    ...TYPE.subheading,
    color: COLORS.text,
  },
  // the hairline under Settings already closes the section, so the row just sits a little below it
  logout: {
    marginTop: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: SIZES.drawer_row,
    paddingHorizontal: SPACING.sm,
    borderTopWidth: BORDER.hairline,
    borderTopColor: COLORS.hairline,
  },
  last: {
    borderBottomWidth: BORDER.hairline,
    borderBottomColor: COLORS.hairline,
  },
  row_on: {
    backgroundColor: COLORS.surface_raised,
  },
  label: {
    ...TYPE.subheading,
    color: COLORS.text,
    flex: 1,
  },
  // the one you're on is semibold green, so it doesn't rely on the fill alone
  label_on: {
    fontFamily: TYPE.heading.fontFamily,
    color: COLORS.cta,
  },
}));
