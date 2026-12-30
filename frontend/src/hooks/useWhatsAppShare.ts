/** WhatsApp invite share, guarded against stray second taps (issue #144). */
import { useRef, type MutableRefObject } from 'react';
import { Alert, Linking } from 'react-native';
import type { Group } from '../services/groupService';
import { getAddMemberStrings } from '../i18n/addMemberStrings';
import { logger } from '../utils/logger';

// Ignore a Share press this soon after an Add press finished (stray second tap, issue #144).
export const SHARE_AFTER_ADD_GUARD_MS = 600;

interface UseWhatsAppShareArgs {
  group: Group | null;
  loading: boolean;
  lastActionFinishedAtRef: MutableRefObject<number>;
}

async function openWhatsApp(group: Group): Promise<void> {
  const strings = getAddMemberStrings();
  const text = encodeURIComponent(strings.inviteMessage(group.name));
  // No canOpenURL gate: it returns false on Android 11+ without a <queries> entry even when installed.
  for (const url of [`whatsapp://send?text=${text}`, `https://wa.me/?text=${text}`]) {
    try {
      await Linking.openURL(url);
      logger.info('WhatsApp share opened', { groupId: group.id });
      return;
    } catch (err) {
      logger.warn('WhatsApp share attempt failed', { url: url.split('?')[0], err });
    }
  }
  Alert.alert(strings.shareFailedTitle, strings.shareFailedBody);
}

export function useWhatsAppShare(args: UseWhatsAppShareArgs): () => Promise<void> {
  const { group, loading, lastActionFinishedAtRef } = args;
  const shareInFlightRef = useRef(false);

  return async (): Promise<void> => {
    // Guard against a stray tap that was meant for Add (issue #144)
    if (shareInFlightRef.current) return;
    if (loading || Date.now() - lastActionFinishedAtRef.current < SHARE_AFTER_ADD_GUARD_MS) return;
    if (!group) {
      const strings = getAddMemberStrings();
      Alert.alert(strings.errorTitle, strings.noGroupSelected);
      return;
    }
    shareInFlightRef.current = true;
    try {
      await openWhatsApp(group);
    } finally {
      shareInFlightRef.current = false;
    }
  };
}
