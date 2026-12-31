/** Members list with its own bounded scroll and a Remove action per row. */
import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { Group } from '../../services/groupService';
import { getAddMemberStrings } from '../../i18n/addMemberStrings';
import { styles } from '../AddMemberModal.styles';

interface MemberListProps {
  members: NonNullable<Group['members']>;
  loading: boolean;
  onRemove: (memberId: number, memberName: string) => void;
}

export default function MemberList({ members, loading, onRemove }: MemberListProps) {
  const strings = getAddMemberStrings();

  return (
    <View style={styles.membersList}>
      <Text style={styles.membersTitle}>
        {strings.membersTitle(members.length)}
      </Text>
      <ScrollView
        style={styles.membersScroll}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        testID="add-member-members-scroll"
      >
        {members.map((member) => (
          <View key={member.id} style={styles.memberItem}>
            <View style={styles.memberInfo}>
              <Text style={styles.memberName}>{member.name}</Text>
              <Text style={styles.memberEmail}>{member.email}</Text>
            </View>
            <TouchableOpacity
              onPress={() => onRemove(member.id, member.name)}
              disabled={loading}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
              }}
              testID={`add-member-remove-button-${member.id}`}
            >
              <Text style={{ color: '#dc3545', fontSize: 12, fontWeight: '600' }}>
                {strings.remove}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
