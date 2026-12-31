/** Creator-only, confirm-then-delete behaviour of the Edit Group modal. */
import { useState } from 'react';
import { deleteGroup, type Group } from '../services/groupService';
import { getGroupFormStrings } from '../i18n/groupFormStrings';
import { getScreenStrings } from '../i18n/screenStrings';
import { alertThenContinue, confirmThenProceed } from '../utils/crossPlatformAlert';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';

interface UseDeleteGroupArgs {
  group: Group | null;
  currentUserId?: number;
  onDeleted?: (deletedGroupId: number) => void;
  onClose: () => void;
}

interface DeleteGroup {
  canDelete: boolean;
  deleting: boolean;
  confirmingDelete: boolean;
  handleDelete: () => void;
}

export function useDeleteGroup({ group, currentUserId, onDeleted, onClose }: UseDeleteGroupArgs): DeleteGroup {
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Fail closed: unknown user or missing creator info keeps Delete disabled.
  const canDelete =
    currentUserId !== undefined && group?.createdBy?.id === currentUserId;

  const runDelete = async (groupId: number): Promise<void> => {
    setConfirmingDelete(false);
    setDeleting(true);
    try {
      await deleteGroup(groupId);
      logger.info('Group deleted successfully', { groupId });
      onDeleted?.(groupId);
      onClose();
    } catch (error) {
      // Alert.alert is a silent no-op on web: use the cross-platform wrapper so a
      // failed delete is visible there too.
      alertThenContinue(getGroupFormStrings().errorTitle, getErrorMessage(error), () => {});
      logger.error('Failed to delete group', error, { groupId });
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = (): void => {
    if (!group || !canDelete) {
      return;
    }

    const strings = getScreenStrings();
    const message = strings.deleteMessage(group.name, group._count?.expenses ?? 0);

    setConfirmingDelete(true);
    confirmThenProceed(
      strings.deleteGroup,
      message,
      strings.deleteConfirm,
      () => runDelete(group.id),
      () => setConfirmingDelete(false)
    );
  };

  return { canDelete, deleting, confirmingDelete, handleDelete };
}
