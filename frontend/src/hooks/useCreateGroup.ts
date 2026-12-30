/** Create Group form state, the cancellable create request and the Cancel action. */
import { useState, useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { Alert } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { http } from '../api/http';
import { getGroupFormStrings } from '../i18n/groupFormStrings';
import type { Group } from '../services/groupService';
import type { RootStackParamList } from '../types/navigation';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';
import { validateGroupForm } from '../utils/validateGroupForm';

interface UseCreateGroupArgs {
  navigation: NativeStackNavigationProp<RootStackParamList, 'CreateGroup'>;
  themeId: number | null;
  onCreated: (group: Group) => void;
}

interface CreateGroupForm {
  name: string;
  setName: Dispatch<SetStateAction<string>>;
  description: string;
  setDescription: Dispatch<SetStateAction<string>>;
  currency: string;
  setCurrency: Dispatch<SetStateAction<string>>;
  errors: Record<string, string>;
  loading: boolean;
  handleCreate: () => Promise<void>;
  handleCancel: () => void;
}

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && (error.name === 'CanceledError' || error.name === 'AbortError');

/** Set once the user cancels or the screen unmounts: a still-pending create must not touch the UI. */
function useCancellation(): { cancelledRef: MutableRefObject<boolean>; abortRef: MutableRefObject<AbortController | null> } {
  const cancelledRef = useRef<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      abortRef.current?.abort();
    };
  }, []);
  return { cancelledRef, abortRef };
}

export function useCreateGroup({ navigation, themeId, onCreated }: UseCreateGroupArgs): CreateGroupForm {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { cancelledRef, abortRef } = useCancellation();

  const handleCreate = useCallback(async () => {
    const newErrors = validateGroupForm(name, description);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    cancelledRef.current = false;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    try {
      const response = await http.post('/groups', {
        name: name.trim(),
        description: description.trim() || undefined,
        currency,
        themeId: themeId || undefined,
      }, { signal: controller.signal });
      if (cancelledRef.current) return;
      const group = response.data.data as Group;
      logger.info('Group created successfully', { name, currency, groupId: group.id });
      onCreated(group);
    } catch (error) {
      if (cancelledRef.current || isAbortError(error) || controller.signal.aborted) return;
      Alert.alert(getGroupFormStrings().errorTitle, getErrorMessage(error));
      logger.error('Failed to create group', error, { screen: 'CreateGroupScreen' });
    } finally {
      if (!cancelledRef.current) setLoading(false);
    }
  }, [name, description, currency, themeId, onCreated]);

  /**
   * Cancel always leaves the screen, even while a create request is pending. With no back stack
   * (e.g. a web reload landed here) goBack is a silent no-op, so reset to Home (navigate would leave CreateGroup beneath Home).
   */
  const handleCancel = useCallback(() => {
    if (cancelledRef.current) return;
    cancelledRef.current = true;
    abortRef.current?.abort();
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    }
  }, [navigation]);

  return { name, setName, description, setDescription, currency, setCurrency, errors, loading, handleCreate, handleCancel };
}
