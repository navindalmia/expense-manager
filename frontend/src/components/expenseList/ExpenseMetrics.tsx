/** The collapsible middle of an expense card: category, spend and status, this expense and till now. */
import React from 'react';
import { View, Text } from 'react-native';
import { getExpenseListStrings } from '../../i18n/expenseListStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';
import type { Expense } from '../../services/expenseService';

interface ExpenseMetricsProps {
  item: Expense;
  currencyCode: string;
  userShare: number;
  cumulativeUserShare: number;
  /** Positive = owed to user, negative = user owes. */
  balanceThisExpense: number;
  cumulativeBalance: number;
}

const statusColor = (balance: number): string =>
  balance > 0 ? '#28a745' : balance < -0.01 ? '#dc3545' : '#999';

function ColumnHeadings() {
  const strings = getExpenseListStrings();

  return (
    <View style={{ flexDirection: 'row', marginBottom: 8 }}>
      <View style={{ flex: 1, paddingRight: 8, alignItems: 'center' }}>
        <Text style={{ fontSize: 11, color: '#999', fontWeight: '600', textTransform: 'uppercase' }}>
          {strings.thisExpense}
        </Text>
      </View>
      <View style={{ flex: 1, paddingLeft: 8, alignItems: 'center' }}>
        <Text style={{ fontSize: 11, color: '#999', fontWeight: '600', textTransform: 'uppercase' }}>
          {strings.totalTillNow}
        </Text>
      </View>
    </View>
  );
}

interface MetricCell {
  value: string;
  color: string;
}

/** One labelled line, shown for this expense (left) and till now (right). */
function MetricRow({ label, left, right }: { label: string; left: MetricCell; right: MetricCell }) {
  return (
    <View style={{ flexDirection: 'row', marginBottom: 6, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', paddingBottom: 6 }}>
      {[left, right].map((cell, column) => (
        <View
          key={column}
          style={{ flex: 1, ...(column === 0 ? { paddingRight: 8 } : { paddingLeft: 8 }), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>{label}</Text>
          <Text style={{ fontSize: 12, color: cell.color, fontWeight: '500' }}>{cell.value}</Text>
        </View>
      ))}
    </View>
  );
}

export default function ExpenseMetrics(props: ExpenseMetricsProps) {
  const { item, currencyCode, userShare, cumulativeUserShare, balanceThisExpense, cumulativeBalance } = props;
  const strings = getExpenseListStrings();
  const spend = (amount: number): MetricCell => ({ value: `${currencyCode} ${amount.toFixed(2)}`, color: '#666' });
  const status = (balance: number): MetricCell => ({
    value:
      balance > 0.01
        ? strings.owed(currencyCode, balance.toFixed(2))
        : balance < -0.01
          ? strings.owe(currencyCode, Math.abs(balance).toFixed(2))
          : strings.even(currencyCode),
    color: statusColor(balance),
  });

  return (
    <View testID={`expense-details-${item.id}`}>
      <Text
        style={styles.expenseCategory}
        testID={`expense-category-${item.id}`}
      >
        {item.category?.label || strings.noCategory}
      </Text>
      <ColumnHeadings />
      <MetricRow label={strings.spend} left={spend(userShare)} right={spend(cumulativeUserShare)} />
      <MetricRow label={strings.status} left={status(balanceThisExpense)} right={status(cumulativeBalance)} />
    </View>
  );
}
