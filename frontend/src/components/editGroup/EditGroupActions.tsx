/** Cancel / Save buttons fixed at the bottom of the Edit Group modal. */
import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { getEditGroupStrings } from '../../i18n/editGroupStrings';
import { getGroupFormStrings } from '../../i18n/groupFormStrings';
import { styles } from '../EditGroupModal.styles';

interface EditGroupActionsProps {
  loading: boolean;
  onCancel: () => void;
  onSave: () => void;
}

export default function EditGroupActions({ loading, onCancel, onSave }: EditGroupActionsProps) {
  return (
    <View style={styles.buttonContainer}>
      <TouchableOpacity
        style={[styles.button, styles.cancelButton]}
        onPress={onCancel}
        disabled={loading}
        testID="edit-group-cancel-button"
      >
        <Text style={[styles.buttonText, styles.cancelButtonText]}>
          {getGroupFormStrings().cancel}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.saveButton]}
        onPress={onSave}
        disabled={loading}
        testID="edit-group-save-button"
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={[styles.buttonText, styles.saveButtonText]}>
            {getEditGroupStrings().save}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}
