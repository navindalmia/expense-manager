/** Home's Edit Group modal: which group is open, and how its outcomes update the list. */
import { useState, useCallback, type Dispatch, type SetStateAction } from 'react';
import { mergeUpdatedGroup } from '../utils/mergeUpdatedGroup';
import { logger } from '../utils/logger';
import type { Group } from '../services/groupService';

export function useEditGroupModal(
  setGroups: Dispatch<SetStateAction<Group[]>>,
  loadGroups: (options?: { silent?: boolean }) => Promise<void>,
) {
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [selectedGroupForEdit, setSelectedGroupForEdit] = useState<Group | null>(null);

  const openEdit = useCallback((group: Group) => {
    setSelectedGroupForEdit(group);
    setEditModalVisible(true);
  }, []);

  /**
   * Handle group edit success - update list and close modal
   * This uses optimistic update: immediately update state with the response from API
   */
  const handleEditSuccess = useCallback((updatedGroup: Group) => {
    // Immediately update the group in the list with the fresh data from API
    // This creates a NEW array reference which triggers FlatList re-render
    // Merge (not replace): the PATCH response lacks totalAmount/userPersonalTotal
    setGroups((prevGroups) => mergeUpdatedGroup(prevGroups, updatedGroup));
    
    // Close modal after state update
    setEditModalVisible(false);
    setSelectedGroupForEdit(null);
    
    logger.info('Group updated in list', {
      groupId: updatedGroup.id,
      name: updatedGroup.name,
    });

    // Then reconcile with the server (counts, totals); the merge above is only the instant update
    loadGroups({ silent: true });
  }, [loadGroups]);

  /**
   * Edit Group modal closed without a success callback (e.g. closed during the
   * Add Member success window): members may still have changed, so refetch.
   */
  const handleEditClose = useCallback(() => {
    setEditModalVisible(false);
    setSelectedGroupForEdit(null);
    loadGroups({ silent: true });
  }, [loadGroups]);

  /**
   * Handle group deletion - remove from list and close modal
   */
  const handleGroupDeleted = useCallback((deletedGroupId: number) => {
    setGroups((prevGroups) => prevGroups.filter((g) => g.id !== deletedGroupId));

    setEditModalVisible(false);
    setSelectedGroupForEdit(null);

    logger.info('Group removed from list after deletion', {
      groupId: deletedGroupId,
    });
  }, []);

  return { editModalVisible, selectedGroupForEdit, openEdit, handleEditSuccess, handleEditClose, handleGroupDeleted };
}
