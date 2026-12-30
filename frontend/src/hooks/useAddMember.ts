/** Add-by-email form state and submit for AddMemberModal. */
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { addMemberByEmail, type Group } from '../services/groupService';
import { getAddMemberStrings } from '../i18n/addMemberStrings';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';
import { useSuccessNotice } from './useSuccessNotice';

interface UseAddMemberArgs {
  visible: boolean;
  group: Group | null;
  onMemberAdded: (updatedGroup: Group) => void;
  setLoading: (loading: boolean) => void;
  lastActionFinishedAtRef: MutableRefObject<number>;
}

interface AddMember {
  email: string;
  error: string;
  success: boolean;
  pendingResultRef: MutableRefObject<Group | null>;
  changeEmail: (text: string) => void;
  resetLocalState: () => void;
  handleAddMember: () => Promise<void>;
}

export function useAddMember(args: UseAddMemberArgs): AddMember {
  const { visible, group, onMemberAdded, setLoading, lastActionFinishedAtRef } = args;
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const notice = useSuccessNotice();
  const visibleRef = useRef(visible);

  // Clear any pending success timer if the modal unmounts or is closed early,
  // so onMemberAdded can't fire a second time after the user has navigated away
  useEffect(() => {
    return () => {
      visibleRef.current = false;
      notice.cancelTimer();
    };
  }, []);

  // Reset the modal's own state (timer, success banner, form) so a reopen starts
  // clean. Never notifies the parent: only the success timer does that.
  const resetLocalState = (): void => {
    notice.cancelTimer();
    notice.pendingResultRef.current = null;
    notice.setSuccess(false);
    setEmail('');
    setError('');
  };

  // The modal stays mounted inside an always-mounted EditGroupModal, so reset
  // guard state and pending timers whenever it is hidden. The share in-flight guard is
  // left to its own finally while an openURL is pending.
  useEffect(() => {
    visibleRef.current = visible;
    if (visible) return;
    lastActionFinishedAtRef.current = 0;
    resetLocalState();
  }, [visible]);

  const changeEmail = (text: string): void => {
    setEmail(text);
    if (error) setError(''); // Clear error when user types
  };

  const handleAddMember = async (): Promise<void> => {
    const strings = getAddMemberStrings();
    if (!email.trim()) return setError(strings.emailRequired);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(strings.emailInvalid);
    if (!group) return;

    setLoading(true);
    setError('');
    try {
      const result = await addMemberByEmail(group.id, email.trim());
      logger.info('Member added successfully', { groupId: group.id, memberEmail: email });
      // Hidden/unmounted while the add was in flight: no success UI, timer or parent call.
      if (!visibleRef.current) return;
      notice.schedule(result.data, () => setEmail(''), onMemberAdded);
    } catch (err) {
      setError(getErrorMessage(err));
      logger.error('Failed to add member', err);
    } finally {
      lastActionFinishedAtRef.current = Date.now();
      setLoading(false);
    }
  };

  return {
    email,
    error,
    success: notice.success,
    pendingResultRef: notice.pendingResultRef,
    changeEmail,
    resetLocalState,
    handleAddMember,
  };
}
