/** First line of an expense card: title, amount and the expand/collapse chevron. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getExpenseCardStrings } from '../../i18n/expenseCardStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';
import type { Expense } from '../../services/expenseService';

interface ExpenseCardHeaderProps {
  item: Expense;
  currencyCode: string;
  collapsed: boolean;
  toggleCard: (id: number) => void;
}

export default function ExpenseCardHeader({ item, currencyCode, collapsed, toggleCard }: ExpenseCardHeaderProps) {
  const cardStrings = getExpenseCardStrings();

  return (
    <View style={styles.expenseHeader}>
      <Text 
        style={styles.expenseTitle}
        numberOfLines={1}
        testID={`expense-title-${item.id}`}
      >
        {item.title}
      </Text>
      <View style={styles.expenseAmountGroup}>
        <Text 
          style={styles.expenseAmount}
          testID={`expense-amount-${item.id}`}
        >
          {currencyCode} {item.amount.toFixed(2)}
        </Text>
        <TouchableOpacity
          style={styles.cardToggle}
          onPress={(event) => {
            // Keep the chevron tap from also opening the editor on web, where presses bubble.
            event?.stopPropagation?.();
            toggleCard(item.id);
          }}
          testID={`expense-toggle-${item.id}`}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={collapsed ? cardStrings.expandCard : cardStrings.collapseCard}
          accessibilityState={{ expanded: !collapsed }}
        >
          <Text style={styles.cardToggleIcon}>{collapsed ? '▾' : '▴'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
