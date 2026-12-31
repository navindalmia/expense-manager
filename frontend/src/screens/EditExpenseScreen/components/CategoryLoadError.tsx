/** Inline "could not load categories" row with a Retry action. */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { getCategoryLoadStrings } from '../../../i18n/categoryLoadStrings';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  message: { color: '#cc0000', fontSize: 11 },
  retry: { color: '#cc0000', fontSize: 11, marginLeft: 8, fontWeight: '600', textDecorationLine: 'underline' },
});

interface CategoryLoadErrorProps {
  onRetry: () => void;
  disabled: boolean;
}

export function CategoryLoadError({ onRetry, disabled }: CategoryLoadErrorProps): React.JSX.Element {
  const strings = getCategoryLoadStrings();
  return (
    <View style={styles.row} testID="edit-expense-category-error">
      <Text style={styles.message}>{strings.loadFailed}</Text>
      <TouchableOpacity onPress={onRetry} disabled={disabled} testID="edit-expense-category-retry-button">
        <Text style={styles.retry}>{strings.retry}</Text>
      </TouchableOpacity>
    </View>
  );
}
