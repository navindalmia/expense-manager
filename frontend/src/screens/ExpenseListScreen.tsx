/**
 * Expense List Screen
 *
 * A group's expenses by day, with totals, loading, error and empty states.
 */

import React, { useCallback, useMemo, memo } from 'react';
import { SectionList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { calculateUserExpenseShare } from '../utils/calculateUserExpenseShare';
import { logger } from '../utils/logger';
import { useAuth } from '../context/AuthContext';
import { formatBalance, getExpenseCardStrings } from '../i18n/expenseCardStrings';
import { useCollapsibleCards } from '../hooks/useCollapsibleCards';
import { useSummaryCardExpanded } from '../hooks/useSummaryCardExpanded';
import { useGroupExpenses } from '../hooks/useGroupExpenses';
import { groupExpensesByDay } from '../utils/groupExpensesByDay';
import { cumulativeTotalsById, groupTotals } from '../utils/expenseTotals';
import { styles } from './ExpenseListScreen.styles';
import type { Expense } from '../services/expenseService';
import type { ExpenseListScreenProps } from '../types/navigation';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import ExpenseListHeader from '../components/expenseList/ExpenseListHeader';
import CompactViewRow from '../components/expenseList/CompactViewRow';
import SummaryCard from '../components/expenseList/SummaryCard';
import { pullToRefresh } from '../components/pullToRefresh';
import { useExpenseListRenderers } from '../hooks/useExpenseListRenderers';

/** Memoized screen listing one group's expenses; pull to refresh, refreshes on focus. */
function ExpenseListScreen({ navigation, route }: ExpenseListScreenProps) {
  const params = route.params || {};
  const groupId = params.groupId || 0;
  const groupName = params.groupName || 'Group';
  const { user: currentUser } = useAuth();

  if (!groupId) {
    logger.warn('ExpenseListScreen: Missing required groupId parameter', { screen: 'ExpenseListScreen', groupId });
  }

  // Collapse state for each card's middle (spend / status) rows
  const { compact, setCompact, isCollapsed, toggleCard } = useCollapsibleCards();
  const { expanded: summaryExpanded, setExpanded: setSummaryExpanded } = useSummaryCardExpanded();
  const { expenses, loading, refreshing, error, currencyPreference, handleRefresh } = useGroupExpenses(groupId);
  const cardStrings = getExpenseCardStrings();

  // The user's share depends on split type and their role (issue #46), shared with SettlementScreen.
  const shareOf = useCallback((exp: Expense): number => calculateUserExpenseShare(exp, currentUser?.id), [currentUser?.id]);
  const cumulativeById = useMemo(() => cumulativeTotalsById(expenses, currentUser?.id, shareOf), [expenses, currentUser?.id, shareOf]);
  const sections = useMemo(() => groupExpensesByDay(expenses), [expenses]);
  const { total, personal, balance } = groupTotals(expenses, currentUser?.id, shareOf);

  const { addExpense, renderExpenseItem, renderSectionHeader, renderEmptyState } = useExpenseListRenderers({
    navigation,
    groupId,
    groupName,
    groupCurrencyCode: params.groupCurrencyCode,
    currentUserId: currentUser?.id,
    shareOf,
    cumulativeById,
    isCollapsed,
    toggleCard,
  });

  if (loading) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState error={error} onRetry={handleRefresh} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']} testID="expense-list-screen">
      <ExpenseListHeader groupName={groupName} onAdd={addExpense} />

      {expenses.length > 0 && (
        <SummaryCard
          expanded={summaryExpanded}
          setExpanded={setSummaryExpanded}
          currency={currencyPreference}
          total={total}
          personal={personal}
          balanceView={formatBalance(balance, currencyPreference, cardStrings)}
          onOpenSettlement={() => navigation.navigate('Settlement', { groupId, groupName, currency: expenses[0]?.currency, expenses })}
        />
      )}

      {expenses.length > 0 && <CompactViewRow compact={compact} onChange={setCompact} />}

      <SectionList
        sections={sections}
        extraData={isCollapsed}
        renderItem={renderExpenseItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        keyExtractor={(item) => item.id.toString()}
        ListEmptyComponent={renderEmptyState}
        refreshControl={pullToRefresh(refreshing, handleRefresh)}
        contentContainerStyle={styles.listContent}
        testID="expenses-flat-list"
        maxToRenderPerBatch={10}
        windowSize={10}
        removeClippedSubviews={true}
      />
    </SafeAreaView>
  );
}

export default memo(ExpenseListScreen);
