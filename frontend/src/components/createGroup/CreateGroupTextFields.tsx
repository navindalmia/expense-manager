/** Name and description cards of the Create Group screen. */
import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { getCreateGroupStrings } from '../../i18n/createGroupStrings';
import type { useCreateGroup } from '../../hooks/useCreateGroup';
import { styles } from '../../screens/CreateGroupScreen.styles';

interface CreateGroupTextFieldsProps {
  form: ReturnType<typeof useCreateGroup>;
}

export default function CreateGroupTextFields({ form }: CreateGroupTextFieldsProps) {
  const strings = getCreateGroupStrings();
  const { name, setName, description, setDescription, errors, loading } = form;

  return (
    <>
      {/* Group Name */}
      <View style={styles.formSection}>
        <Text style={styles.label}>
          {strings.nameLabel} <Text style={styles.required}>*</Text>
        </Text>
        <TextInput
          style={styles.input}
          placeholder={strings.namePlaceholder}
          value={name}
          onChangeText={setName}
          maxLength={100}
          testID="group-name-input"
          accessibilityLabel={strings.nameAccessibility}
          editable={!loading}
        />
        {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
      </View>

      {/* Description */}
      <View style={styles.formSection}>
        <Text style={styles.label}>{strings.descriptionLabel}</Text>
        <TextInput
          style={[styles.input, styles.descriptionInput]}
          placeholder={strings.descriptionPlaceholder}
          value={description}
          onChangeText={setDescription}
          maxLength={500}
          multiline
          numberOfLines={4}
          testID="group-description-input"
          accessibilityLabel={strings.descriptionAccessibility}
          editable={!loading}
        />
        <Text style={{ fontSize: 12, color: '#999', textAlign: 'right' }}>
          {description.length}/500
        </Text>
        {errors.description && (
          <Text style={styles.errorText}>{errors.description}</Text>
        )}
      </View>
    </>
  );
}
