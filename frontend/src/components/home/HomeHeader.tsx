/** Home's title block with the "+ New" group button. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getHomeStrings } from '../../i18n/homeStrings';
import { styles } from '../../screens/HomeScreen.styles';

export default function HomeHeader({ onCreateGroup }: { onCreateGroup: () => void }) {
  const strings = getHomeStrings();

  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text 
          style={styles.headerTagline}
          testID="header-tagline"
        >
          {strings.appName}
        </Text>
        <Text 
          style={styles.headerTitle}
          testID="header-title"
        >
          {strings.tagline}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.addButton}
        onPress={onCreateGroup}
        testID="add-group-button"
        accessible={true}
        accessibilityLabel={strings.newGroupA11y}
        accessibilityRole="button"
      >
        <Text style={styles.addButtonText}>{strings.newGroup}</Text>
      </TouchableOpacity>
    </View>
  );
}
