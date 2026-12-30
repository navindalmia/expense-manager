/** Name, description, currency and theme fields of the Edit Group modal. */
import React from 'react';
import { Text, TextInput } from 'react-native';
import CurrencyPicker from '../CurrencyPicker';
import ThemeField from '../theme/ThemeField';
import type { useGroupEditForm } from '../../hooks/useGroupEditForm';
import type { ThemeSelection } from '../../hooks/useThemes';
import { getEditGroupStrings } from '../../i18n/editGroupStrings';
import { styles } from '../EditGroupModal.styles';

interface GroupSettingsFieldsProps {
  form: ReturnType<typeof useGroupEditForm>;
  themeSelection: ThemeSelection;
  fallbackThemeName?: string;
}

export default function GroupSettingsFields({ form, themeSelection, fallbackThemeName }: GroupSettingsFieldsProps) {
  const strings = getEditGroupStrings();
  const { name, setName, description, setDescription, currency, setCurrency, errors, loading } = form;

  return (
    <>
      <Text style={styles.sectionLabel}>{strings.settingsHeading}</Text>

      {/* Name */}
      <Text style={styles.label}>{strings.nameLabel}</Text>
      <TextInput
        style={styles.input}
        placeholder={strings.namePlaceholder}
        value={name}
        onChangeText={setName}
        maxLength={100}
        editable={!loading}
        testID="edit-group-name-input"
      />
      {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}

      {/* Description */}
      <Text style={styles.label}>{strings.descriptionLabel}</Text>
      <TextInput
        style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
        placeholder={strings.descriptionPlaceholder}
        value={description}
        onChangeText={setDescription}
        maxLength={500}
        multiline
        numberOfLines={4}
        editable={!loading}
        testID="edit-group-description-input"
      />
      {errors.description && (
        <Text style={styles.errorText}>{errors.description}</Text>
      )}

      {/* Currency */}
      <Text style={styles.label}>{strings.currencyLabel}</Text>
      <CurrencyPicker
        value={currency}
        onChange={setCurrency}
        disabled={loading}
        testIDPrefix="edit-group-currency-option-"
      />

      {/* Theme */}
      <ThemeField
        selection={themeSelection}
        disabled={loading}
        testIDPrefix="edit-group-theme"
        labelStyle={styles.label}
        inputStyle={styles.input}
        fallbackName={fallbackThemeName}
      />
    </>
  );
}
