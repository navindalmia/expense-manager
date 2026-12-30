/** Items of the Home header overflow menu, in display order. */
import { getCategoryStrings } from '../i18n/categoryStrings';
import type { HomeMenuItem } from './HomeMenu';

type MenuRoute = 'About' | 'ManageThemes' | 'ManageLabels' | 'ManageCategories';

export function getHomeMenuItems(navigate: (route: MenuRoute) => void, logout: () => void): HomeMenuItem[] {
  return [
    { key: 'about', label: 'About', testID: 'home-menu-about', onPress: () => navigate('About') },
    { key: 'themes', label: 'Themes', testID: 'home-menu-themes', onPress: () => navigate('ManageThemes') },
    { key: 'labels', label: 'Labels', testID: 'home-menu-labels', onPress: () => navigate('ManageLabels') },
    { key: 'categories', label: getCategoryStrings().menuLabel, testID: 'home-menu-categories', onPress: () => navigate('ManageCategories') },
    { key: 'logout', label: 'Logout', testID: 'home-menu-logout', onPress: logout },
  ];
}
