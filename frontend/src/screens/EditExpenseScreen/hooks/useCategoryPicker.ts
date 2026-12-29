/**
 * Category selection for the expense form: the rows offered, the selected label,
 * the "Other" default and the picker's handlers.
 */

import { useState, useCallback, useEffect } from 'react';
import { createCategory, type Category } from '../../../services/categoryService';
import type { TypeAheadItem } from '../../../components/TypeAheadDropdown';
import { buildCategoryOptions, nameKey } from '../utils/categoryOptions';

interface UseCategoryPickerParams {
  groupId: number;
  isCreateMode: boolean;
  categories: Category[];
  knownCategories: Category[];
  refreshCategories: (isStale: () => boolean) => Promise<void>;
  selectedId: number | null;
  /** The saved expense's category, in EDIT mode. */
  current: Category | null | undefined;
  onChange: (categoryId: number) => void;
  /** The user chose a category, so suggestions must no longer replace it. */
  onUserPick: () => void;
}

interface UseCategoryPickerReturn {
  selectedLabel: string | undefined;
  /** Keeps a suggested category resolvable even when the list does not offer it. */
  retain: (category: Category | undefined) => void;
  open: () => void;
  dropdownProps: {
    visible: boolean;
    items: TypeAheadItem[];
    selectedId: number | null;
    onSelect: (item: TypeAheadItem) => void;
    onCreateNew: (name: string) => Promise<TypeAheadItem>;
    onClose: () => void;
  };
}

/** CREATE mode starts on "Other" so the field is never blank or blocking. */
function useDefaultCategory(
  enabled: boolean,
  options: Category[],
  selectedId: number | null,
  onChange: (categoryId: number) => void
): void {
  useEffect(() => {
    if (!enabled || selectedId) return;
    // Name de-dup can hide the built-in behind the user's own "Other".
    const other = options.find((c) => c.code === 'OTHER') ?? options.find((c) => nameKey(c.label) === 'other');
    if (other) onChange(other.id);
  }, [enabled, options, selectedId, onChange]);
}

/** A category another member just started using appears without leaving the screen. */
function useRefreshOnOpen(visible: boolean, refresh: (isStale: () => boolean) => Promise<void>): void {
  useEffect(() => {
    if (!visible) return;
    let closed = false;
    void refresh(() => closed);
    return () => {
      closed = true;
    };
  }, [visible, refresh]);
}

export function useCategoryPicker(params: UseCategoryPickerParams): UseCategoryPickerReturn {
  const { groupId, categories, knownCategories, selectedId, current, onChange, onUserPick } = params;
  const [visible, setVisible] = useState(false);
  const [created, setCreated] = useState<Category[]>([]);
  const [retained, setRetained] = useState<Category[]>([]);
  const retain = useCallback((category: Category | undefined): void => {
    if (category) setRetained((prev) => (prev.some((c) => c.id === category.id) ? prev : [...prev, category]));
  }, []);
  const { displayCategories, pickerCategories } = buildCategoryOptions(
    categories,
    created,
    current,
    [...retained, ...knownCategories],
    selectedId
  );

  useDefaultCategory(params.isCreateMode, pickerCategories, selectedId, onChange);
  useRefreshOnOpen(visible, params.refreshCategories);

  const select = (item: TypeAheadItem): void => {
    onUserPick();
    retain(pickerCategories.find((c) => c.id === item.id));
    onChange(item.id);
  };

  const create = async (name: string): Promise<TypeAheadItem> => {
    onUserPick();
    // Retyping the selected or current category's name must not move the
    // expense to a twin row.
    const listed = pickerCategories.find((c) => nameKey(c.label) === nameKey(name));
    if (listed && (listed.id === selectedId || listed.id === current?.id)) {
      return { id: listed.id, name: listed.label };
    }
    const added = await createCategory(name, groupId);
    setCreated((prev) => [...prev, added]);
    retain(added);
    return { id: added.id, name: added.label };
  };

  return {
    selectedLabel: displayCategories.find((c) => c.id === selectedId)?.label,
    retain,
    open: () => setVisible(true),
    dropdownProps: {
      visible,
      items: pickerCategories.map((c): TypeAheadItem => ({ id: c.id, name: c.label })),
      selectedId,
      onSelect: select,
      onCreateNew: create,
      onClose: () => setVisible(false),
    },
  };
}
