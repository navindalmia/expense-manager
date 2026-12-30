/** Theme list, selection and picker state shared by the Create Group and Edit Group forms. */
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { getThemes, createTheme, type Theme } from '../services/themeService';
import { logger } from '../utils/logger';

export interface ThemeSelection {
  themes: Theme[];
  themeId: number | null;
  setThemeId: Dispatch<SetStateAction<number | null>>;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  createAndAdd: (themeName: string) => Promise<{ id: number; name: string }>;
}

/** Themes are (re-)fetched each time `active` turns true. */
export function useThemes(active: boolean): ThemeSelection {
  const [themes, setThemes] = useState<Theme[]>([]);
  const [themeId, setThemeId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    getThemes()
      .then((fetched) => {
        if (!cancelled) setThemes(fetched);
      })
      .catch((error) => logger.error('Failed to load themes', error));
    return () => {
      cancelled = true;
    };
  }, [active]);

  const createAndAdd = async (themeName: string): Promise<{ id: number; name: string }> => {
    const created = await createTheme(themeName);
    setThemes((prev) => [...prev, created]);
    return { id: created.id, name: created.name };
  };

  return {
    themes,
    themeId,
    setThemeId,
    pickerOpen,
    openPicker: () => setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
    createAndAdd,
  };
}
