/** "Theme (optional)" label with help, plus the button that opens the theme picker. */
import React from 'react';
import { Text, TouchableOpacity, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import FieldHelp from '../FieldHelp';
import type { ThemeSelection } from '../../hooks/useThemes';
import { getGroupFormStrings } from '../../i18n/groupFormStrings';

interface ThemeFieldProps {
  selection: ThemeSelection;
  disabled: boolean;
  testIDPrefix: string;
  labelStyle: StyleProp<TextStyle>;
  inputStyle: StyleProp<ViewStyle>;
  /** Shown when the selected theme is not in the fetched list (e.g. a disabled theme). */
  fallbackName?: string;
}

export default function ThemeField(props: ThemeFieldProps) {
  const { selection, disabled, testIDPrefix, labelStyle, inputStyle, fallbackName } = props;
  const { themes, themeId, openPicker } = selection;
  const strings = getGroupFormStrings();

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={labelStyle}>{strings.themeLabel}</Text>
        <FieldHelp topic="Theme" testIDPrefix={testIDPrefix} />
      </View>
      <TouchableOpacity
        style={inputStyle}
        onPress={openPicker}
        disabled={disabled}
        testID={`${testIDPrefix}-picker-button`}
      >
        <Text style={{ color: themeId ? '#333' : '#999' }}>
          {themes.find((t) => t.id === themeId)?.name || fallbackName || strings.themePlaceholder}
        </Text>
      </TouchableOpacity>
    </>
  );
}
