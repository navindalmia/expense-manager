/** Text input for category, label and theme names: drops emojis and says so. */

import React, { useState } from 'react';
import { TextInput, Text, StyleSheet, type TextInputProps } from 'react-native';
import { getNameInputStrings } from '../i18n/nameInputStrings';
import { stripEmoji } from '../utils/emoji';

const styles = StyleSheet.create({
  hint: { color: '#cc0000', fontSize: 12, marginTop: 6 },
});

interface NameInputProps extends Omit<TextInputProps, 'onChangeText'> {
  onChangeText: (text: string) => void;
  /** The hint takes this plus "-emoji-hint". */
  testID: string;
}

export default function NameInput({ onChangeText, ...inputProps }: NameInputProps): React.JSX.Element {
  const [removed, setRemoved] = useState(false);

  return (
    <>
      <TextInput
        {...inputProps}
        onChangeText={(typed) => {
          const result = stripEmoji(typed);
          setRemoved(result.removed);
          onChangeText(result.text);
        }}
      />
      {removed && (
        <Text style={styles.hint} testID={`${inputProps.testID}-emoji-hint`}>
          {getNameInputStrings().emojiRemoved}
        </Text>
      )}
    </>
  );
}
