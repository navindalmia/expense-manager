/**
 * Edit Group Modal
 * 
 * Modal for editing group name, description, and currency
 * Shows existing values and allows updates
 */

import React, { useState } from 'react';
import { View, Modal, Text, ScrollView } from 'react-native';
import type { Group } from '../services/groupService';
import { KeyboardInsetView } from '../hooks/useKeyboardInset';
import { useThemes } from '../hooks/useThemes';
import { useGroupEditForm } from '../hooks/useGroupEditForm';
import { useDeleteGroup } from '../hooks/useDeleteGroup';
import { getEditGroupStrings } from '../i18n/editGroupStrings';
import AddMemberModal from './AddMemberModal';
import ThemeDropdown from './theme/ThemeDropdown';
import GroupSettingsFields from './editGroup/GroupSettingsFields';
import GroupMembersSection from './editGroup/GroupMembersSection';
import DeleteGroupButton from './editGroup/DeleteGroupButton';
import EditGroupActions from './editGroup/EditGroupActions';
import { styles } from './EditGroupModal.styles';

interface EditGroupModalProps {
  visible: boolean;
  group: Group | null;
  onClose: () => void;
  onSuccess: (updatedGroup: Group) => void;
  onDeleted?: (deletedGroupId: number) => void;
  /** Signed-in user's id; only the group creator may delete. Undefined disables Delete. */
  currentUserId?: number;
}

export default function EditGroupModal({
  visible,
  group,
  onClose,
  onSuccess,
  onDeleted,
  currentUserId,
}: EditGroupModalProps) {
  const [showMemberModal, setShowMemberModal] = useState(false);
  // Themes are re-fetched each time the modal opens: HomeScreen keeps it mounted
  // (hidden), so a mount-only fetch misses themes created since.
  const themeSelection = useThemes(visible);
  const { themeId, setThemeId } = themeSelection;
  const form = useGroupEditForm({ visible, group, themeId, setThemeId, onSuccess, onClose });
  const removal = useDeleteGroup({ group, currentUserId, onDeleted, onClose });
  const isDeleteDisabled =
    form.loading || removal.deleting || removal.confirmingDelete || !removal.canDelete;

  return (
    <Modal
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={visible}
      onRequestClose={onClose}
    >
      <KeyboardInsetView style={styles.centeredView}>
        <View style={styles.modalView}>
          <Text style={styles.modalTitle}>{getEditGroupStrings().title}</Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 20 }}
          >
            <GroupSettingsFields form={form} themeSelection={themeSelection} fallbackThemeName={group?.theme?.name} />

            <View style={styles.sectionDivider} />

            <GroupMembersSection group={group} disabled={form.loading} onManageMembers={() => setShowMemberModal(true)} />

            <View style={styles.sectionDivider} />

            <DeleteGroupButton
              disabled={isDeleteDisabled}
              deleting={removal.deleting}
              canDelete={removal.canDelete}
              onPress={removal.handleDelete}
            />
          </ScrollView>

          {/* Buttons - Fixed at Bottom */}
          <EditGroupActions loading={form.loading} onCancel={onClose} onSave={form.handleSave} />
        </View>
      </KeyboardInsetView>

      {/* Add Member Modal: new members reach the parent through onSuccess */}
      <AddMemberModal
        visible={showMemberModal}
        group={group}
        onClose={() => setShowMemberModal(false)}
        onMemberAdded={onSuccess}
      />

      <ThemeDropdown selection={themeSelection} testIDPrefix="edit-group-theme" />
    </Modal>
  );
}
