/** Fixed section of AddMemberModal: email input, Add button and result banners. */
import React from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { getAddMemberStrings } from '../../i18n/addMemberStrings';
import { styles } from '../AddMemberModal.styles';

interface AddMemberFormProps {
  email: string;
  error: string;
  success: boolean;
  loading: boolean;
  onChangeEmail: (text: string) => void;
  onAdd: () => void;
}

interface BannerProps {
  background: string;
  accent: string;
  color: string;
  children: React.ReactNode;
}

function Banner({ background, accent, color, children }: BannerProps) {
  return (
    <View style={{
      backgroundColor: background,
      padding: 10,
      borderRadius: 6,
      marginBottom: 12,
      borderLeftWidth: 4,
      borderLeftColor: accent
    }}>
      <Text style={{ color, fontWeight: '600', fontSize: 13 }}>
        {children}
      </Text>
    </View>
  );
}

export default function AddMemberForm({ email, error, success, loading, onChangeEmail, onAdd }: AddMemberFormProps) {
  const strings = getAddMemberStrings();

  return (
    <View testID="add-member-input-section">
      {/* Email Input */}
      <Text style={styles.label}>{strings.emailLabel}</Text>
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder={strings.emailPlaceholder}
          value={email}
          onChangeText={onChangeEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          editable={!loading && !success}
          testID="add-member-email-input"
        />
        <TouchableOpacity
          style={styles.addButton}
          onPress={onAdd}
          disabled={loading || success || !email.trim()}
          testID="add-member-add-button"
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.addButtonText}>{strings.add}</Text>
          )}
        </TouchableOpacity>
      </View>

      {success && (
        <Banner background="#d4edda" accent="#28a745" color="#155724">
          ✓ {strings.addSuccess}
        </Banner>
      )}

      {error && (
        <Banner background="#f8d7da" accent="#f5222d" color="#721c24">
          ✕ {error}
        </Banner>
      )}
    </View>
  );
}
