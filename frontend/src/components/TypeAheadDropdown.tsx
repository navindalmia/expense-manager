/**
 * Type-Ahead Dropdown
 *
 * Shared "Add new + type-ahead" dropdown component (R7) replacing the
 * inline Modal-picker pattern for Theme/Category/Label selection.
 * Platform-agnostic: works identically for Theme on the group screen and
 * Category/Label on the expense screen (U8/U9 both consume this).
 *
 * First row is always "Add new" (opens an inline text input to
 * create-then-select), followed by the filtered existing-items list,
 * narrowing as the user types.
 */

import React, { useState } from 'react';
import {
  View,
  Modal,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardInsetView } from '../hooks/useKeyboardInset';
import { useCreateItem } from '../hooks/useCreateItem';
import CreateItemForm from './CreateItemForm';
import TypeAheadOptions from './TypeAheadOptions';
import { getCommonStrings } from '../i18n/commonStrings';
const text = getCommonStrings();

export interface TypeAheadItem {
  id: number;
  name: string;
}

interface TypeAheadDropdownProps {
  visible: boolean;
  title: string;
  items: TypeAheadItem[];
  onSelect: (item: TypeAheadItem) => void;
  onCreateNew: (name: string) => Promise<TypeAheadItem>;
  onClose: () => void;
  placeholder?: string;
  testIDPrefix?: string;
  /** id of the currently-selected item, if any -- highlights that row. */
  selectedId?: number | null;
}

const styles = StyleSheet.create({
  pickerModal: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'flex-end' },
  keyboardAvoider: { flex: 1, justifyContent: 'flex-end' },
  insetFill: { flex: 1, justifyContent: 'flex-end' },
  pickerContent: { backgroundColor: '#fff', borderTopLeftRadius: 12, borderTopRightRadius: 12, paddingTop: 12, paddingBottom: 20, maxHeight: '80%' },
  pickerHeader: { paddingHorizontal: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#e0e0e0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickerTitle: { fontSize: 16, fontWeight: '700', color: '#000' },
  doneText: { fontSize: 14, color: '#0066cc', fontWeight: '600' },
});

/**
 * @param visible - Whether the modal is shown
 * @param title - Modal header title (e.g. "Select Category")
 * @param items - Existing items to filter/select from
 * @param onSelect - Called with the selected item
 * @param onCreateNew - Called with the typed name when "Add new" is submitted; must resolve to the created item
 * @param onClose - Called when the modal is dismissed
 * @param placeholder - Filter input placeholder text
 * @param testIDPrefix - Prefix for testIDs, e.g. "expense-category" -> "expense-category-add-new-button"
 */
export default function TypeAheadDropdown({
  visible,
  title,
  items,
  onSelect,
  onCreateNew,
  onClose,
  placeholder = 'Search...',
  testIDPrefix = 'typeahead',
  selectedId = null,
}: TypeAheadDropdownProps) {
  const [filterText, setFilterText] = useState('');
  const create = useCreateItem(onCreateNew, selectAndClose);

  function resetAndClose() {
    setFilterText('');
    create.cancelCreate();
    onClose();
  }

  function selectAndClose(item: TypeAheadItem) {
    onSelect(item);
    resetAndClose();
  }

  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={resetAndClose}>
      <SafeAreaView style={styles.pickerModal}>
        <KeyboardAvoidingView
          style={styles.keyboardAvoider}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          testID={`${testIDPrefix}-keyboard-avoiding-view`}
        >
          <KeyboardInsetView style={styles.insetFill}>
          <View style={styles.pickerContent}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{title}</Text>
              <TouchableOpacity onPress={resetAndClose} testID={`${testIDPrefix}-modal-close-button`}>
                <Text style={styles.doneText}>{text.done}</Text>
              </TouchableOpacity>
            </View>

            {create.creating ? (
              <CreateItemForm
                name={create.newName}
                submitting={create.submitting}
                error={create.createError}
                onChangeName={create.changeName}
                onBack={create.cancelCreate}
                onSubmit={create.submitCreate}
                testIDPrefix={testIDPrefix}
              />
            ) : (
              <TypeAheadOptions
                items={items}
                filterText={filterText}
                onChangeFilter={setFilterText}
                onAddNew={create.startCreate}
                onPick={selectAndClose}
                placeholder={placeholder}
                testIDPrefix={testIDPrefix}
                selectedId={selectedId}
              />
            )}
          </View>
          </KeyboardInsetView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
