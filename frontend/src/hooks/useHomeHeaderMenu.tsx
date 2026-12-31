/** Puts the overflow menu (items: components/homeMenuItems.ts) in Home's navigation header. */
import React, { useEffect } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import HomeMenu from '../components/HomeMenu';
import { getHomeMenuItems } from '../components/homeMenuItems';
import type { RootStackParamList } from '../types/navigation';

export function useHomeHeaderMenu(
  navigation: NativeStackNavigationProp<RootStackParamList, 'Home'>,
  logout: Parameters<typeof getHomeMenuItems>[1],
) {
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HomeMenu items={getHomeMenuItems(navigation.navigate, logout)} />
      ),
    });
  }, [navigation, logout]);
}
