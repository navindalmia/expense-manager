/**
 * Manage Categories Screen
 *
 * Built-ins (read-only) and the user's own categories with group/expense usage.
 * Own categories can be renamed, disabled and re-enabled.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import type { ManageCategoriesScreenProps } from '../types/navigation';
import {
  getCategoryUsage,
  renameCategory,
  disableCategory,
  enableCategory,
  type CategoryUsage,
} from '../services/categoryService';
import { getCategoryStrings } from '../i18n/categoryStrings';
import ScreenContainer from '../components/ScreenContainer';
import ManageMasterDataScreen from '../components/ManageMasterDataScreen';

const styles = StyleSheet.create({
  container: { backgroundColor: '#f5f5f5' },
});

const loadCategories = (): Promise<CategoryUsage[]> => getCategoryUsage({ includeDisabled: true });

const renameRow = async (id: number, label: string): Promise<Partial<CategoryUsage>> => {
  const updated = await renameCategory(id, label);
  return { label: updated.label };
};

export default function ManageCategoriesScreen(_props: ManageCategoriesScreenProps): React.ReactElement {
  const strings = getCategoryStrings();

  return (
    <ScreenContainer style={styles.container}>
      <ManageMasterDataScreen<CategoryUsage>
        load={loadCategories}
        rename={renameRow}
        disable={disableCategory}
        enable={enableCategory}
        getName={(row) => row.label}
        renderSubtitle={(row) => strings.usage(row.groupCount, row.expenseCount)}
        canManage={(row) => row.isOwn && !row.isBuiltIn}
        strings={strings}
        testIDPrefix="manage-categories"
      />
    </ScreenContainer>
  );
}
