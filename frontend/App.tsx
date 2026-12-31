import React, { useRef, useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, type NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './src/types/navigation';
import HomeScreen from './src/screens/HomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import CheckEmailScreen from './src/screens/CheckEmailScreen';
import VerifyEmailScreen from './src/screens/VerifyEmailScreen';
import ExpenseListScreen from './src/screens/ExpenseListScreen';
import CreateGroupScreen from './src/screens/CreateGroupScreen';
import EditExpenseScreen from './src/screens/EditExpenseScreen';
import { SettlementScreen } from './src/screens/SettlementScreen';
import ManageLabelsScreen from './src/screens/ManageLabelsScreen';
import ManageThemesScreen from './src/screens/ManageThemesScreen';
import AboutScreen from './src/screens/AboutScreen';
import ManageCategoriesScreen from './src/screens/ManageCategoriesScreen';
import { getCategoryStrings } from './src/i18n/categoryStrings';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { getStagingScreenOptions } from './src/utils/stagingHeader';
import { setOnUnauthorized } from './src/api/http/interceptors';
// import ExpenseDetailScreen from './src/screens/ExpenseDetailScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();



/**
 * Navigation Stack
 * Shows Login screen if user is not authenticated
 * Shows Home stack if user is authenticated
 */
function AppNavigator() {
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList>>(null);
  const { isAuthenticated, isHydrating } = useAuth();

  /**
   * Register 401 callback for token expiration handling
   * When interceptor detects 401, redirect to login screen
   */
  useEffect(() => {
    if (navigationRef.current) {
      setOnUnauthorized(() => {
        navigationRef.current?.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
      });
    }
  }, []);

  useEffect(() => {
    if (isHydrating) return;
    const navigate = () => {
      if (!navigationRef.current) return;
      const currentRoute = navigationRef.current.getCurrentRoute()?.name;
      if (!currentRoute) return;
      if (isAuthenticated && (currentRoute === 'Login' || currentRoute === 'CheckEmail')) {
        navigationRef.current.reset({ index: 0, routes: [{ name: 'Home' }] });
      } else if (!isAuthenticated && currentRoute !== 'Login' && currentRoute !== 'CheckEmail' && currentRoute !== 'VerifyEmail') {
        navigationRef.current.reset({ index: 0, routes: [{ name: 'Login' }] });
      }
    };
    const timer = setTimeout(navigate, 100);
    return () => clearTimeout(timer);
  }, [isAuthenticated, isHydrating]);

  // Show nothing while hydrating auth state from storage
  if (isHydrating) {
    return null;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerShown: true,
          headerBackTitle: 'Back',
          // Staging marker lives in the header (empty in production); see utils/stagingHeader.
          ...getStagingScreenOptions(),
        }}
        initialRouteName={isAuthenticated ? 'Home' : 'Login'}
      >
        {/* Auth screens - always available for login/signup flow */}
        <Stack.Group
          screenOptions={{
            headerShown: false,
          }}
        >
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="CheckEmail" component={CheckEmailScreen} />
          <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
        </Stack.Group>

        {/* App screens - only shown when authenticated */}
        {isAuthenticated && (
          <Stack.Group>
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{
                title: 'Expense Groups',
                headerBackVisible: false,
              }}
            />
            <Stack.Screen
              name="ExpenseList"
              component={ExpenseListScreen}
              options={{ title: 'Group Expenses' }}
            />
            <Stack.Screen
              name="CreateGroup"
              component={CreateGroupScreen}
              options={{ title: 'Create Group' }}
            />
            <Stack.Screen
              name="EditExpense"
              component={EditExpenseScreen}
              options={{ title: 'Edit Expense' }}
            />
            <Stack.Screen
              name="Settlement"
              component={SettlementScreen}
              options={{ title: 'Settlement Breakdown' }}
            />
            <Stack.Screen
              name="ManageLabels"
              component={ManageLabelsScreen}
              options={{ title: 'Manage Labels' }}
            />
            <Stack.Screen
              name="ManageThemes"
              component={ManageThemesScreen}
              options={{ title: 'Manage Themes' }}
            />
            <Stack.Screen
              name="ManageCategories"
              component={ManageCategoriesScreen}
              options={{ title: getCategoryStrings().screenTitle }}
            />
            <Stack.Screen
              name="About"
              component={AboutScreen}
              options={{ title: 'About' }}
            />
            {/* TODO: Add ExpenseDetailScreen component */}
            {/* <Stack.Screen 
              name="ExpenseDetail" 
              component={ExpenseDetailScreen}
              options={{ title: 'Expense Details' }}
            /> */}
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

/**
 * Main App Component
 * Wraps with AuthProvider to provide auth context globally
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
