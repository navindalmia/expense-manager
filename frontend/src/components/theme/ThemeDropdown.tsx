/** The theme picker dropdown for a ThemeSelection. */
import React from 'react';
import TypeAheadDropdown, { type TypeAheadItem } from '../TypeAheadDropdown';
import type { ThemeSelection } from '../../hooks/useThemes';
import { getGroupFormStrings } from '../../i18n/groupFormStrings';

interface ThemeDropdownProps {
  selection: ThemeSelection;
  testIDPrefix: string;
}

export default function ThemeDropdown({ selection, testIDPrefix }: ThemeDropdownProps) {
  const strings = getGroupFormStrings();

  return (
    <TypeAheadDropdown
      visible={selection.pickerOpen}
      title={strings.themeDropdownTitle}
      items={selection.themes.map((t): TypeAheadItem => ({ id: t.id, name: t.name }))}
      onSelect={(item) => selection.setThemeId(item.id)}
      onCreateNew={selection.createAndAdd}
      onClose={selection.closePicker}
      placeholder={strings.themeSearchPlaceholder}
      testIDPrefix={testIDPrefix}
      selectedId={selection.themeId}
    />
  );
}
