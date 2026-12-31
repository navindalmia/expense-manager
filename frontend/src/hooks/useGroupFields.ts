/** Field state shared by the Create Group and Edit Group forms. */
import { useState, type Dispatch, type SetStateAction } from 'react';

export interface GroupFields {
  name: string;
  setName: Dispatch<SetStateAction<string>>;
  description: string;
  setDescription: Dispatch<SetStateAction<string>>;
  currency: string;
  setCurrency: Dispatch<SetStateAction<string>>;
  errors: Record<string, string>;
  loading: boolean;
}

export interface GroupFieldsState extends GroupFields {
  setErrors: Dispatch<SetStateAction<Record<string, string>>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
}

export function useGroupFields(): GroupFieldsState {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return { name, setName, description, setDescription, currency, setCurrency, errors, setErrors, loading, setLoading };
}
