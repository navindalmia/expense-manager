/** Group name and the "+ Add" expense button. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getExpenseListStrings } from '../../i18n/expenseListStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';

export default function ExpenseListHeader({ groupName, onAdd }: { groupName: string; onAdd: () => void }) {
  const strings = getExpenseListStrings();

  return (
    <View style={styles.header}>
      <View style={styles.headerContent}>
        <Text 
          style={styles.headerTitle}
          testID="header-title"
        >
          {groupName || strings.fallbackTitle}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.addButton}
        onPress={onAdd}
        testID="add-expense-button"
        accessible={true}
        accessibilityLabel={strings.addA11y}
        accessibilityRole="button"
      >
        <Text style={styles.addButtonText}>{strings.add}</Text>
      </TouchableOpacity>
    </View>
  );
}
