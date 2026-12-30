/** One expense in the group list: tap to edit. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { formatPaidByLabel, getExpenseCardStrings } from '../../i18n/expenseCardStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';
import type { Expense } from '../../services/expenseService';
import type { RunningTotal } from '../../utils/expenseTotals';
import ExpenseCardHeader from './ExpenseCardHeader';
import ExpenseMetrics from './ExpenseMetrics';
import ExpenseShareRow from './ExpenseShareRow';

interface ExpenseCardProps {
  item: Expense;
  currentUserId: number | undefined;
  userShare: number;
  cumulative: RunningTotal | undefined;
  collapsed: boolean;
  toggleCard: (id: number) => void;
  onOpen: (item: Expense) => void;
}

export default function ExpenseCard({ item, currentUserId, userShare, cumulative, collapsed, toggleCard, onOpen }: ExpenseCardProps) {
  const cardStrings = getExpenseCardStrings();
  const currencyCode = item.currency?.code || 'USD';
  // What the user paid for this expense (0 if someone else paid)
  const userPaidThisExpense = item.paidBy?.id === currentUserId ? item.amount : 0;
  const cumulativeUserShare = cumulative?.share ?? 0;
  const cumulativeUserPaid = cumulative?.paid ?? 0;
  const paidByLabel = formatPaidByLabel(item.paidBy, currentUserId, cardStrings);

  return (
    <TouchableOpacity
      style={styles.expenseItem}
      onPress={() => onOpen(item)}
      testID={`expense-item-${item.id}`}
      accessible={true}
      accessibilityLabel={`${paidByLabel}, ${item.title}, ${currencyCode} ${item.amount.toFixed(2)}, ${cardStrings.yourShare.toLowerCase()}: ${currencyCode} ${userShare.toFixed(2)}`}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      accessibilityActions={[{ name: 'toggleDetails', label: collapsed ? cardStrings.expandCard : cardStrings.collapseCard }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'toggleDetails') toggleCard(item.id);
      }}
    >
      <ExpenseCardHeader item={item} currencyCode={currencyCode} collapsed={collapsed} toggleCard={toggleCard} />

      <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#e0e0e0' }}>
        {!collapsed && (
          <ExpenseMetrics
            item={item}
            currencyCode={currencyCode}
            userShare={userShare}
            cumulativeUserShare={cumulativeUserShare}
            balanceThisExpense={userPaidThisExpense - userShare}
            cumulativeBalance={cumulativeUserPaid - cumulativeUserShare}
          />
        )}
        <ExpenseShareRow item={item} currentUserId={currentUserId} userShare={userShare} />
      </View>

      {item.notes && (
        <Text 
          style={styles.expenseNotes}
          testID={`expense-notes-${item.id}`}
        >
          {item.notes}
        </Text>
      )}
    </TouchableOpacity>
  );
}
