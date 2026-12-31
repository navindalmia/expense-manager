/** The list view of the type-ahead dropdown: filter field, "Add new" row and matching items. */
import React from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { getTypeAheadStrings } from '../i18n/typeAheadStrings';
import type { TypeAheadItem } from './TypeAheadDropdown';

interface TypeAheadOptionsProps {
  items: TypeAheadItem[];
  filterText: string;
  onChangeFilter: (text: string) => void;
  onAddNew: () => void;
  onPick: (item: TypeAheadItem) => void;
  placeholder: string;
  testIDPrefix: string;
  selectedId: number | null;
}

const styles = StyleSheet.create({
  filterInput: { marginHorizontal: 12, marginTop: 10, marginBottom: 4, borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#333' },
  pickerItem: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  pickerItemSelected: { backgroundColor: '#e6f0ff' },
  pickerItemText: { fontSize: 15, color: '#333' },
  pickerItemTextSelected: { color: '#0066cc', fontWeight: '600' },
  addNewItem: { flexDirection: 'row', alignItems: 'center' },
  addNewText: { fontSize: 15, color: '#0066cc', fontWeight: '600' },
});

export default function TypeAheadOptions({
  items,
  filterText,
  onChangeFilter,
  onAddNew,
  onPick,
  placeholder,
  testIDPrefix,
  selectedId,
}: TypeAheadOptionsProps) {
  const strings = getTypeAheadStrings();
  const filteredItems = items.filter((item) =>
    item.name.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <>
      <TextInput
        style={styles.filterInput}
        value={filterText}
        onChangeText={onChangeFilter}
        placeholder={placeholder}
        testID={`${testIDPrefix}-filter-input`}
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        <TouchableOpacity
          style={[styles.pickerItem, styles.addNewItem]}
          onPress={onAddNew}
          testID={`${testIDPrefix}-add-new-button`}
        >
          <Text style={styles.addNewText}>{strings.addNew}</Text>
        </TouchableOpacity>
        {filteredItems.map((item) => {
          const isSelected = item.id === selectedId;
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.pickerItem, isSelected && styles.pickerItemSelected]}
              onPress={() => onPick(item)}
              accessibilityState={{ selected: isSelected }}
              testID={`${testIDPrefix}-option-${item.id}`}
            >
              <Text style={[styles.pickerItemText, isSelected && styles.pickerItemTextSelected]}>
                {isSelected && <Text testID={`${testIDPrefix}-option-${item.id}-selected-mark`}>✓ </Text>}
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </>
  );
}
