/**
 * Settlement Screen
 * Displays member-by-member settlement breakdown showing:
 * - How much each member paid
 * - How much each member owes
 * - Net balance (who owes whom)
 */

import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import type { Expense } from '../services/expenseService';
import type { SettlementScreenProps } from '../types/navigation';
import { logger } from '../utils/logger';
import { getSettlementStrings } from '../i18n/settlementStrings';
const text = getSettlementStrings();

// Note (issue #46, 2026-09): this file used to have its own copy of
// calculateUserExpenseShare here, with a docstring incorrectly claiming it
// was "the single source of truth... used by ExpenseListScreen,
// SettlementScreen" -- it was never actually called anywhere in this file
// (dead code; this screen's real per-member settlement math lives in the
// memberSettlements useMemo below, which is separate and untouched).
// Removed rather than wired up, to avoid changing this screen's live
// behavior as a side effect of an unrelated bug fix. The real shared
// version now lives at frontend/src/utils/calculateUserExpenseShare.ts and
// is used by ExpenseListScreen.tsx.

interface Debt {
  otherMemberId: number;
  otherMemberName: string;
  amount: number;
  expenseName: string;
}

interface MemberSettlement {
  memberId: number;
  memberName: string;
  totalPaid: number;
  totalOwes: number;
  netBalance: number; // positive = owed to user, negative = user owes
  owesTo: Debt[]; // what this member owes to others
  isOwedBy: Debt[]; // what others owe to this member
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#666',
  },
  listContainer: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  memberCard: {
    backgroundColor: '#fafafa',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
  },
  memberCardOwedToUser: {
    borderLeftColor: '#28a745',
  },
  memberCardUserOwes: {
    borderLeftColor: '#dc3545',
  },
  memberCardEven: {
    borderLeftColor: '#99a',
  },
  memberName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  memberLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  memberAmount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  memberNet: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  memberNetOwedToUser: {
    color: '#28a745',
  },
  memberNetUserOwes: {
    color: '#dc3545',
  },
  memberNetEven: {
    color: '#999',
  },
  debtSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  debtSectionTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#999',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  debtItem: {
    fontSize: 12,
    color: '#555',
    marginBottom: 4,
    lineHeight: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 13,
    color: '#999',
    textAlign: 'center',
  },
});

function SettlementScreenComponent({ navigation, route }: SettlementScreenProps) {
  const params = route.params || {};
  const groupId = params.groupId || 0;
  const groupName = params.groupName || 'Group';
  const expenses = params.expenses as Expense[] || [];
  // Fall back to the group's actual currency (from its expenses) before
  // defaulting to USD - the caller not passing `currency` should not make a
  // GBP/EUR/etc. group display as USD.
  const currency = params.currency || expenses[0]?.currency || { code: 'USD' };
  const currencyCode = currency?.code || 'USD';
  const { user: currentUser } = useAuth();

  // Calculate member settlements with PAIRWISE logic
  // For each pair of members: find all expenses they both participated in, 
  // calculate net balance between them
  const memberSettlements = useMemo((): MemberSettlement[] => {
    try {
      if (!expenses.length) return [];

    // Collect all unique members involved in any expense
    const memberSet = new Set<number>();
    const memberNames = new Map<number, string>();

    for (const exp of expenses) {
      if (exp.paidBy?.id) {
        memberSet.add(exp.paidBy.id);
        memberNames.set(exp.paidBy.id, exp.paidBy.name);
      }
      if (exp.splitWith) {
        for (const member of exp.splitWith) {
          memberSet.add(member.id);
          memberNames.set(member.id, member.name);
        }
      }
    }

    const allMembers = Array.from(memberSet);

    // For each member, calculate their net position
    const settlements = new Map<number, MemberSettlement>();

    for (const memberId of allMembers) {
      const member: MemberSettlement = {
        memberId,
        memberName: memberNames.get(memberId) || 'Unknown',
        totalPaid: 0,
        totalOwes: 0,
        netBalance: 0,
        owesTo: [],
        isOwedBy: [],
      };

      // Go through all expenses and calculate per-person balance
      for (const exp of expenses) {
        // Step 1: Calculate what this member PAID (full amount if they are paidBy)
        const isPayer = exp.paidBy?.id === memberId;
        const paidAmount = isPayer ? exp.amount : 0;

        // Step 2: Calculate what this member OWES (their share if in split)
        let owedAmount = 0;
        const memberInSplit = exp.splitWith?.findIndex(m => m.id === memberId);
        const isInSplit = memberInSplit !== undefined && memberInSplit >= 0;

        if (isInSplit) {
          if (exp.splitType === 'EQUAL') {
            owedAmount = exp.amount / exp.splitWith!.length;
          } else if (exp.splitType === 'PERCENTAGE' && exp.splitPercentage?.[memberInSplit]) {
            owedAmount = (exp.amount * exp.splitPercentage[memberInSplit]) / 100;
          } else if (exp.splitType === 'AMOUNT' && exp.splitAmount?.[memberInSplit]) {
            owedAmount = exp.splitAmount[memberInSplit];
          }
        }

        // Step 3: Add to running totals (paid and owed independently)
        if (paidAmount > 0) {
          member.totalPaid += paidAmount;
        }

        if (owedAmount > 0) {
          member.totalOwes += owedAmount;
        }

        // Step 4: Track debt relationships (only if NOT the payer)
        if (isInSplit && !isPayer && owedAmount > 0) {
          // Record who they owe to
          const existing = member.owesTo.find(d => d.otherMemberId === exp.paidBy?.id);
          if (existing) {
            existing.amount += owedAmount;
          } else {
            member.owesTo.push({
              otherMemberId: exp.paidBy?.id || 0,
              otherMemberName: exp.paidBy?.name || 'Unknown',
              amount: owedAmount,
              expenseName: exp.category?.label || exp.title || 'Expense',
            });
          }

          // Also record the reverse: payer is owed by this member
          if (exp.paidBy?.id) {
            const payer = settlements.get(exp.paidBy.id);
            if (payer) {
              const existingReverse = payer.isOwedBy.find(d => d.otherMemberId === memberId);
              if (existingReverse) {
                existingReverse.amount += owedAmount;
              } else {
                payer.isOwedBy.push({
                  otherMemberId: memberId,
                  otherMemberName: member.memberName,
                  amount: owedAmount,
                  expenseName: exp.category?.label || exp.title || 'Expense',
                });
              }
            }
          }
        }
      }

      member.netBalance = member.totalPaid - member.totalOwes;
      settlements.set(memberId, member);
    }

    const result = Array.from(settlements.values()).sort((a, b) =>
      a.memberName.localeCompare(b.memberName)
    );

    return result;
    } catch (error) {
      logger.error('Failed to calculate settlements', error, { screen: 'SettlementScreen' });
      return [];
    }
  }, [expenses, currentUser?.id]);

  const renderMemberCard = useCallback(({ item }: { item: MemberSettlement }) => {
    // netBalance = totalPaid - totalOwes
    // POSITIVE = they paid MORE than their share = THEY WILL GET MONEY BACK
    // NEGATIVE = they paid LESS than their share = THEY NEED TO PAY
    const isWillGet = item.netBalance > 0.01;        // Will get money back (GREEN)
    const isNeedsToPay = item.netBalance < -0.01;    // Needs to pay (RED)
    const isEven = Math.abs(item.netBalance) <= 0.01;

    return (
      <View
        style={[
          styles.memberCard,
          isWillGet && styles.memberCardOwedToUser,
          isNeedsToPay && styles.memberCardUserOwes,
          isEven && styles.memberCardEven,
        ]}
      >
        <Text style={styles.memberName}>{item.memberName}</Text>

        <View style={styles.memberRow}>
          <Text style={styles.memberLabel}>{text.paid}</Text>
          <Text style={styles.memberAmount}>{currencyCode} {item.totalPaid.toFixed(2)}</Text>
        </View>

        <View style={styles.memberRow}>
          <Text style={styles.memberLabel}>{text.owesInSplits}</Text>
          <Text style={styles.memberAmount}>{currencyCode} {item.totalOwes.toFixed(2)}</Text>
        </View>

        {/* Show detailed debt breakdown */}
        {(item.owesTo.length > 0 || item.isOwedBy.length > 0) && (
          <View style={styles.debtSection}>
            {item.owesTo.length > 0 && (
              <>
                <Text style={styles.debtSectionTitle}>{text.owesTo}</Text>
                {item.owesTo.map((debt, idx) => (
                  <Text key={`owes-${idx}`} style={styles.debtItem}>
                    • {item.memberName} owes {debt.otherMemberName} {currencyCode} {debt.amount.toFixed(2)}
                  </Text>
                ))}
              </>
            )}
            {item.isOwedBy.length > 0 && (
              <>
                <Text style={[styles.debtSectionTitle, { marginTop: item.owesTo.length > 0 ? 8 : 0 }]}>
                  {text.isOwedBy}
                </Text>
                {item.isOwedBy.map((debt, idx) => (
                  <Text key={`owed-${idx}`} style={styles.debtItem}>
                    • {debt.otherMemberName} owes {item.memberName} {currencyCode} {debt.amount.toFixed(2)}
                  </Text>
                ))}
              </>
            )}
          </View>
        )}

        <Text
          style={[
            styles.memberNet,
            isWillGet && styles.memberNetOwedToUser,
            isNeedsToPay && styles.memberNetUserOwes,
            isEven && styles.memberNetEven,
          ]}
        >
          {isNeedsToPay && `${item.memberName} needs to pay ${currencyCode} ${Math.abs(item.netBalance).toFixed(2)}`}
          {isWillGet && `${item.memberName} will get ${currencyCode} ${item.netBalance.toFixed(2)}`}
          {isEven && `Settled`}
        </Text>
      </View>
    );
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{text.heading}</Text>
        <Text style={styles.headerSubtitle}>{groupName}</Text>
      </View>

      {memberSettlements.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>{text.empty}</Text>
          <Text style={styles.emptySubtext}>{text.emptyHint}</Text>
        </View>
      ) : (
        <FlatList
          data={memberSettlements}
          renderItem={renderMemberCard}
          keyExtractor={item => `member-${item.memberId}`}
          contentContainerStyle={styles.listContainer}
          scrollEnabled={true}
        />
      )}
    </SafeAreaView>
  );
}

export const SettlementScreen = SettlementScreenComponent;
