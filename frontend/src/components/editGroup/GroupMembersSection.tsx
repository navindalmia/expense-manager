/** Current members (read only) and the button that opens AddMemberModal. */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { Group } from '../../services/groupService';
import { getEditGroupStrings } from '../../i18n/editGroupStrings';
import { styles } from '../EditGroupModal.styles';

interface GroupMembersSectionProps {
  group: Group | null;
  disabled: boolean;
  onManageMembers: () => void;
}

export default function GroupMembersSection({ group, disabled, onManageMembers }: GroupMembersSectionProps) {
  const strings = getEditGroupStrings();

  return (
    <>
      <Text style={styles.sectionLabel}>
        {strings.membersHeading(group?.members?.length)}
      </Text>

      {/* Current Members List */}
      {group && group.members && group.members.length > 0 && (
        <View style={styles.membersList}>
          {group.members.map((member) => (
            <View key={member.id} style={styles.memberItem}>
              <View style={styles.memberInfo}>
                <Text style={styles.memberName}>{member.name}</Text>
                <Text style={styles.memberEmail}>{member.email}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.helpText}>
        {strings.inviteHelp}
      </Text>

      {/* Manage Members Button - Prominent */}
      <TouchableOpacity
        style={[styles.button, styles.manageButton]}
        onPress={onManageMembers}
        disabled={disabled}
        testID="edit-group-manage-members-button"
      >
        <Text style={[styles.buttonText, styles.saveButtonText]}>
          {strings.manageMembers}
        </Text>
      </TouchableOpacity>
    </>
  );
}
