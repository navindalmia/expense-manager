/** The Group Expenses list's row, day header and empty state renderers. */
import React, { useCallback } from 'react';
import { Text } from 'react-native';
import ExpenseCard from '../components/expenseList/ExpenseCard';
import ExpensesEmptyState from '../components/expenseList/ExpensesEmptyState';
import { styles } from '../screens/ExpenseListScreen.styles';
import type { Expense } from '../services/expenseService';
import type { ExpenseListScreenProps } from '../types/navigation';
import type { ExpenseDaySection } from '../utils/groupExpensesByDay';
import type { RunningTotal } from '../utils/expenseTotals';

interface ExpenseListRenderersInput {
  navigation: ExpenseListScreenProps['navigation'];
  groupId: number;
  groupName: string;
  groupCurrencyCode: string | undefined;
  currentUserId: number | undefined;
  shareOf: (expense: Expense) => number;
  cumulativeById: Map<number, RunningTotal>;
  isCollapsed: (id: number) => boolean;
  toggleCard: (id: number) => void;
}

export function useExpenseListRenderers({
  navigation,
  groupId,
  groupName,
  groupCurrencyCode,
  currentUserId,
  shareOf,
  cumulativeById,
  isCollapsed,
  toggleCard,
}: ExpenseListRenderersInput) {
  const formParams = { groupId, groupName, groupCurrencyCode };
  const addExpense = () => navigation.navigate('EditExpense', formParams);

  const renderExpenseItem = useCallback(
    ({ item }: { item: Expense }) => (
      <ExpenseCard
        item={item}
        currentUserId={currentUserId}
        userShare={shareOf(item)}
        cumulative={cumulativeById.get(item.id)}
        collapsed={isCollapsed(item.id)}
        toggleCard={toggleCard}
        onOpen={(expense) => navigation.navigate('EditExpense', { expenseId: expense.id, ...formParams })}
      />
    ),
    [navigation, groupId, groupName, groupCurrencyCode, currentUserId, shareOf, cumulativeById, isCollapsed, toggleCard]
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: ExpenseDaySection }) => (
      <Text style={styles.dateHeader} testID={`date-header-${section.key}`} accessibilityRole="header">
        {section.title}
      </Text>
    ),
    [],
  );

  const renderEmptyState = useCallback(() => <ExpensesEmptyState onAdd={addExpense} />, [navigation, groupId, groupName]);

  return { addExpense, renderExpenseItem, renderSectionHeader, renderEmptyState };
}
