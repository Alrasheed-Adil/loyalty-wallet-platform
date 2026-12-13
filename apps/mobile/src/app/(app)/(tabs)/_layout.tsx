import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { colors, spacing } from '@/theme';

function tabIcon(name: ComponentProps<typeof Ionicons>['name']) {
  return ({ color, size }: { color: unknown; size: number }) => (
    <Ionicons name={name} size={size} color={typeof color === 'string' ? color : undefined} />
  );
}

function SignOutButton() {
  const { signOut } = useAuth();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      hitSlop={12}
      style={styles.headerButton}
      onPress={() =>
        Alert.alert('Sign out?', undefined, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
        ])
      }
    >
      <Ionicons name="log-out-outline" size={22} color={colors.brand700} />
    </Pressable>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand600,
        tabBarInactiveTintColor: colors.muted,
        headerTitleStyle: { color: colors.ink },
        headerRight: () => <SignOutButton />,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Services', tabBarIcon: tabIcon('sparkles-outline') }}
      />
      <Tabs.Screen
        name="bookings"
        options={{ title: 'My bookings', tabBarLabel: 'Bookings', tabBarIcon: tabIcon('calendar-outline') }}
      />
      <Tabs.Screen
        name="wallet"
        options={{ title: 'Wallet', tabBarIcon: tabIcon('wallet-outline') }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerButton: { paddingHorizontal: spacing.lg },
});
