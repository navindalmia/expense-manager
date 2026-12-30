/** Edit Group form state, initialisation from the group, validation and save. */
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';
import { updateGroup, type Group } from '../services/groupService';
import { getGroupFormStrings } from '../i18n/groupFormStrings';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';
import { validateGroupForm } from '../utils/validateGroupForm';

interface UseGroupEditFormArgs {
  visible: boolean;
  group: Group | null;
  themeId: number | null;
  setThemeId: (themeId: number | null) => void;
  onSuccess: (updatedGroup: Group) => void;
  onClose: () => void;
}

interface GroupEditForm {
  name: string;
  setName: Dispatch<SetStateAction<string>>;
  description: string;
  setDescription: Dispatch<SetStateAction<string>>;
  currency: string;
  setCurrency: Dispatch<SetStateAction<string>>;
  errors: Record<string, string>;
  loading: boolean;
  handleSave: () => Promise<void>;
}

export function useGroupEditForm(args: UseGroupEditFormArgs): GroupEditForm {
  const { visible, group, themeId, setThemeId, onSuccess, onClose } = args;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Initialize form with group data when modal opens
  useEffect(() => {
    if (group && visible) {
      setName(group.name);
      setDescription(group.description || '');
      // group.currency is now { id, code, label }
      setCurrency(group.currency?.code || 'USD');
      setThemeId(group.theme?.id ?? null);
      setErrors({});
    }
  }, [group, visible]);

  const handleSave = async (): Promise<void> => {
    const newErrors = validateGroupForm(name, description);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0 || !group) return;

    setLoading(true);
    try {
      const updated = await updateGroup(group.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        currency,
        themeId: themeId || undefined,
      });
      logger.info('Group updated successfully', { groupId: group.id, name: updated.name });
      onSuccess(updated);
      onClose();
    } catch (error) {
      Alert.alert(getGroupFormStrings().errorTitle, getErrorMessage(error));
      logger.error('Failed to update group', error);
    } finally {
      setLoading(false);
    }
  };

  return { name, setName, description, setDescription, currency, setCurrency, errors, loading, handleSave };
}
