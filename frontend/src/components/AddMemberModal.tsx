/**
 * Add Member Modal
 * 
 * Modal for adding members to a group by email
 * Shows member list and allows adding new members
 */

import React, { useRef, useState } from 'react';
import { View, Modal, Text, TouchableOpacity } from 'react-native';
import type { Group } from '../services/groupService';
import { getAddMemberStrings } from '../i18n/addMemberStrings';

import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardInsetView } from '../hooks/useKeyboardInset';
import { useAddMember } from '../hooks/useAddMember';
import { useRemoveMember } from '../hooks/useRemoveMember';
import { useWhatsAppShare } from '../hooks/useWhatsAppShare';
import AddMemberForm from './addMember/AddMemberForm';
import MemberList from './addMember/MemberList';
import { styles } from './AddMemberModal.styles';

export { SHARE_AFTER_ADD_GUARD_MS } from '../hooks/useWhatsAppShare';

interface AddMemberModalProps {
  visible: boolean;
  group: Group | null;
  onClose: () => void;
  onMemberAdded: (updatedGroup: Group) => void;
}

export default function AddMemberModal({
  visible,
  group,
  onClose,
  onMemberAdded,
}: AddMemberModalProps) {
  const [loading, setLoading] = useState(false);
  const lastActionFinishedAtRef = useRef(0);
  const strings = getAddMemberStrings();
  const shared = { group, onMemberAdded, setLoading, lastActionFinishedAtRef };
  const form = useAddMember({ visible, ...shared });
  const handleRemoveMember = useRemoveMember({ ...shared, pendingResultRef: form.pendingResultRef });
  const handleShareViaWhatsApp = useWhatsAppShare({ group, loading, lastActionFinishedAtRef });

  const handleClose = (): void => {
    form.resetLocalState();
    onClose();
  };

  return (
    <Modal
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={visible}
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.safeArea}>
      <KeyboardInsetView style={styles.centeredView}>
        <View style={styles.modalView}>
          <Text style={styles.modalTitle}>{strings.title}</Text>
          <Text style={styles.subtitle}>{strings.subtitle(group?.name)}</Text>

          {/* Fixed section: email input + Add never scroll */}
          <AddMemberForm
            email={form.email}
            error={form.error}
            success={form.success}
            loading={loading}
            onChangeEmail={form.changeEmail}
            onAdd={form.handleAddMember}
          />

          {/* Members list scrolls on its own, bounded */}
          {group && group.members && group.members.length > 0 && (
            <MemberList members={group.members} loading={loading} onRemove={handleRemoveMember} />
          )}

          {/* Fixed footer, clearly separated from Add */}
          <View style={styles.footer} testID="add-member-footer">
            <TouchableOpacity
              style={[styles.shareButton, loading && { opacity: 0.5 }]}
              onPress={handleShareViaWhatsApp}
              disabled={loading}
              testID="add-member-whatsapp-share-button"
            >
              <Text style={styles.shareButtonText}>📱 {strings.shareViaWhatsApp}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={handleClose}
              testID="add-member-close-button"
            >
              <Text style={styles.closeButtonText}>{strings.close}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardInsetView>
      </SafeAreaView>
    </Modal>
  );
}
