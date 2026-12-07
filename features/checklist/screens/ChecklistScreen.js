import { useState } from 'react';
import { View, Text, FlatList, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PrimaryButton from '../../../components/PrimaryButton';
import ProgressBar from '../components/ProgressBar';
import NewChecklistModal from '../components/NewChecklistModal';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { checklistProgress, filterChecklists, worseCount } from '../utils/checklistHelpers';
import { COLORS, SPACING, TYPE, SIZES, OPACITY } from '../../../constants/theme';
import { list_styles } from '../../../components/ui/listStyles';
import ScreenState from '../../../components/ui/ScreenState';
import StatusLabel from '../../../components/ui/StatusLabel';
import SegmentedControl from '../../../components/ui/SegmentedControl';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { withDataScreen } from '../../../components/ui/DataScreen';

const status_filters = ['All', 'In progress', 'Complete'];

// every move-in and move-out checklist, filtered by status, with a button to start one
function ChecklistScreen(props) {
  // Firebase has no live updates, so this screen reloads quietly when it comes back into view
  useRefreshOnFocus(props.navigation, ['cloud']);
  // need the insets so the title clears the notch and status bar
  const insets = useSafeAreaInsets();
  const { checklists, properties, addChecklist } = useWorkOrders();

  const [status_filter, setStatusFilter] = useState('All');
  const [new_open, setNewOpen] = useState(false);
  // goes up every time the form opens, the new key gives the form a fresh start
  const [form_key, setFormKey] = useState(0);

  // newest first, the id breaks ties for ones made the same day
  // I copy the list first since sort would change the shared one in place
  const list_checklists = [...filterChecklists(checklists, status_filter)].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
  );

  // the shared property list plus any property that only shows up on a checklist
  const property_names = [
    ...new Set([...properties, ...checklists.map((checklist) => checklist.property)]),
  ]
    .filter(Boolean)
    .sort();

  // only signed move-ins can start a move-out, since they won't change anymore
  const signed_move_ins = checklists.filter(
    (checklist) => checklist.type === 'Move-In' && checklist.completed,
  );

  // opens the new checklist sheet with empty boxes
  function openNewForm() {
    setFormKey((current) => current + 1);
    setNewOpen(true);
  }

  // makes the checklist and opens it right away
  function handleCreate(fields) {
    const new_id = addChecklist(fields);
    setNewOpen(false);
    // I clear the filter so the new one is in the list when coming back
    setStatusFilter('All');
    props.navigation.navigate('ChecklistDetail', { checklistId: new_id });
  }

  const list_header = (
    <View>
      <PrimaryButton
        title="New Checklist"
        icon="add-circle-outline"
        variant="primary"
        style={styles.new_button}
        onPress={openNewForm}
      />
      {/* the status filter acts like tabs, so it's the shared segmented control now */}
      <SegmentedControl
        label="Show checklists"
        value={status_filter}
        onChange={setStatusFilter}
        options={status_filters.map((option) => ({ value: option, label: option }))}
        style={styles.segment}
      />
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: SPACING.md }]}>
      <FlatList
        data={list_checklists}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + SPACING.lg }}
        ListHeaderComponent={list_header}
        ListEmptyComponent={
          // nothing saved keeps New Checklist, a status filter with no hits gets Clear Filters instead
          <ScreenState
            status="empty"
            illustration="empty_checklists"
            title={checklists.length === 0 ? 'No checklists yet' : 'No checklists match'}
            message={
              checklists.length === 0
                ? 'Walk a unit at move-in and move-out, room by room, so deposits are easy to settle.'
                : 'Nothing has this status. Clear the filter to see every checklist.'
            }
            action_label={checklists.length === 0 ? 'New Checklist' : 'Clear Filters'}
            action_icon={checklists.length === 0 ? 'add-circle-outline' : 'close-circle-outline'}
            onAction={checklists.length === 0 ? openNewForm : () => setStatusFilter('All')}
          />
        }
        renderItem={({ item }) => {
          const progress = checklistProgress(item);
          const worse = worseCount(item);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => props.navigation.navigate('ChecklistDetail', { checklistId: item.id })}
              accessibilityRole="button"
              accessibilityLabel={
                item.type +
                ' checklist, ' +
                item.property +
                ', ' +
                progress.done +
                ' of ' +
                progress.total +
                ' done'
              }
            >
              <View style={styles.row_icon}>
                <Ionicons
                  name={item.type === 'Move-In' ? 'log-in-outline' : 'log-out-outline'}
                  size={24}
                  color={COLORS.cta}
                />
              </View>
              <View style={styles.row_text}>
                <Text style={styles.row_name} numberOfLines={2}>
                  {item.property}
                </Text>
                <Text style={styles.row_type}>{item.type}</Text>
                {item.tenant ? <Text style={styles.detail}>{item.tenant}</Text> : null}
                <Text style={styles.detail}>
                  {item.completed ? 'Signed ' + item.signed_on : 'Started ' + item.created_at}
                </Text>
                <View style={styles.progress_row}>
                  <View style={styles.progress_bar}>
                    <ProgressBar done={progress.done} total={progress.total} />
                  </View>
                  <Text style={styles.progress_text}>
                    {progress.done} of {progress.total} done
                  </Text>
                </View>
                <View style={styles.tag_row}>
                  <StatusLabel
                    label={item.completed ? 'Complete' : 'In progress'}
                    tone={item.completed ? 'Signed' : 'In progress'}
                  />
                  {worse > 0 && (
                    <StatusLabel
                      label={worse + (worse === 1 ? ' item' : ' items') + ' worse since move-in'}
                      tone="Late"
                    />
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      <NewChecklistModal
        key={form_key}
        visible={new_open}
        property_names={property_names}
        move_ins={signed_move_ins}
        onCreate={handleCreate}
        onClose={() => setNewOpen(false)}
      />
    </View>
  );
}

// never blank while the Firebase data loads: a spinner, then the error with Try Again, or a banner
export default withDataScreen(ChecklistScreen, {
  stores: ['cloud'],
  label: 'Loading checklists',
});

const styles = themedStyles((COLORS) => ({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingVertical: SPACING.md,
    paddingHorizontal: SIZES.screen_padding,
    // the fintech pass: capped and centered on a tablet so lines stay a readable length
    width: '100%',
    maxWidth: SIZES.content_max_width + 160,
    alignSelf: 'center',
  },
  new_button: {
    marginHorizontal: 0,
    marginBottom: SPACING.sm,
  },
  chip_row: {
    ...list_styles.chip_row,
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
  row: {
    ...list_styles.row,
    flexDirection: 'row',
    gap: SPACING.sm + SPACING.xs,
  },
  // the Hearth pass: just the green line icon, no tinted circle
  row_icon: {
    width: SIZES.row_icon,
    alignItems: 'center',
  },
  row_text: {
    flex: 1,
  },
  row_name: {
    ...TYPE.subheading,
    fontFamily: TYPE.heading.fontFamily,
    color: COLORS.text,
  },
  row_type: {
    ...TYPE.label,
    color: COLORS.text_muted,
    marginTop: SPACING.xxs,
  },
  detail: {
    ...list_styles.detail,
  },
  progress_row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  progress_bar: {
    flex: 1,
  },
  progress_text: {
    ...TYPE.caption,
    color: COLORS.text_muted,
  },
  tag_row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  empty_text: {
    ...list_styles.empty_text,
  },
  pressed: {
    opacity: OPACITY.pressed,
  },
  segment: {
    marginBottom: SPACING.sm + SPACING.xs,
  },
}));
