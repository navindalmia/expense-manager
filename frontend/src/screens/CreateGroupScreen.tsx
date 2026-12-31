/**
 * Create Group Screen
 * 
 * Form to create a new expense group.
 * Includes name, description, and currency selection.
 */

import React, { memo } from 'react';
import { View, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import CurrencyPicker from '../components/CurrencyPicker';
import AddMemberModal from '../components/AddMemberModal';
import ScreenContainer from '../components/ScreenContainer';
import KeyboardAwareScroll from '../components/KeyboardAwareScroll';
import ThemeField from '../components/theme/ThemeField';
import ThemeDropdown from '../components/theme/ThemeDropdown';
import CreateGroupTextFields from '../components/createGroup/CreateGroupTextFields';
import CreateGroupButtons from '../components/createGroup/CreateGroupButtons';
import { useThemes } from '../hooks/useThemes';
import { useCreateGroup } from '../hooks/useCreateGroup';
import { useInviteAfterCreate } from '../hooks/useInviteAfterCreate';
import { getCreateGroupStrings } from '../i18n/createGroupStrings';
import { styles } from './CreateGroupScreen.styles';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateGroup'>;

/**
 * Create Group Form Screen
 */
function CreateGroupScreen({ navigation }: Props) {
  const themeSelection = useThemes(true);
  const invite = useInviteAfterCreate(navigation);
  const form = useCreateGroup({ navigation, themeId: themeSelection.themeId, onCreated: invite.openFor });

  return (
    <ScreenContainer style={styles.container}>
      <KeyboardAwareScroll avoiderStyle={styles.container} style={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <CreateGroupTextFields form={form} />

        {/* Currency Selection */}
        <View style={styles.formSection}>
          <Text style={styles.label}>{getCreateGroupStrings().currencyLabel}</Text>
          <CurrencyPicker
            value={form.currency}
            onChange={form.setCurrency}
            disabled={form.loading}
            testIDPrefix="currency-"
          />
        </View>

        {/* Theme Selection */}
        <View style={styles.formSection}>
          <ThemeField
            selection={themeSelection}
            disabled={form.loading}
            testIDPrefix="group-theme"
            labelStyle={styles.label}
            inputStyle={styles.input}
          />
        </View>

        <ThemeDropdown selection={themeSelection} testIDPrefix="group-theme" />

        {/* Action Buttons */}
        <CreateGroupButtons loading={form.loading} onCancel={form.handleCancel} onCreate={form.handleCreate} />

        {/* Add Member Modal */}
        <AddMemberModal
          visible={invite.showMemberModal}
          group={invite.createdGroup}
          onClose={invite.handleCloseMemberModal}
          onMemberAdded={invite.handleMemberAdded}
        />
      </KeyboardAwareScroll>
    </ScreenContainer>
  );
}

export default memo(CreateGroupScreen);
