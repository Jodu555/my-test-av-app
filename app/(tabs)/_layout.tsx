import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { COLORS } from '@/constants/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(active: IoniconName, inactive: IoniconName) {
	return function TabIcon({
		color,
		focused,
		size,
	}: {
		color: string;
		focused: boolean;
		size: number;
	}) {
		return (
			<Ionicons
				name={focused ? active : inactive}
				size={size || 23}
				color={focused ? COLORS.accent : color}
			/>
		);
	};
}

export default function TabLayout() {
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				tabBarActiveTintColor: COLORS.text,
				tabBarInactiveTintColor: COLORS.muted,
				tabBarHideOnKeyboard: true,
				tabBarStyle: styles.tabBar,
				tabBarLabelStyle: styles.tabLabel,
				tabBarItemStyle: styles.tabItem,
				tabBarIconStyle: styles.tabIcon,
				sceneStyle: { backgroundColor: COLORS.bg },
			}}
		>
			<Tabs.Screen
				name="index"
				options={{
					title: 'Home',
					tabBarIcon: tabIcon('home', 'home-outline'),
				}}
			/>
			<Tabs.Screen
				name="browse"
				options={{
					title: 'Browse',
					tabBarIcon: tabIcon('compass', 'compass-outline'),
				}}
			/>
			<Tabs.Screen
				name="playlists"
				options={{
					title: 'Playlists',
					tabBarIcon: tabIcon('list', 'list-outline'),
				}}
			/>
			<Tabs.Screen
				name="franchises"
				options={{
					title: 'Franchises',
					tabBarIcon: tabIcon('albums', 'albums-outline'),
				}}
			/>
			<Tabs.Screen
				name="account"
				options={{
					title: 'Account',
					tabBarIcon: tabIcon('person', 'person-outline'),
				}}
			/>
		</Tabs>
	);
}

const styles = StyleSheet.create({
	tabBar: {
		backgroundColor: '#0c0c15',
		borderTopColor: COLORS.border,
		borderTopWidth: StyleSheet.hairlineWidth,
		elevation: 0,
		shadowOpacity: 0,
		paddingTop: 6,
		...(Platform.OS === 'web' ? { height: 64 } : null),
	},
	tabLabel: {
		fontSize: 11,
		fontWeight: '600',
		marginTop: 2,
	},
	tabItem: {
		paddingVertical: 2,
	},
	tabIcon: {
		marginTop: 2,
	},
});
