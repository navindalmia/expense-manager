/** One group on Home: tap to open its expenses, or edit the group. */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { getHomeStrings } from '../../i18n/homeStrings';
import { styles } from '../../screens/HomeScreen.styles';
import type { Group } from '../../services/groupService';

interface GroupCardProps {
  group: Group;
  onOpen: (group: Group) => void;
  onEdit: (group: Group) => void;
}

const formatGroupDate = (createdAt: string): string => {
  return new Date(createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
  });
};

/** The tappable body of the card: name, counts, description, date and totals. */
function GroupSummary({ group }: { group: Group }) {
  const strings = getHomeStrings();
  // Defensive checks for _count field
  const expenseCount = group._count?.expenses ?? 0;
  const memberCount = group._count?.members ?? 0;

  return (
    <>
      <View style={styles.groupHeader}>
        <View style={styles.groupInfo}>
          <Text 
            style={styles.groupName}
            numberOfLines={1}
            testID={`group-name-${group.id}`}
          >
            {group.name}
          </Text>
          <Text style={styles.groupMeta}>
            {strings.groupMeta(expenseCount, memberCount)}
          </Text>
        </View>
        <Text style={styles.groupCurrency}>{group.currency?.code ?? 'USD'}</Text>
      </View>

      {group.description && (
        <Text 
          style={styles.groupDescription}
          numberOfLines={2}
          testID={`group-description-${group.id}`}
        >
          {group.description}
        </Text>
      )}

      <View style={styles.groupFooter}>
        <Text style={styles.groupDate}>{formatGroupDate(group.createdAt)}</Text>
        <View>
          <Text style={styles.groupTotal}>
            {(group.totalAmount ?? 0).toFixed(2)} {group.currency?.code ?? 'USD'}
          </Text>
          <Text style={{ fontSize: 11, color: '#0066cc', textAlign: 'right' }}>
            {strings.yourShare((group.userPersonalTotal ?? 0).toFixed(2))}
          </Text>
        </View>
      </View>
    </>
  );
}

export default function GroupCard({ group, onOpen, onEdit }: GroupCardProps) {
  const strings = getHomeStrings();

  return (
    <View
      style={styles.groupCard}
      testID={`group-item-${group.id}`}
    >
      <TouchableOpacity
        onPress={() => onOpen(group)}
        accessible={true}
        accessibilityLabel={strings.groupA11y(group.name, group._count?.expenses ?? 0)}
        accessibilityRole="button"
        testID={`group-card-${group.id}`}
      >
        <GroupSummary group={group} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.editButton}
        onPress={() => onEdit(group)}
        testID={`edit-group-button-${group.id}`}
      >
        <Text style={styles.editButtonText}>
          {strings.editGroup}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
