/** Cancel / Create buttons of the Create Group screen. */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { getCreateGroupStrings } from '../../i18n/createGroupStrings';
import { getGroupFormStrings } from '../../i18n/groupFormStrings';
import { styles } from '../../screens/CreateGroupScreen.styles';

interface CreateGroupButtonsProps {
  loading: boolean;
  onCancel: () => void;
  onCreate: () => void;
}

export default function CreateGroupButtons({ loading, onCancel, onCreate }: CreateGroupButtonsProps) {
  const strings = getCreateGroupStrings();
  const { cancel } = getGroupFormStrings();

  return (
    <View style={styles.buttonContainer}>
      <TouchableOpacity
        style={[styles.button, styles.cancelButton]}
        onPress={onCancel}
        testID="cancel-button"
        accessible={true}
        accessibilityLabel={cancel}
        accessibilityRole="button"
      >
        <Text style={styles.cancelButtonText}>{cancel}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.createButton]}
        onPress={onCreate}
        testID="create-button"
        accessible={true}
        accessibilityLabel={strings.createAccessibility}
        accessibilityRole="button"
        disabled={loading}
      >
        <Text style={styles.createButtonText}>
          {loading ? strings.creating : strings.create}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
