/** State of the type-ahead dropdown's "Add new" form: create-then-select, with an inline error. */
import { useState } from 'react';
import { getErrorMessage } from '../utils/errorHandler';

export function useCreateItem<T>(onCreateNew: (name: string) => Promise<T>, onCreated: (item: T) => void) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const startCreate = () => setCreating(true);

  const cancelCreate = () => {
    setCreating(false);
    setNewName('');
    setCreateError(null);
  };

  const changeName = (text: string) => {
    setNewName(text);
    setCreateError(null);
  };

  const submitCreate = async () => {
    const trimmedName = newName.trim();
    if (!trimmedName) {
      return;
    }

    setSubmitting(true);
    setCreateError(null);

    try {
      const created = await onCreateNew(trimmedName);
      onCreated(created);
    } catch (error) {
      // Keep the text input open with the typed name intact, surface the
      // error inline -- never silently discard what the user typed.
      setCreateError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return { creating, newName, submitting, createError, startCreate, cancelCreate, changeName, submitCreate };
}
