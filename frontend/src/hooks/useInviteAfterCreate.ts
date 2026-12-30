/** The "invite members" step shown after a group is created, then a success alert and go back. */
import { useCallback, useState } from 'react';
import { getCreateGroupStrings } from '../i18n/createGroupStrings';
import type { Group } from '../services/groupService';
import { alertThenContinue } from '../utils/crossPlatformAlert';

interface InviteAfterCreate {
  createdGroup: Group | null;
  showMemberModal: boolean;
  openFor: (group: Group) => void;
  handleMemberAdded: () => void;
  handleCloseMemberModal: () => void;
}

export function useInviteAfterCreate(navigation: { goBack: () => void }): InviteAfterCreate {
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [createdGroup, setCreatedGroup] = useState<Group | null>(null);

  const openFor = useCallback((group: Group) => {
    setCreatedGroup(group);
    setShowMemberModal(true);
  }, []);

  const finish = useCallback((message: string) => {
    setShowMemberModal(false);
    setCreatedGroup(null);
    alertThenContinue(getCreateGroupStrings().successTitle, message, () => navigation.goBack());
  }, [navigation]);

  return {
    createdGroup,
    showMemberModal,
    openFor,
    handleMemberAdded: useCallback(() => finish(getCreateGroupStrings().createdAndInvited), [finish]),
    handleCloseMemberModal: useCallback(() => finish(getCreateGroupStrings().created), [finish]),
  };
}
