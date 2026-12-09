/**
 * Expense List Screen
 * 
 * Displays list of user expenses with loading and error states.
 * Fetches expenses from backend on mount.
 * Provides navigation to create and manage expenses.
 */

import React, { useState, useEffect, useCallback, useMemo, memo, useRef } from 'react';
import {
  View,
  Text,
  SectionList,
  TouchableOpacity,
  RefreshControl,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { getGroupExpenses } from '../services/expenseService';
import { calculateUserExpenseShare } from '../utils/calculateUserExpenseShare';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';
import { useAuth } from '../context/AuthContext';
import { formatBalance, formatPaidByLabel, formatPayerName, getExpenseCardStrings } from '../i18n/expenseCardStrings';
import { useCollapsibleCards } from '../hooks/useCollapsibleCards';
import { useSummaryCardExpanded } from '../hooks/useSummaryCardExpanded';
import { groupExpensesByDay, compareExpensesNewestFirst, type ExpenseDaySection } from '../utils/groupExpensesByDay';
import { styles } from './ExpenseListScreen.styles';
import type { Expense } from '../services/expenseService';
import type { ExpenseListScreenProps } from '../types/navigation';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';



/**
 * Main screen component displaying list of expenses for a group.
 * Wrapped in memo() to prevent unnecessary re-renders.
 * 
 * Features:
 * - Fetch expenses for specific group from backend
 * - Display in scrollable list with memoized renderers
 * - Pull-to-refresh for reloading
 * - Loading spinner during fetch
 * - Error message with retry option
 * - Empty state when no expenses
 * - Proper accessibility labels for screen readers
 */
function ExpenseListScreen({ navigation, route }: ExpenseListScreenProps) {
  const params = route.params || {};
  const groupId = params.groupId || 0;
  const groupName = params.groupName || 'Group';
  const { user: currentUser } = useAuth();
  
  // DEBUG: Log what we actually received
  if (__DEV__) {
    console.log('📍 ExpenseListScreen mounted', {
      params: JSON.stringify(params),
      groupId,
      groupName,
    });
  }
  
  // Validate required params - warn if missing
  if (!groupId || groupId === 0) {
    if (__DEV__) {
      console.warn('⚠️ ExpenseListScreen: Missing or invalid groupId', {
        groupId,
        params,
      });
    }
    logger.warn('ExpenseListScreen: Missing required groupId parameter', {
      screen: 'ExpenseListScreen',
      groupId,
    });
  }
  
  // State management
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Store primary currency from first expense or default
  const [currencyPreference, setCurrencyPreference] = useState<string>('GBP');

  // Collapse state for each card's middle (spend / status) rows
  const { compact, setCompact, isCollapsed, toggleCard } = useCollapsibleCards();
  const { expanded: summaryExpanded, setExpanded: setSummaryExpanded } = useSummaryCardExpanded();
  const cardStrings = getExpenseCardStrings();

  /**
   * Calculate user's share of an expense based on split type and their role.
   * Delegates to the shared calculateUserExpenseShare util (issue #46) --
   * used by both renderExpenseItem and calculateTotals below, and by
   * SettlementScreen via the same shared import.
   */
  const calculateUserShare = useCallback(
    (exp: Expense): number => calculateUserExpenseShare(exp, currentUser?.id),
    [currentUser?.id]
  );

  /**
   * Fetch expenses from backend.
   * Sets loading state and handles errors.
   * Uses logger for centralized error tracking.
   * Fetches only expenses for this group (no orphan expenses).
   * Wrapped in useCallback to prevent infinite render loops
   * when included in useEffect dependency array.
   */
  const loadExpenses = useCallback(async () => {
    try {
      if (__DEV__) {
        console.log('🔄 loadExpenses called with groupId:', groupId);
      }
      
      setError(null);
      const data = await getGroupExpenses(groupId);
      
      if (__DEV__) {
        console.log('✅ Expenses loaded:', {
          count: data.length,
          groupId,
          data: data.map(e => ({ id: e.id, title: e.title, amount: e.amount }))
        });
      }
      
      // Sort by expenseDate (descending = newest first), then by id (descending for deterministic order)
      const sorted = data.sort(compareExpensesNewestFirst);
      
      setExpenses(sorted);
      
      // Update currency preference from first expense
      if (sorted.length > 0) {
        setCurrencyPreference(sorted[0].currency?.code || 'USD');
      }
    } catch (err) {
      const errorMessage = getErrorMessage(err);
      
      if (__DEV__) {
        console.error('❌ Failed to load expenses:', {
          error: errorMessage,
          groupId,
          rawError: err,
        });
      }
      
      setError(errorMessage);
      logger.error('Failed to load expenses', err, {
        screen: 'ExpenseListScreen',
        action: 'loadExpenses',
        groupId,
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [groupId]);

  /**
   * Load expenses on component mount or when groupId changes.
   * CRITICAL: groupId in dependency array ensures expenses reload
   * when user navigates to different group.
   */
  useEffect(() => {
    loadExpenses();
  }, [groupId, loadExpenses]); // ✓ Include groupId to reload on change

  /**
   * Track if this is the first focus event (on mount).
   * useFocusEffect runs on mount, but we want initial load from useEffect only.
   * On subsequent navigation back, useFocusEffect refreshes the list.
   */
  const isInitialRenderRef = useRef(true);

  /**
   * Refresh expenses when screen is focused (e.g., returning from CreateExpenseScreen).
   * Skip the first render to avoid double-loading (useEffect handles first load).
   * This ensures the list always shows the latest expenses when user navigates back.
   */
  useFocusEffect(
    useCallback(() => {
      // Skip first render - let useEffect handle initial load
      if (isInitialRenderRef.current) {
        isInitialRenderRef.current = false;
        return;
      }
      
      if (__DEV__) {
        console.log('🔄 ExpenseListScreen focused - reloading expenses for groupId:', groupId);
      }
      loadExpenses();
    }, [loadExpenses, groupId])
  );

  /**
   * Handle pull-to-refresh gesture.
   */
  const handleRefresh = () => {
    if (__DEV__) {
      console.log('🔄 Pull-to-refresh triggered');
    }
    setRefreshing(true);
    loadExpenses();
  };

  // Running share/paid totals from oldest to each expense, computed once per data change.
  const cumulativeById = useMemo(() => {
    const map = new Map<number, { share: number; paid: number }>();
    let share = 0;
    let paid = 0;
    for (const exp of [...expenses].reverse()) {
      share += calculateUserShare(exp);
      if (exp.paidBy?.id === currentUser?.id) paid += exp.amount;
      map.set(exp.id, { share, paid });
    }
    return map;
  }, [expenses, currentUser?.id, calculateUserShare]);

  /**
   * Render individual expense list item.
   * Wrapped in useCallback to prevent recreation on every render.
   * Only recreated if navigation dependency changes.
   * Calculates and displays:
   * 1. Your spend this expense
   * 2. You owe/are owed on this expense
   * 3. Your total spend till now (cumulative from oldest)
   * 4. You owe/are owed till now (cumulative from oldest)
   * 5. Your share
   */
  const renderExpenseItem = useCallback(
    ({ item, index }: { item: Expense; index: number }) => {
      // Get currency code with fallback
      const currencyCode = item.currency?.code || 'USD';
      
      // Calculate user's share for THIS expense
      const userShare = calculateUserShare(item);
      
      // Calculate what user paid for THIS expense (0 if they didn't pay it)
      const userPaidThisExpense = item.paidBy?.id === currentUser?.id ? item.amount : 0;
      
      // Balance on this expense: positive = owed to user, negative = user owes
      const balanceThisExpense = userPaidThisExpense - userShare;

      const cumulative = cumulativeById.get(item.id);
      const cumulativeUserShare = cumulative?.share ?? 0;
      const cumulativeUserPaid = cumulative?.paid ?? 0;

      // Cumulative balance: positive = owed to user, negative = user owes
      const cumulativeBalance = cumulativeUserPaid - cumulativeUserShare;
      const paidByLabel = formatPaidByLabel(item.paidBy, currentUser?.id, cardStrings);
      const payerName = formatPayerName(item.paidBy, currentUser?.id, cardStrings);
      const collapsed = isCollapsed(item.id);

      return (
        <TouchableOpacity
          style={styles.expenseItem}
          onPress={() => {
            // Tap to edit expense
            navigation.navigate('EditExpense', { 
              expenseId: item.id,
              groupId,
              groupName,
              groupCurrencyCode: params.groupCurrencyCode,
            });
          }}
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

          {/* 5 Required Metrics Section - 2 Column Layout */}
          <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#e0e0e0' }}>
            {!collapsed && (
            <View testID={`expense-details-${item.id}`}>
            <Text
              style={styles.expenseCategory}
              testID={`expense-category-${item.id}`}
            >
              {item.category?.label || 'N/A'}
            </Text>
            {/* Column Headers - Centered */}
            <View style={{ flexDirection: 'row', marginBottom: 8 }}>
              <View style={{ flex: 1, paddingRight: 8, alignItems: 'center' }}>
                <Text style={{ fontSize: 11, color: '#999', fontWeight: '600', textTransform: 'uppercase' }}>
                  This Expense
                </Text>
              </View>
              <View style={{ flex: 1, paddingLeft: 8, alignItems: 'center' }}>
                <Text style={{ fontSize: 11, color: '#999', fontWeight: '600', textTransform: 'uppercase' }}>
                  Total Till Now
                </Text>
              </View>
            </View>

            {/* Row 1: Your Spend */}
            <View style={{ flexDirection: 'row', marginBottom: 6, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', paddingBottom: 6 }}>
              <View style={{ flex: 1, paddingRight: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>Spend:</Text>
                <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>{currencyCode} {userShare.toFixed(2)}</Text>
              </View>
              <View style={{ flex: 1, paddingLeft: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>Spend:</Text>
                <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>{currencyCode} {cumulativeUserShare.toFixed(2)}</Text>
              </View>
            </View>

            {/* Row 2: Owe/Owed Status */}
            <View style={{ flexDirection: 'row', marginBottom: 6, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', paddingBottom: 6 }}>
              <View style={{ flex: 1, paddingRight: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>Status:</Text>
                <Text style={{ fontSize: 12, color: balanceThisExpense > 0 ? '#28a745' : balanceThisExpense < -0.01 ? '#dc3545' : '#999', fontWeight: '500' }}>
                  {balanceThisExpense > 0.01 ? `Owed ${currencyCode} ${balanceThisExpense.toFixed(2)}` : balanceThisExpense < -0.01 ? `Owe ${currencyCode} ${Math.abs(balanceThisExpense).toFixed(2)}` : `Even ${currencyCode} 0.00`}
                </Text>
              </View>
              <View style={{ flex: 1, paddingLeft: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontSize: 12, color: '#666', fontWeight: '500' }}>Status:</Text>
                <Text style={{ fontSize: 12, color: cumulativeBalance > 0 ? '#28a745' : cumulativeBalance < -0.01 ? '#dc3545' : '#999', fontWeight: '500' }}>
                  {cumulativeBalance > 0.01 ? `Owed ${currencyCode} ${cumulativeBalance.toFixed(2)}` : cumulativeBalance < -0.01 ? `Owe ${currencyCode} ${Math.abs(cumulativeBalance).toFixed(2)}` : `Even ${currencyCode} 0.00`}
                </Text>
              </View>
            </View>
            </View>
            )}

            {/* Last line: paid by (left, truncates) and Your share (right, never shrinks) */}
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
    },
    [navigation, groupId, groupName, params.groupCurrencyCode, expenses, currentUser?.id, calculateUserShare, isCollapsed, toggleCard, cardStrings]
  );

  /**
   * Calculate financial summary for header.
   * - Total: Sum of all expenses
   * - Personal: Sum of current user's split amounts (what they owe)
   */
  const calculateTotals = useCallback(() => {
    const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);
    
    // Calculate what current user paid
    const userPaid = expenses
      .filter(exp => exp.paidBy?.id === currentUser?.id)
      .reduce((sum, exp) => sum + exp.amount, 0);
    
    // Use the same calculateUserShare function to avoid duplication
    const personal = expenses.reduce((sum, exp) => sum + calculateUserShare(exp), 0);
    
    // Balance: positive if user is owed, negative if user owes
    const balance = userPaid - personal;
    
    return { total, personal, balance };
  }, [expenses, currentUser?.id, calculateUserShare]);

  const { total, personal, balance } = calculateTotals();
  const balanceView = formatBalance(balance, currencyPreference, cardStrings);
  const balanceText = balanceView.label ? `${balanceView.label} ${balanceView.amount}` : balanceView.amount;

  const sections = useMemo(() => groupExpensesByDay(expenses), [expenses]);

  const renderSectionHeader = useCallback(
    ({ section }: { section: ExpenseDaySection }) => (
      <Text style={styles.dateHeader} testID={`date-header-${section.key}`} accessibilityRole="header">
        {section.title}
      </Text>
    ),
    [],
  );

  /**
   * Render empty state.
   * Wrapped in useCallback to prevent recreation on every render.
   * Includes button to add first expense.
   */
  const renderEmptyState = useCallback(
    () => (
      <View 
        style={styles.emptyContainer}
        testID="empty-state"
        accessible={true}
        accessibilityLabel="No expenses. Add your first expense to get started"
      >
        <Text style={styles.emptyText}>No expenses yet</Text>
        <Text style={styles.emptySubtext}>Add your first expense to get started</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate('EditExpense', { groupId, groupName, groupCurrencyCode: params.groupCurrencyCode })}
          testID="empty-state-add-button"
          accessible={true}
          accessibilityLabel="Add your first expense"
          accessibilityRole="button"
        >
          <Text style={styles.addButtonText}>Add First Expense</Text>
        </TouchableOpacity>
      </View>
    ),
    [navigation, groupId, groupName]
  );

  /**
   * Render loading state.
   */
  if (loading) {
    return <LoadingState />;
  }

  /**
   * Render error state with retry option.
   */
  if (error) {
    return <ErrorState error={error} onRetry={handleRefresh} />;
  }

  /**
   * Render expense list.
   */
  return (
    <SafeAreaView
      style={styles.container}
      edges={['left', 'right', 'bottom']}
      testID="expense-list-screen"
    >
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text 
            style={styles.headerTitle}
            testID="header-title"
          >
            {groupName || 'Expenses'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => {
            navigation.navigate('EditExpense', { groupId, groupName, groupCurrencyCode: params.groupCurrencyCode });
          }}
          testID="add-expense-button"
          accessible={true}
          accessibilityLabel="Add new expense"
          accessibilityRole="button"
        >
          <Text style={styles.addButtonText}>+ Add</Text>
        </TouchableOpacity>
      </View>

      {expenses.length > 0 && !summaryExpanded && (
        <View style={styles.summaryCollapsed} testID="summary-card-collapsed">
          <TouchableOpacity
            style={styles.summaryCollapsedMain}
            onPress={() => setSummaryExpanded(true)}
            testID="summary-collapsed-row"
            accessibilityRole="button"
            accessibilityLabel={`${cardStrings.expandSummary}. ${cardStrings.balance}: ${balanceText}`}
          >
            <Text style={[styles.summaryLabel, { flexShrink: 0 }]}>{cardStrings.balance}</Text>
            <Text
              style={[styles.summaryCollapsedAmount, { color: balanceView.color, flexShrink: 1 }]}
              numberOfLines={1}
            >
              {balanceText}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.summaryToggle}
            onPress={() => setSummaryExpanded(true)}
            testID="summary-toggle"
            accessibilityRole="button"
            accessibilityLabel={cardStrings.expandSummary}
          >
            <Text style={styles.cardToggleIcon}>▾</Text>
          </TouchableOpacity>
        </View>
      )}

      {expenses.length > 0 && summaryExpanded && (
        <TouchableOpacity
          style={styles.summaryCard}
          testID="summary-card"
          accessible={true}
          accessibilityLabel={cardStrings.summaryA11y(
            `${currencyPreference} ${total.toFixed(2)}`,
            `${currencyPreference} ${personal.toFixed(2)}`,
            balanceText,
          )}
          accessibilityActions={[{ name: 'toggleSummary', label: cardStrings.collapseSummary }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'toggleSummary') setSummaryExpanded(false);
          }}
          onPress={() => {
            navigation.navigate('Settlement', {
              groupId,
              groupName,
              currency: expenses[0]?.currency,
              expenses
            });
          }}
          activeOpacity={0.7}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>{cardStrings.total}</Text>
              <Text style={styles.summaryAmount}>
                {currencyPreference} {total.toFixed(2)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>{cardStrings.myPersonal}</Text>
              <Text style={styles.summaryAmount}>
                {currencyPreference} {personal.toFixed(2)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>{cardStrings.balance}</Text>
              <Text style={[styles.summaryAmount, { color: balanceView.color }]}>
                {balanceText}
              </Text>
            </View>
          </View>
          
          <View style={styles.summaryFooter}>
            <Text style={styles.summaryLink}>
              {cardStrings.settlementLink}
            </Text>
            <TouchableOpacity
              style={styles.summaryToggle}
              onPress={(event) => {
                // Keep the chevron tap from also opening Settlement on web, where presses bubble.
                event?.stopPropagation?.();
                setSummaryExpanded(false);
              }}
              testID="summary-toggle"
              accessibilityRole="button"
              accessibilityLabel={cardStrings.collapseSummary}
            >
              <Text style={styles.cardToggleIcon}>▴</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      )}

      {expenses.length > 0 && (
        <View style={styles.compactRow}>
          <Text style={styles.compactLabel}>{cardStrings.compactView}</Text>
          <Switch
            value={compact}
            onValueChange={setCompact}
            testID="compact-view-switch"
            accessibilityLabel={cardStrings.compactView}
          />
        </View>
      )}

      <SectionList
        sections={sections}
        extraData={isCollapsed}
        renderItem={renderExpenseItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        keyExtractor={(item) => item.id.toString()}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#0066cc']}
            tintColor="#0066cc"
            title="Pull to refresh"
          />
        }
        contentContainerStyle={styles.listContent}
        testID="expenses-flat-list"
        maxToRenderPerBatch={10}
        windowSize={10}
        removeClippedSubviews={true}
      />
    </SafeAreaView>
  );
}

// Memoize component to prevent unnecessary re-renders
export default memo(ExpenseListScreen);
