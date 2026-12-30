/**
 * The app's pull-to-refresh control for a list's `refreshControl` prop.
 * A function, not a component: Android's ScrollView clones this element, so it
 * must be a RefreshControl itself and not a wrapper around one.
 */
import React from 'react';
import { RefreshControl } from 'react-native';
import { getListStrings } from '../i18n/listStrings';

export function pullToRefresh(refreshing: boolean, onRefresh: () => void) {
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      colors={['#0066cc']}
      tintColor="#0066cc"
      title={getListStrings().pullToRefresh}
    />
  );
}
