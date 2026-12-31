/** Shown when the group has no expenses yet. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getExpenseListStrings } from '../../i18n/expenseListStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';

export default function ExpensesEmptyState({ onAdd }: { onAdd: () => void }) {
  const strings = getExpenseListStrings();

  return (
    <View 
      style={styles.emptyContainer}
      testID="empty-state"
      accessible={true}
      accessibilityLabel={strings.emptyA11y}
    >
      <Text style={styles.emptyText}>{strings.emptyTitle}</Text>
      <Text style={styles.emptySubtext}>{strings.emptySubtitle}</Text>
      <TouchableOpacity
        style={styles.addButton}
        onPress={onAdd}
        testID="empty-state-add-button"
        accessible={true}
        accessibilityLabel={strings.addFirstA11y}
        accessibilityRole="button"
      >
        <Text style={styles.addButtonText}>{strings.addFirst}</Text>
      </TouchableOpacity>
    </View>
  );
}
