/** The "Add new" view of the type-ahead dropdown: Back, name field, inline error and Create. */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import NameInput from './NameInput';
import { getTypeAheadStrings } from '../i18n/typeAheadStrings';

interface CreateItemFormProps {
  name: string;
  submitting: boolean;
  error: string | null;
  onChangeName: (text: string) => void;
  onBack: () => void;
  onSubmit: () => void;
  testIDPrefix: string;
}

const styles = StyleSheet.create({
  createRow: { paddingHorizontal: 12, paddingVertical: 10 },
  createHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  backText: { fontSize: 14, color: '#0066cc', marginRight: 8 },
  createInput: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: '#333' },
  createButton: { marginTop: 10, backgroundColor: '#0066cc', borderRadius: 4, paddingVertical: 10, alignItems: 'center' },
  createButtonDisabled: { backgroundColor: '#99c2ff' },
  createButtonText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  errorText: { color: '#cc0000', fontSize: 12, marginTop: 6 },
});

export default function CreateItemForm({
  name,
  submitting,
  error,
  onChangeName,
  onBack,
  onSubmit,
  testIDPrefix,
}: CreateItemFormProps) {
  const strings = getTypeAheadStrings();
  const disabled = submitting || !name.trim();

  return (
    <View style={styles.createRow}>
      <View style={styles.createHeader}>
        <TouchableOpacity onPress={onBack} testID={`${testIDPrefix}-create-back-button`}>
          <Text style={styles.backText}>{strings.back}</Text>
        </TouchableOpacity>
      </View>
      <NameInput
        style={styles.createInput}
        value={name}
        onChangeText={onChangeName}
        placeholder={strings.namePlaceholder}
        editable={!submitting}
        autoFocus
        testID={`${testIDPrefix}-create-input`}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
      <TouchableOpacity
        style={[styles.createButton, disabled && styles.createButtonDisabled]}
        onPress={onSubmit}
        disabled={disabled}
        testID={`${testIDPrefix}-create-submit-button`}
      >
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.createButtonText}>{strings.create}</Text>}
      </TouchableOpacity>
    </View>
  );
}
