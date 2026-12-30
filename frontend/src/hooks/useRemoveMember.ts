/** Confirm-then-remove a group member. */
import type { MutableRefObject } from 'react';
import { Alert } from 'react-native';
import { removeMemberFromGroup, type Group } from '../services/groupService';
import { getAddMemberStrings } from '../i18n/addMemberStrings';
import { confirmThenProceed } from '../utils/crossPlatformAlert';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';

interface UseRemoveMemberArgs {
  group: Group | null;
  onMemberAdded: (updatedGroup: Group) => void;
  setLoading: (loading: boolean) => void;
  lastActionFinishedAtRef: MutableRefObject<number>;
  pendingResultRef: MutableRefObject<Group | null>;
}

export function useRemoveMember(args: UseRemoveMemberArgs): (memberId: number, memberName: string) => void {
  const { group, onMemberAdded, setLoading, lastActionFinishedAtRef, pendingResultRef } = args;

  return (memberId: number, memberName: string): void => {
    if (!group) return;
    const strings = getAddMemberStrings();

    confirmThenProceed(strings.removeTitle, strings.removeConfirm(memberName), strings.remove, async () => {
      setLoading(true);
      try {
        const updatedGroup = await removeMemberFromGroup(group.id, memberId);
        // A stale pre-removal group must not be delivered by a pending success timer
        pendingResultRef.current = null;
        onMemberAdded(updatedGroup);
        logger.info('Member removed successfully', { groupId: group.id, memberId });
      } catch (err) {
        Alert.alert(strings.errorTitle, strings.removeFailed(getErrorMessage(err)));
        logger.error('Failed to remove member', err);
      } finally {
        lastActionFinishedAtRef.current = Date.now();
        setLoading(false);
      }
    });
  };
}
