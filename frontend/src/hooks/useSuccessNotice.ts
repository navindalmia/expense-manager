/**
 * Holds the "member added" success banner and notifies the parent after a short delay,
 * so the confirmation is visible instead of the modal disappearing instantly.
 */
import { useRef, useState, type MutableRefObject } from 'react';
import type { Group } from '../services/groupService';

export const SUCCESS_NOTICE_MS = 1500;

interface SuccessNotice {
  success: boolean;
  setSuccess: (success: boolean) => void;
  pendingResultRef: MutableRefObject<Group | null>;
  cancelTimer: () => void;
  schedule: (result: Group, onElapsed: () => void, notify: (group: Group) => void) => void;
}

export function useSuccessNotice(): SuccessNotice {
  const [success, setSuccess] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingResultRef = useRef<Group | null>(null);

  const cancelTimer = (): void => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const schedule = (result: Group, onElapsed: () => void, notify: (group: Group) => void): void => {
    setSuccess(true);
    pendingResultRef.current = result;
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      const pending = pendingResultRef.current;
      pendingResultRef.current = null;
      onElapsed();
      setSuccess(false);
      if (pending) notify(pending);
    }, SUCCESS_NOTICE_MS);
  };

  return { success, setSuccess, pendingResultRef, cancelTimer, schedule };
}
