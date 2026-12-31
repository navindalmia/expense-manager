/** Last line of an expense card: paid by (left, truncates) and Your share (right, never shrinks). */
import React from 'react';
import { View, Text } from 'react-native';
import { formatPayerName, getExpenseCardStrings } from '../../i18n/expenseCardStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';
import type { Expense } from '../../services/expenseService';

interface ExpenseShareRowProps {
  item: Expense;
  currentUserId: number | undefined;
  userShare: number;
}

export default function ExpenseShareRow({ item, currentUserId, userShare }: ExpenseShareRowProps) {
  const cardStrings = getExpenseCardStrings();
  const payerName = formatPayerName(item.paidBy, currentUserId, cardStrings);

  return (
    <View style={styles.shareRow} testID={`expense-share-row-${item.id}`}>
      <View style={styles.paidByGroup} testID={`expense-paid-by-${item.id}`}>
        <Text style={styles.paidByLabel} testID={`expense-paid-by-label-${item.id}`}>
          {cardStrings.paidByLabel}
        </Text>
        <Text
          style={styles.paidByName}
          numberOfLines={1}
          testID={`expense-paid-by-name-${item.id}`}
        >
          {payerName}
        </Text>
      </View>
      <Text style={styles.yourShareText} testID={`expense-share-label-${item.id}`}>
        {cardStrings.yourShare}:{' '}
        <Text testID={`expense-your-share-${item.id}`}>
          {item.currency.code} {userShare.toFixed(2)}
        </Text>
      </Text>
    </View>
  );
}
