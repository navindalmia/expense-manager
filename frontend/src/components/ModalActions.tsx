/** The right-aligned Cancel + Save row at the bottom of a small edit modal. */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';

interface ModalActionsProps {
  cancelText: string;
  saveText: string;
  onCancel: () => void;
  onSave: () => void;
  /** Shows a spinner on Save and disables Cancel. */
  submitting: boolean;
  saveDisabled: boolean;
  testIDPrefix: string;
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16, gap: 10 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 6, backgroundColor: '#f0f0f0' },
  cancelText: { fontSize: 14, color: '#666', fontWeight: '600' },
  saveButton: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 6, backgroundColor: '#0066cc', minWidth: 64, alignItems: 'center' },
  saveButtonDisabled: { backgroundColor: '#99c2ff' },
  saveText: { fontSize: 14, color: '#fff', fontWeight: '600' },
});

export default function ModalActions({
  cancelText,
  saveText,
  onCancel,
  onSave,
  submitting,
  saveDisabled,
  testIDPrefix,
}: ModalActionsProps) {
  return (
    <View style={styles.actions}>
      <TouchableOpacity
        style={styles.cancelButton}
        onPress={onCancel}
        disabled={submitting}
        testID={`${testIDPrefix}-cancel-button`}
      >
        <Text style={styles.cancelText}>{cancelText}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.saveButton, saveDisabled && styles.saveButtonDisabled]}
        onPress={onSave}
        disabled={saveDisabled}
        testID={`${testIDPrefix}-save-button`}
      >
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{saveText}</Text>}
      </TouchableOpacity>
    </View>
  );
}
