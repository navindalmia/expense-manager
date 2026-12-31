/** Shown on Home when the user has no groups yet. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getHomeStrings } from '../../i18n/homeStrings';
import { styles } from '../../screens/HomeScreen.styles';

export default function GroupsEmptyState({ onCreateGroup }: { onCreateGroup: () => void }) {
  const strings = getHomeStrings();

  return (
    <View 
      style={styles.emptyContainer}
      testID="empty-state"
      accessible={true}
      accessibilityLabel={strings.emptyA11y}
    >
      <Text style={styles.emptyIcon}>📋</Text>
      <Text style={styles.emptyText}>{strings.emptyTitle}</Text>
      <Text style={styles.emptySubtext}>
        {strings.emptySubtitle}
      </Text>
      <TouchableOpacity
        style={styles.createButton}
        onPress={onCreateGroup}
        testID="create-group-button"
        accessible={true}
        accessibilityLabel={strings.createGroupA11y}
        accessibilityRole="button"
      >
        <Text style={styles.createButtonText}>{strings.createGroup}</Text>
      </TouchableOpacity>
    </View>
  );
}
