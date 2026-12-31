/** Delete Group button with the creator-only hint. */
import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { getScreenStrings } from '../../i18n/screenStrings';
import { styles } from '../EditGroupModal.styles';

interface DeleteGroupButtonProps {
  disabled: boolean;
  deleting: boolean;
  canDelete: boolean;
  onPress: () => void;
}

export default function DeleteGroupButton({ disabled, deleting, canDelete, onPress }: DeleteGroupButtonProps) {
  return (
    <>
      <TouchableOpacity
        style={[styles.button, styles.deleteButton]}
        onPress={onPress}
        disabled={disabled}
        accessibilityState={{ disabled }}
        accessibilityHint={canDelete ? undefined : getScreenStrings().deleteCreatorOnlyHint}
        testID="edit-group-delete-button"
      >
        {deleting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={[styles.buttonText, styles.deleteButtonText]}>
            {getScreenStrings().deleteGroup}
          </Text>
        )}
      </TouchableOpacity>
      {!canDelete && (
        <Text style={styles.helpText} testID="edit-group-delete-hint">
          {getScreenStrings().deleteCreatorOnlyHint}
        </Text>
      )}
    </>
  );
}
