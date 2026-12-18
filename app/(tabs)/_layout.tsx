import { Tabs } from 'expo-router';

import { COLORS } from '@/constants/theme';

export default function TabLayout() {
	// The root layout renders the bar below both this navigator and detail screens.
	return (
		<Tabs
			tabBar={() => null}
			screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.bg } }}
		>
			<Tabs.Screen name="index" options={{ title: 'Home' }} />
			<Tabs.Screen name="browse" options={{ title: 'Browse' }} />
			<Tabs.Screen name="playlists" options={{ title: 'Playlists' }} />
			<Tabs.Screen name="franchises" options={{ title: 'Franchises' }} />
			<Tabs.Screen name="account" options={{ title: 'Account' }} />
		</Tabs>
	);
}
