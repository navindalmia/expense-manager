/** The "Compact view" switch above the expense list. */
import React from 'react';
import { View, Text, Switch } from 'react-native';
import { getExpenseCardStrings } from '../../i18n/expenseCardStrings';
import { styles } from '../../screens/ExpenseListScreen.styles';

export default function CompactViewRow({ compact, onChange }: { compact: boolean; onChange: (compact: boolean) => void }) {
  const cardStrings = getExpenseCardStrings();

  return (
    <View style={styles.compactRow}>
      <Text style={styles.compactLabel}>{cardStrings.compactView}</Text>
      <Switch value={compact} onValueChange={onChange} testID="compact-view-switch" accessibilityLabel={cardStrings.compactView} />
    </View>
  );
}
