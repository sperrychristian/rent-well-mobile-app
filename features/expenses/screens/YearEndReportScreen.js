import { useState } from 'react';
import { View, Text, ScrollView, Pressable, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../../../components/Card';
import PrimaryButton from '../../../components/PrimaryButton';
import { useWorkOrders } from '../../../store/WorkOrdersContext';
import { formatDate } from '../../../util/formatDate';
import { buildYearEndData } from '../utils/expenseStats';
import { shareYearEndCsv } from '../utils/exportExpenses';
import { SPACING, TYPE, BORDER, NUMBERS, SIZES } from '../../../constants/theme';
import { list_styles } from '../../../components/ui/listStyles';
import { formatCurrency } from '../../../util/formatCurrency';
import { themedStyles } from '../../../util/themedStyles';
import { useRefreshOnFocus } from '../../../navigation/useRefreshOnFocus';
import { withDataScreen } from '../../../components/ui/DataScreen';
import { useExpenses } from '../../../store/ExpensesContext';

// one year's expenses and mileage by property, ready to hand to an accountant as a CSV
function YearEndReportScreen(props) {
  // Firebase has no live updates, so this screen reloads quietly when it comes back into view
  useRefreshOnFocus(props.navigation, ['expenses', 'cloud']);
  // need the insets so the title clears the notch and status bar
  const insets = useSafeAreaInsets();
  const { expenses, trips, mileage_rate } = useWorkOrders();
  // a Firebase landlord can't attach receipt photos until Storage, so receipt coverage only shows in the demo
  // and on the phone's own list (the totals don't change either way)
  const show_receipts = !useExpenses().is_remote;

  const current_year = String(new Date().getFullYear());
  // the Expenses screen passes its selected year in, and this falls back to the current year
  const starting_year =
    props.route.params && props.route.params.yearId ? props.route.params.yearId : current_year;
  const [year, setYear] = useState(starting_year);

  const years = [
    ...new Set([
      ...expenses.map((expense) => expense.date.slice(0, 4)),
      ...trips.map((trip) => trip.date.slice(0, 4)),
      current_year,
    ]),
  ].sort((a, b) => b.localeCompare(a));

  // worked out again every render so it always matches the saved expenses and trips
  const data = buildYearEndData(year, expenses, trips, mileage_rate);

  // shares the year's CSV, or says there's nothing in that year to export
  async function exportReport() {
    if (data.expense_count === 0 && data.miles === 0) {
      Alert.alert('Nothing to export', 'There are no expenses or trips for ' + year + '.');
      return;
    }
    try {
      await shareYearEndCsv(year, data, mileage_rate, { show_receipts: show_receipts });
    } catch (error) {
      console.log('Could not export the year-end summary', error);
      Alert.alert('Export failed', 'The file could not be created or shared.');
    }
  }

  return (
    <View style={[styles.container, { paddingTop: SPACING.md }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + SPACING.lg }}>
        <PrimaryButton
          title="Export Year-End CSV"
          icon="share-outline"
          variant="primary"
          style={styles.export_button}
          onPress={exportReport}
        />

        <Text style={styles.section_label}>Year</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chip_row}
        >
          {years.map((option) => (
            <Pressable
              key={option}
              onPress={() => setYear(option)}
              style={[styles.chip, year === option && styles.chip_active]}
              hitSlop={{ top: 8, bottom: 8 }}
              accessibilityRole="button"
              accessibilityState={{ selected: year === option }}
            >
              <Text style={styles.chip_text}>{option}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Card>
          <Text style={styles.summary_label}>Deductible expenses in {year}</Text>
          <Text style={styles.summary_total}>{formatCurrency(data.deductible)}</Text>
          <Text style={styles.detail}>
            Capital improvements (depreciated): {formatCurrency(data.capital)}
          </Text>
          <Text style={styles.detail}>
            Mileage: {data.miles.toFixed(1)} miles, {formatCurrency(data.mileage_deduction)}
          </Text>
        </Card>

        {show_receipts && (
          <Card>
            <Text style={styles.heading}>Receipts</Text>
            <Text style={styles.detail}>
              {data.with_receipts} of {data.expense_count} expenses have a receipt attached
            </Text>
            {data.missing_receipts.slice(0, 5).map((expense) => (
              <Text key={expense.id} style={styles.missing_text}>
                {formatDate(expense.date)} · {formatCurrency(expense.amount)} ·{' '}
                {expense.vendor || expense.category}
              </Text>
            ))}
            {data.missing_receipts.length > 5 && (
              <Text style={styles.detail}>
                and {data.missing_receipts.length - 5} more without a receipt
              </Text>
            )}
          </Card>
        )}

        {data.per_property.map((item) => (
          <Card key={item.property}>
            <Text style={styles.heading}>{item.property}</Text>
            {item.categories.map((row) => (
              <View key={row.category} style={styles.line_row}>
                <Text style={styles.line_name}>{row.category}</Text>
                <Text style={styles.line_amount}>{formatCurrency(row.total)}</Text>
              </View>
            ))}
            <View style={styles.divider} />
            <View style={styles.line_row}>
              <Text style={styles.line_name}>Total deductible</Text>
              <Text style={styles.line_amount}>{formatCurrency(item.deductible)}</Text>
            </View>
            <View style={styles.line_row}>
              <Text style={styles.line_name}>Capital improvements</Text>
              <Text style={styles.line_amount}>{formatCurrency(item.capital)}</Text>
            </View>
            <View style={styles.line_row}>
              <Text style={styles.line_name}>Mileage ({item.miles.toFixed(1)} mi)</Text>
              <Text style={styles.line_amount}>{formatCurrency(item.mileage_deduction)}</Text>
            </View>
          </Card>
        ))}

        <Card>
          <Text style={styles.heading}>Paid by vendor</Text>
          <Text style={styles.helper}>
            Paying one vendor over the IRS reporting limit can mean filing a 1099. Check the current
            rules.
          </Text>
          {data.vendors.length === 0 && (
            <Text style={styles.detail}>No vendors recorded for {year}</Text>
          )}
          {data.vendors.map((row) => (
            <View key={row.vendor} style={styles.line_row}>
              <Text style={styles.line_name}>{row.vendor}</Text>
              <Text style={styles.line_amount}>{formatCurrency(row.total)}</Text>
            </View>
          ))}
        </Card>

        <Text style={styles.footer_note}>
          This is a recordkeeping summary, not tax advice. Have an accountant confirm categories and
          tax treatment.
        </Text>
      </ScrollView>
    </View>
  );
}

// never blank while the Firebase data loads: a spinner, then the error with Try Again, or a banner
export default withDataScreen(YearEndReportScreen, {
  stores: ['expenses', 'cloud'],
  label: 'Loading the year-end report',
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
  export_button: {
    marginHorizontal: 0,
    marginBottom: SPACING.md,
  },
  section_label: {
    ...TYPE.label,
    color: COLORS.text_muted,
    marginBottom: SPACING.xs + SPACING.xxs,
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
  heading: {
    ...list_styles.heading,
  },
  detail: {
    ...list_styles.detail,
  },
  helper: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    marginBottom: SPACING.sm,
  },
  missing_text: {
    ...TYPE.body_small,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.warning_text,
    marginTop: SPACING.xs,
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
  line_row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs + SPACING.xxs,
  },
  line_name: {
    ...TYPE.body_small,
    flex: 1,
    color: COLORS.text,
  },
  line_amount: {
    ...NUMBERS,
    ...TYPE.body_small,
    fontFamily: TYPE.label.fontFamily,
    color: COLORS.text,
  },
  divider: {
    height: BORDER.hairline,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  footer_note: {
    ...TYPE.caption,
    color: COLORS.text_muted,
    textAlign: 'center',
    marginTop: SPACING.md,
  },
}));
