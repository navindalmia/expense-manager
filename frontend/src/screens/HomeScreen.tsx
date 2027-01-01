/**
 * Home Screen
 * 
 * Displays all expense groups (lists/trips/months).
 * Allows creation of new groups and navigation to existing ones.
 * Shows loading, error, and empty states.
 */

import React, { useCallback, memo } from 'react';
import {
  Text,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import StagingBanner from '../components/StagingBanner';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import EditGroupModal from '../components/EditGroupModal';
import HomeHeader from '../components/home/HomeHeader';
import GroupCard from '../components/home/GroupCard';
import GroupsEmptyState from '../components/home/GroupsEmptyState';
import { useGroups } from '../hooks/useGroups';
import { useEditGroupModal } from '../hooks/useEditGroupModal';
import { useHomeHeaderMenu } from '../hooks/useHomeHeaderMenu';
import { pullToRefresh } from '../components/pullToRefresh';
import { useAuth } from '../context/AuthContext';
import { styles } from './HomeScreen.styles';
import type { Group } from '../services/groupService';
import { getHomeStrings } from '../i18n/homeStrings';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

/**
 * Home Screen showing all groups/lists
 */
function HomeScreen({ navigation }: Props) {
  const { logout, user } = useAuth();

  useHomeHeaderMenu(navigation, logout);

  const { groups, setGroups, loading, refreshing, error, loadGroups, handleRefresh } = useGroups(logout);
  const { editModalVisible, selectedGroupForEdit, openEdit, handleEditSuccess, handleEditClose, handleGroupDeleted } =
    useEditGroupModal(setGroups, loadGroups);

  const openGroup = useCallback(
    (item: Group) => {
      navigation.navigate('ExpenseList', { groupId: item.id, groupName: item.name, groupCurrencyCode: item.currency?.code ?? 'USD' });
    },
    [navigation]
  );

  const renderGroupItem = useCallback(
    ({ item }: { item: Group }) => <GroupCard group={item} onOpen={openGroup} onEdit={openEdit} />,
    [openGroup, openEdit]
  );

  const renderEmptyState = useCallback(
    () => <GroupsEmptyState onCreateGroup={() => navigation.navigate('CreateGroup')} />,
    [navigation]
  );

  if (loading) {
    return <LoadingState message="Loading groups..." />;
  }

  if (error) {
    return <ErrorState error={error} onRetry={handleRefresh} />;
  }

  return (
    <SafeAreaView
      style={styles.container}
      testID="home-screen"
    >
      <StagingBanner />
      <HomeHeader onCreateGroup={() => navigation.navigate('CreateGroup')} />

      {groups.length > 0 && (
        <Text style={styles.sectionTitle}>{getHomeStrings().sectionTitle}</Text>
      )}

      <FlatList
        data={groups}
        extraData={groups}
        renderItem={renderGroupItem}
        keyExtractor={(item) => item.id.toString()}
        ListEmptyComponent={renderEmptyState}
        refreshControl={pullToRefresh(refreshing, handleRefresh)}
        contentContainerStyle={styles.listContent}
        testID="groups-flat-list"
        maxToRenderPerBatch={5}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        removeClippedSubviews={true}
      />

      {/* Edit Group Modal */}
      <EditGroupModal
        visible={editModalVisible}
        group={selectedGroupForEdit}
        onClose={handleEditClose}
        onSuccess={handleEditSuccess}
        onDeleted={handleGroupDeleted}
        currentUserId={user?.id}
      />
    </SafeAreaView>
  );
}

export default memo(HomeScreen);
