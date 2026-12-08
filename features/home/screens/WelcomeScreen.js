import { Text, View, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, TYPE, SIZES } from '../../../constants/theme';
import PrimaryButton from '../../../components/PrimaryButton';
import FadeInView from '../../../components/ui/FadeInView';
import IconCircle from '../../../components/ui/IconCircle';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { themedStyles } from '../../../util/themedStyles';
import { isSideBySide, name_max_multiplier, welcomeHeroSizes } from '../utils/welcomeLayout';

// the design pass: a hero with the pixel house and the wordmark over a faint pixel grid,
// and the buttons down in the thumb zone (Log In, then Sign Up, then the demo with a line explaining it)
// on a wide landscape screen the hero and the buttons sit side by side, and on an iPad it's capped to a phone width
// the fintech pass: a clean light hero (no grid), a one-line value proposition, a small row of what's inside,
// and the brand Log In, an outlined Sign Up, and the demo as a text link
const trust_items = [
  { icon: 'construct-outline', label: 'Work orders', tone: 'brand' },
  { icon: 'chatbubble-outline', label: 'Messages', tone: 'brand' },
  { icon: 'receipt-outline', label: 'Expenses', tone: 'brand' },
];

// the first screen signed out: the wordmark, Log In, Sign Up, and Try the Demo, side by side on a wide screen
function WelcomeScreen(props) {
  const { exitDemo } = useWorkOrders();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const side_by_side = isSideBySide(width, height);
  // milestone 3 device fixes: the logo and the name are sized from the window, so they lead the screen
  const hero = welcomeHeroSizes(width, height, insets, fontScale);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          side_by_side && styles.content_wide,
          {
            paddingBottom: insets.bottom + SPACING.lg,
            paddingLeft: insets.left + SIZES.screen_padding,
            paddingRight: insets.right + SIZES.screen_padding,
          },
        ]}
      >
        <FadeInView index={0} style={[styles.hero, side_by_side && styles.half]}>
          {/* the logo is the hero now: the green line house big on top, the name under it sized to fit one line */}
          <View style={[styles.logo_block, { gap: hero.gap }]}>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="Rent Well logo, a green house"
              testID="welcome-logo"
            >
              <Ionicons name="home-outline" size={hero.logo} color={COLORS.cta} />
            </View>
            <Text
              style={[styles.name, { fontSize: hero.name, lineHeight: hero.name_line }]}
              maxFontSizeMultiplier={name_max_multiplier}
              numberOfLines={1}
              accessibilityRole="header"
              testID="welcome-wordmark"
            >
              Rent Well
            </Text>
          </View>
          <Text style={styles.value_prop}>
            Rent, repairs, and receipts for your rentals, all in one calm place.
          </Text>
          {/* what's inside, as three quiet icons, it's a summary so it reads as one line */}
          <View
            style={styles.trust_row}
            accessible
            accessibilityLabel="Includes work orders, messages, and expenses"
          >
            {trust_items.map((item) => (
              <View key={item.label} style={styles.trust_item}>
                <IconCircle icon={item.icon} tone={item.tone} size={36} />
                <Text style={styles.trust_label}>{item.label}</Text>
              </View>
            ))}
          </View>
        </FadeInView>

        <View style={[styles.actions, side_by_side && styles.half]}>
          <FadeInView index={1}>
            {/* login always starts in real mode, so I leave the demo first if someone swiped back out of it */}
            <PrimaryButton
              title="Log In"
              icon="log-in-outline"
              variant="primary"
              style={styles.full_button}
              onPress={async () => {
                await exitDemo();
                props.navigation.navigate('Login');
              }}
            />
          </FadeInView>
          <FadeInView index={2}>
            {/* sign up goes to the landlord form, it links over to the tenant invite form */}
            <PrimaryButton
              title="Sign Up"
              icon="person-add-outline"
              variant="secondary"
              style={styles.full_button}
              onPress={async () => {
                await exitDemo();
                props.navigation.navigate('RegisterOwner');
              }}
            />
          </FadeInView>
          <FadeInView index={3} style={styles.demo_group}>
            {/* the demo needs no account, it starts on fresh sample data and never saves */}
            {/* the chooser picks landlord or tenant first, and starting the demo there opens that side's home */}
            <PrimaryButton
              title="Try the Demo"
              icon="play-circle-outline"
              variant="tertiary"
              accessibilityHint="Explore as a landlord or tenant, no account needed"
              style={styles.demo_button}
              onPress={() => props.navigation.navigate('DemoChooser')}
            />
            <Text style={styles.demo_note}>Explore as a landlord or tenant, no account needed</Text>
          </FadeInView>
        </View>
      </ScrollView>
    </View>
  );
}

export default WelcomeScreen;

const styles = themedStyles((COLORS) => ({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  // flexGrow with space-between puts the hero up top and the buttons at the bottom, and still scrolls on a small phone
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: SIZES.content_max_width,
    alignSelf: 'center',
    paddingTop: SPACING.lg,
  },
  content_wide: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: SIZES.content_max_width * 2,
    gap: SPACING.xl,
  },
  half: {
    flex: 1,
  },
  hero: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
  },
  actions: {
    gap: SPACING.sm + SPACING.xs,
    paddingTop: SPACING.lg,
  },
  full_button: {
    marginHorizontal: 0,
  },
  demo_group: {
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  demo_button: {
    marginHorizontal: 0,
    alignSelf: 'stretch',
  },
  demo_note: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    textAlign: 'center',
  },
  logo_block: {
    alignItems: 'center',
  },
  name: {
    ...TYPE.wordmark,
    color: COLORS.title,
    textAlign: 'center',
  },
  value_prop: {
    ...TYPE.body,
    color: COLORS.text_muted,
    textAlign: 'center',
    maxWidth: SIZES.content_max_width / 2 + SPACING.lg,
    marginTop: SPACING.md,
  },
  trust_row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.lg,
    marginTop: SPACING.xl,
  },
  trust_item: {
    alignItems: 'center',
    gap: SPACING.xs + SPACING.xxs,
  },
  trust_label: {
    ...TYPE.caption,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.text_muted,
  },
}));
