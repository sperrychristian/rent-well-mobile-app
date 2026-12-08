import { useState, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  ScrollView,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ImagePicker } from '../../../util/systemPickers';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../../../components/Card';
import PrimaryButton from '../../../components/PrimaryButton';
import DocumentDetailModal from '../components/DocumentDetailModal';
import DocumentFormModal from '../components/DocumentFormModal';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { todayString } from '../../../util/formatDate';
import {
  saveDocumentFile,
  deleteDocumentFile,
  openDocument,
  fileFromPhoto,
} from '../utils/documentFiles';
import { iconFor, expiryTag, daysUntil } from '../utils/documentHelpers';
import { document_categories, expiring_soon_days } from '../../../data/documentOptions';
import { COLORS, SPACING, TYPE, SIZES, OPACITY, NUMBERS } from '../../../constants/theme';
import { list_styles } from '../../../components/ui/listStyles';
import ScreenState from '../../../components/ui/ScreenState';
import StatusLabel from '../../../components/ui/StatusLabel';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { useNavigation } from '@react-navigation/native';
import { withDataScreen } from '../../../components/ui/DataScreen';

const sort_options = ['Newest', 'Name'];

// the landlord's documents by property: search, sort, lease expiry tags, add, open, edit, delete
function DocumentsScreen() {
  const focus_navigation = useNavigation();
  // Firebase has no live updates, so this screen reloads quietly when it comes back into view
  useRefreshOnFocus(focus_navigation, ['cloud']);
  // need the insets so the title clears the notch and status bar
  const insets = useSafeAreaInsets();
  const {
    documents,
    properties,
    demo_mode,
    addDocument,
    updateDocument,
    deleteDocument,
    cloud_status,
  } = useWorkOrders();
  // a Firebase landlord's documents are records only until Firebase Storage, the demo keeps real files
  const records_only = !demo_mode && cloud_status !== 'off';

  const [property_filter, setPropertyFilter] = useState('All');
  const [category_filter, setCategoryFilter] = useState('All');
  const [sort_by, setSortBy] = useState('Newest');
  const [search_text, setSearchText] = useState('');
  // detail_id stays set while the detail modal slides away, detail_open is what shows or hides it
  const [detail_id, setDetailId] = useState(null);
  const [detail_open, setDetailOpen] = useState(false);
  // the form is open when form_open is true, editing_id says which document it edits, null means a new one
  const [form_open, setFormOpen] = useState(false);
  const [editing_id, setEditingId] = useState(null);
  // a scanned photo gets attached to the new document when the form opens
  const [prefill_file, setPrefillFile] = useState(null);
  const [default_name, setDefaultName] = useState('');
  const [default_category, setDefaultCategory] = useState('Lease');
  // set when Edit is tapped in the detail view, so the form opens once the detail modal is gone
  const pending_edit = useRef(false);

  // the shared property list plus any property that only shows up on a document
  const property_names = [
    ...new Set([...properties, ...documents.map((document) => document.property)]),
  ]
    .filter(Boolean)
    .sort();

  // the property filter applies to the summary and the list, category and search only change the list
  const property_documents = documents.filter(
    (document) => property_filter === 'All' || document.property === property_filter,
  );

  const search_lower = search_text.trim().toLowerCase();
  const list_documents = property_documents
    .filter(
      (document) =>
        (category_filter === 'All' || document.category === category_filter) &&
        (search_lower === '' ||
          document.name.toLowerCase().includes(search_lower) ||
          (document.tenant || '').toLowerCase().includes(search_lower) ||
          document.property.toLowerCase().includes(search_lower) ||
          (document.notes || '').toLowerCase().includes(search_lower)),
    )
    .sort((a, b) => {
      if (sort_by === 'Name') {
        return a.name.localeCompare(b.name);
      }
      return b.added_at.localeCompare(a.added_at) || b.id.localeCompare(a.id);
    });

  // leases that end between today and the cutoff, already expired ones don't count here
  const expiring_count = property_documents.filter((document) => {
    if (document.category !== 'Lease' || !document.expires_on) {
      return false;
    }
    const days = daysUntil(document.expires_on);
    return days >= 0 && days <= expiring_soon_days;
  }).length;

  const detail_document = documents.find((document) => document.id === detail_id);
  const editing_document = documents.find((document) => document.id === editing_id);

  // the empty list's Clear Filters puts every filter and the search back to the start
  function clearFilters() {
    setPropertyFilter('All');
    setCategoryFilter('All');
    setSearchText('');
  }

  // opens the add form empty, with Lease picked since that's the usual first document
  function openNewForm() {
    setEditingId(null);
    setPrefillFile(null);
    setDefaultName('');
    setDefaultCategory('Lease');
    setFormOpen(true);
  }

  // camera first, then the form opens with the photo already attached
  async function scanDocument() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera access needed', 'Allow camera access in settings to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (result.canceled) {
      return;
    }
    const scan_name = 'Scan ' + todayString();
    const photo_file = fileFromPhoto(result.assets[0], scan_name + '.jpg');
    if (!photo_file) {
      return;
    }
    setEditingId(null);
    setPrefillFile(photo_file);
    setDefaultName(scan_name);
    setDefaultCategory('Other');
    setFormOpen(true);
  }

  // closes the form and forgets which document it was editing
  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
  }

  // opens one document's detail sheet
  function openDetail(document_id) {
    setDetailId(document_id);
    setDetailOpen(true);
  }

  // closes the detail sheet
  function closeDetail() {
    setDetailOpen(false);
  }

  // opens the edit form only after the detail sheet is gone, since two sheets can't be open at once
  function openPendingEdit() {
    if (!pending_edit.current) {
      return;
    }
    pending_edit.current = false;
    setEditingId(detail_id);
    setPrefillFile(null);
    setFormOpen(true);
  }

  // iOS drops a second modal that opens while the first is still sliding away, so the form waits for the detail modal's onDismiss
  // onDismiss only fires on iOS, so android gets a short timer instead, and pending_edit makes sure only one of them opens the form
  function editFromDetail() {
    pending_edit.current = true;
    setDetailOpen(false);
    if (Platform.OS !== 'ios') {
      setTimeout(openPendingEdit, 350);
    }
  }

  // I ask before deleting, since the file goes too
  function confirmDelete() {
    const document = detail_document;
    if (!document) {
      return;
    }
    Alert.alert(
      'Delete document?',
      document.record_only
        ? 'This removes the document record.'
        : document.sample
          ? 'This removes the sample document.'
          : 'This removes the document and its file from this phone. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setDetailOpen(false);
            deleteDocument(document.id);
          },
        },
      ],
    );
  }

  // the file gets copied in first, and only once that works does the document get saved
  async function handleSave(fields, new_file) {
    let file_fields = {};
    if (new_file) {
      try {
        const stored_name = await saveDocumentFile(new_file.uri, new_file.file_name, demo_mode);
        file_fields = {
          stored_name: stored_name,
          file_name: new_file.file_name,
          mime_type: new_file.mime_type,
          size: new_file.size,
          sample: false,
        };
      } catch (error) {
        console.log('Could not save document file', error);
        Alert.alert('Could not save the file', 'The file could not be copied into the app.');
        return;
      }
    }

    if (editing_document) {
      updateDocument(editing_document.id, { ...fields, ...file_fields });
      // the old file goes only after the new one is safely copied in
      if (new_file && !editing_document.sample) {
        deleteDocumentFile(editing_document.stored_name, demo_mode);
      }
    } else {
      addDocument({ ...fields, ...file_fields });
    }

    // I clear the filters so the saved document doesn't vanish from the list
    setPropertyFilter('All');
    setCategoryFilter('All');
    setSearchText('');
    closeForm();
  }

  // the summary and filters scroll with the list so they don't eat the screen in landscape
  const list_header = (
    <View>
      <View style={styles.button_row}>
        <PrimaryButton
          title="Add Document"
          icon="add-circle-outline"
          variant="primary"
          style={styles.add_button}
          onPress={openNewForm}
        />
        {/* a scan is a photo file, which waits for Firebase Storage, so only phone documents have it */}
        {!records_only && (
          <PrimaryButton
            title="Scan"
            icon="camera-outline"
            variant="secondary"
            style={styles.scan_button}
            onPress={scanDocument}
          />
        )}
      </View>

      <Text style={styles.section_label}>Property</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chip_row}
      >
        {['All', ...property_names].map((name) => (
          <Pressable
            key={name}
            onPress={() => setPropertyFilter(name)}
            style={[styles.chip, property_filter === name && styles.chip_active]}
            hitSlop={{ top: 8, bottom: 8 }}
            accessibilityRole="button"
            accessibilityState={{ selected: property_filter === name }}
          >
            <Text style={styles.chip_text}>{name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.section_label}>Category</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chip_row}
      >
        {['All', ...document_categories].map((option) => (
          <Pressable
            key={option}
            onPress={() => setCategoryFilter(option)}
            style={[styles.chip, category_filter === option && styles.chip_active]}
            hitSlop={{ top: 8, bottom: 8 }}
            accessibilityRole="button"
            accessibilityState={{ selected: category_filter === option }}
          >
            <Text style={styles.chip_text}>{option}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Card>
        <Text style={styles.summary_label}>Documents</Text>
        <Text style={styles.summary_total}>{property_documents.length}</Text>
        <Text style={[styles.detail, expiring_count > 0 && styles.warning_text]}>
          {expiring_count === 0
            ? 'No leases expire in the next ' + expiring_soon_days + ' days'
            : expiring_count +
              (expiring_count === 1 ? ' lease expires' : ' leases expire') +
              ' in the next ' +
              expiring_soon_days +
              ' days'}
        </Text>
      </Card>

      <TextInput
        style={styles.search_input}
        accessibilityLabel="Search documents"
        keyboardAppearance="light"
        placeholder="Search name, tenant, property, or notes"
        placeholderTextColor={COLORS.text_muted}
        value={search_text}
        onChangeText={setSearchText}
        autoCorrect={false}
      />
      <View style={styles.sort_row}>
        <Text style={styles.sort_label}>Sort</Text>
        {sort_options.map((option) => (
          <Pressable
            key={option}
            onPress={() => setSortBy(option)}
            style={[styles.chip, sort_by === option && styles.chip_active]}
            hitSlop={{ top: 8, bottom: 8 }}
            accessibilityRole="button"
            accessibilityState={{ selected: sort_by === option }}
          >
            <Text style={styles.chip_text}>{option}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: SPACING.md }]}>
      <FlatList
        data={list_documents}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        // milestone 3 device fixes: a drag closes the keyboard, so it never hides the end of the list
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + SPACING.lg }}
        ListHeaderComponent={list_header}
        ListEmptyComponent={
          // nothing saved at all gets the first-run message, a search or filter that finds nothing gets Clear
          documents.length === 0 ? (
            <ScreenState
              status="empty"
              illustration="empty_documents"
              title="No documents yet"
              message="Keep leases, insurance, and inspection reports here, by property."
              action_label="Add Document"
              action_icon="add-circle-outline"
              onAction={openNewForm}
            />
          ) : (
            <ScreenState
              status="empty"
              illustration="empty_documents"
              title="No documents match"
              message="Nothing fits this property, category, and search. Clear them to see every document."
              action_label="Clear Filters"
              action_icon="close-circle-outline"
              onAction={clearFilters}
            />
          )
        }
        renderItem={({ item }) => {
          const tag = expiryTag(item.expires_on);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => openDetail(item.id)}
              accessibilityRole="button"
              accessibilityLabel={item.name + ', ' + item.category}
            >
              <View style={styles.row_icon}>
                <Ionicons name={iconFor(item.mime_type)} size={22} color={COLORS.cta} />
              </View>
              <View style={styles.row_text}>
                <Text style={styles.row_name} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.row_category}>{item.category}</Text>
                <Text style={styles.detail}>{item.property}</Text>
                {item.tenant ? <Text style={styles.detail}>{item.tenant}</Text> : null}
                <Text style={styles.detail}>Added {item.added_at}</Text>
                <View style={styles.tag_row}>
                  {/* the fintech pass: soft tinted pills, red when it's expired and amber when it's close */}
                  {tag && (
                    <StatusLabel
                      label={tag.text}
                      tone={tag.expired ? 'danger' : 'warning'}
                      icon={tag.expired ? 'alert-circle' : 'time'}
                    />
                  )}
                  {item.shared_with_tenant && (
                    <StatusLabel label="Shared with tenant" tone="info" icon="people-outline" />
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      <DocumentDetailModal
        visible={detail_open}
        document={detail_document}
        in_demo={demo_mode}
        onOpen={() => detail_document && openDocument(detail_document, demo_mode)}
        onEdit={editFromDetail}
        onDelete={confirmDelete}
        onClose={closeDetail}
        onDismiss={openPendingEdit}
      />
      <DocumentFormModal
        records_only={records_only}
        visible={form_open}
        document={editing_document}
        initial_file={prefill_file}
        default_name={default_name}
        default_category={default_category}
        default_property={property_filter !== 'All' ? property_filter : ''}
        property_names={property_names}
        onSave={handleSave}
        onClose={closeForm}
      />
    </View>
  );
}

// never blank while the Firebase data loads: a spinner, then the error with Try Again, or a banner
export default withDataScreen(DocumentsScreen, {
  stores: ['cloud'],
  label: 'Loading documents',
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
  button_row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  add_button: {
    flex: 1,
    marginHorizontal: 0,
  },
  scan_button: {
    flex: 1,
    marginHorizontal: 0,
  },
  section_label: {
    ...TYPE.label,
    color: COLORS.text_muted,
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
  summary_label: {
    ...TYPE.body_small,
    color: COLORS.text_muted,
  },
  summary_total: {
    ...TYPE.display,
    ...NUMBERS,
    color: COLORS.text,
    marginVertical: SPACING.xs,
  },
  detail: {
    ...list_styles.detail,
  },
  warning_text: {
    color: COLORS.warning_text,
  },
  search_input: {
    ...list_styles.search_input,
  },
  sort_row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  sort_label: {
    ...TYPE.label,
    color: COLORS.text_muted,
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
  row_category: {
    ...TYPE.label,
    color: COLORS.text_muted,
    marginTop: SPACING.xxs,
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
}));
