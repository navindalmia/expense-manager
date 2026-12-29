/**
 * Config-driven manage list (rename / disable / enable) for user-owned master data.
 * Layout and styles follow ManageThemesScreen. Disabled rows stay listed (dimmed,
 * tagged) with an Enable button. The caller supplies the screen root (ScreenContainer).
 */

import React, { useCallback, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';
import LoadingState from './LoadingState';
import ErrorState from './ErrorState';
import RenameModal from './RenameModal';

export interface ManageMasterDataStrings {
  loading: string;
  empty: string;
  disabledTag: string;
  edit: string;
  disable: string;
  enable: string;
  errorTitle: string;
  renameTitle: string;
  save: string;
  cancel: string;
  namePlaceholder: string;
  editLabel: (name: string) => string;
  disableLabel: (name: string) => string;
  enableLabel: (name: string) => string;
}

export interface MasterDataRow {
  id: number;
  isActive: boolean;
}

interface ManageMasterDataScreenProps<T extends MasterDataRow> {
  /** Must be referentially stable: it re-runs on every screen focus. */
  load: () => Promise<T[]>;
  /** Resolves with the changed fields; rejects to show the error inside the modal. */
  rename: (id: number, name: string) => Promise<Partial<T>>;
  disable: (id: number) => Promise<unknown>;
  enable: (id: number) => Promise<unknown>;
  getName: (row: T) => string;
  renderSubtitle: (row: T) => string;
  canManage: (row: T) => boolean;
  strings: ManageMasterDataStrings;
  testIDPrefix: string;
}

const styles = StyleSheet.create({
  listContent: { padding: 16 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 14,
    marginBottom: 10,
  },
  info: { flex: 1, marginRight: 8 },
  name: { fontSize: 15, fontWeight: '600', color: '#333' },
  subtitle: { fontSize: 13, color: '#666', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8 },
  editButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: '#e6f0ff' },
  editButtonText: { fontSize: 13, color: '#0066cc', fontWeight: '600' },
  disableButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: '#fdecea' },
  enableButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: '#e6f6ea' },
  enableButtonText: { fontSize: 13, color: '#1a7f37', fontWeight: '600' },
  nameDisabled: { color: '#999' },
  disabledTag: { fontSize: 11, color: '#888', marginTop: 2, fontStyle: 'italic' },
  disableButtonText: { fontSize: 13, color: '#cc0000', fontWeight: '600' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  emptyText: { fontSize: 15, color: '#666', textAlign: 'center' },
});

type RowActions<T extends MasterDataRow> = Pick<
  ManageMasterDataScreenProps<T>,
  'getName' | 'renderSubtitle' | 'canManage' | 'strings' | 'testIDPrefix'
> & { item: T; onEdit: (row: T) => void; onToggle: (row: T) => void };

function ManageRow<T extends MasterDataRow>({
  item,
  getName,
  renderSubtitle,
  canManage,
  strings,
  testIDPrefix,
  onEdit,
  onToggle,
}: RowActions<T>): React.ReactElement {
  const name = getName(item);
  return (
    <View style={styles.row} testID={`${testIDPrefix}-row-${item.id}`}>
      <View style={styles.info}>
        <Text style={[styles.name, !item.isActive && styles.nameDisabled]}>{name}</Text>
        {!item.isActive && (
          <Text style={styles.disabledTag} testID={`${testIDPrefix}-disabled-tag-${item.id}`}>
            {strings.disabledTag}
          </Text>
        )}
        <Text style={styles.subtitle}>{renderSubtitle(item)}</Text>
      </View>
      {canManage(item) && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => onEdit(item)}
            testID={`${testIDPrefix}-edit-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={strings.editLabel(name)}
          >
            <Text style={styles.editButtonText}>{strings.edit}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={item.isActive ? styles.disableButton : styles.enableButton}
            onPress={() => onToggle(item)}
            testID={`${testIDPrefix}-${item.isActive ? 'disable' : 'enable'}-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={item.isActive ? strings.disableLabel(name) : strings.enableLabel(name)}
          >
            <Text style={item.isActive ? styles.disableButtonText : styles.enableButtonText}>
              {item.isActive ? strings.disable : strings.enable}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

interface FocusedRows<T> {
  rows: T[];
  setRows: React.Dispatch<React.SetStateAction<T[]>>;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/** Rows plus load state. Only the first load shows the spinner or error; a refocus refresh is silent. */
function useFocusedRows<T>(load: () => Promise<T[]>, screen: string): FocusedRows<T> {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  const reload = useCallback(async (): Promise<void> => {
    try {
      if (!hasLoaded.current) {
        setLoading(true);
      }
      setError(null);
      setRows(await load());
      hasLoaded.current = true;
    } catch (err) {
      if (!hasLoaded.current) {
        setError(getErrorMessage(err));
      }
      logger.error('Failed to load master data', err, { screen });
    } finally {
      setLoading(false);
    }
  }, [load, screen]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { rows, setRows, loading, error, reload };
}

export default function ManageMasterDataScreen<T extends MasterDataRow>(
  props: ManageMasterDataScreenProps<T>
): React.ReactElement {
  const { load, rename, disable, enable, getName, strings, testIDPrefix } = props;
  const { rows, setRows, loading, error, reload } = useFocusedRows(load, testIDPrefix);
  const [editing, setEditing] = useState<T | null>(null);

  const pendingIds = useRef(new Set<number>());

  const toggleActive = async (row: T): Promise<void> => {
    if (pendingIds.current.has(row.id)) {
      return;
    }
    pendingIds.current.add(row.id);
    const next = !row.isActive;
    try {
      await (next ? enable : disable)(row.id);
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, isActive: next } : r)));
    } catch (err) {
      Alert.alert(strings.errorTitle, getErrorMessage(err));
      logger.error('Failed to change master data state', err, { screen: testIDPrefix, id: row.id });
    } finally {
      pendingIds.current.delete(row.id);
    }
  };

  const handleRenameSave = async (name: string): Promise<void> => {
    if (!editing) {
      return;
    }
    const changes = await rename(editing.id, name);
    setRows((prev) => prev.map((r) => (r.id === editing.id ? { ...r, ...changes } : r)));
    setEditing(null);
  };

  if (loading) {
    return <LoadingState message={strings.loading} />;
  }

  if (error) {
    return <ErrorState error={error} onRetry={reload} />;
  }

  return (
    <>
      {rows.length === 0 ? (
        <View style={styles.emptyState} testID={`${testIDPrefix}-empty-state`}>
          <Text style={styles.emptyText}>{strings.empty}</Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          testID={`${testIDPrefix}-list`}
          renderItem={({ item }) => <ManageRow {...props} item={item} onEdit={setEditing} onToggle={toggleActive} />}
        />
      )}
      <RenameModal
        visible={editing !== null}
        title={strings.renameTitle}
        initialName={editing ? getName(editing) : ''}
        onSave={handleRenameSave}
        onCancel={() => setEditing(null)}
        testIDPrefix={`${testIDPrefix}-rename`}
        saveText={strings.save}
        cancelText={strings.cancel}
        placeholder={strings.namePlaceholder}
      />
    </>
  );
}
