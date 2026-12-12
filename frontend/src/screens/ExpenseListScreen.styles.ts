/**
 * ExpenseListScreen Styles
 * 
 * Centralized styling for ExpenseListScreen component.
 * Extracted to separate file for readability and maintainability.
 */

import { StyleSheet } from 'react-native';

// Shared small grey pill look (category chip and paid-by pill).
export const pillStyle = {
  fontSize: 12,
  color: '#666',
  backgroundColor: '#f0f0f0',
  paddingHorizontal: 8,
  paddingVertical: 2,
  borderRadius: 4,
  alignSelf: 'flex-start',
} as const;

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 6,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },

  headerContent: {
    flex: 1,
  },

  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#000',
  },

  headerSubtitle: {
    fontSize: 13,
    color: '#999',
    marginTop: 4,
  },

  addButton: {
    backgroundColor: '#0066cc',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },

  addButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },

  summaryCard: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#e8f4fd',
    borderRadius: 10,
    borderLeftWidth: 5,
    borderLeftColor: '#0066cc',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },

  summaryLabel: {
    fontSize: 9,
    color: '#999',
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },

  summaryAmount: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0066cc',
    marginTop: 2,
  },

  summaryCollapsed: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingLeft: 16,
    backgroundColor: '#e8f4fd',
    borderRadius: 10,
    borderLeftWidth: 5,
    borderLeftColor: '#0066cc',
  },
  summaryCollapsedMain: {
    flex: 1,
    alignSelf: 'stretch',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 8,
  },
  summaryCollapsedAmount: {
    fontSize: 16,
    fontWeight: '700',
  },
  summaryFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 2,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  summaryLink: {
    flex: 1,
    fontSize: 12,
    color: '#0066cc',
    fontWeight: '500',
    textAlign: 'center',
    paddingLeft: 44,
  },
  summaryToggle: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingVertical: 4,
    paddingBottom: 80,
  },

  expenseItem: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginVertical: 4,
    borderLeftWidth: 3,
    borderLeftColor: '#4CAF50',
  },



  expenseFooterRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    marginLeft: 8,
  },
  // Last card line: muted "paid by" truncates; "Your share" keeps its width.
  shareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  paidByGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    marginRight: 8,
  },
  // Only the "Paid by" label gets the pill background; the name is plain text.
  paidByLabel: {
    ...pillStyle,
    flexShrink: 0,
  },
  paidByName: {
    flexShrink: 1,
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#444',
  },
  yourShareText: {
    flexShrink: 0,
    fontSize: 12,
    color: '#0066cc',
    fontWeight: '600',
  },
  // 44x44 touch target (WCAG / platform minimum) around a small icon; the
  // negative vertical margin keeps the footer row from growing taller.
  cardToggle: {
    minWidth: 44,
    minHeight: 44,
    marginVertical: -14,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardToggleIcon: {
    fontSize: 14,
    color: '#666',
  },
  compactRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 0,
  },
  compactLabel: {
    fontSize: 13,
    color: '#666',
    marginRight: 8,
  },
  expenseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },

  expenseAmountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  expenseTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#000',
    flex: 1,
  },

  expenseAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0066cc',
    marginLeft: 8,
  },

  expenseFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },

  dateHeader: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
    paddingTop: 8,
    paddingBottom: 4,
    paddingHorizontal: 4,
  },

  expenseCategory: {
    ...pillStyle,
    marginBottom: 8,
  },

  expenseNotes: {
    fontSize: 13,
    color: '#666',
    marginTop: 8,
    fontStyle: 'italic',
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 60,
  },

  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
  },

  emptySubtext: {
    fontSize: 14,
    color: '#999',
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },

  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },

  errorText: {
    fontSize: 16,
    color: '#d32f2f',
    textAlign: 'center',
    marginBottom: 20,
    marginHorizontal: 20,
  },

  retryButton: {
    backgroundColor: '#0066cc',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 6,
  },

  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});
