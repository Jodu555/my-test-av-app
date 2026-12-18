import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/theme';

const tabs = [
	{ name: 'index', href: '/', label: 'Home', icon: 'home', outline: 'home-outline' },
	{ name: 'browse', href: '/browse', label: 'Browse', icon: 'compass', outline: 'compass-outline' },
	{ name: 'playlists', href: '/playlists', label: 'Playlists', icon: 'list', outline: 'list-outline' },
	{ name: 'franchises', href: '/franchises', label: 'Franchises', icon: 'albums', outline: 'albums-outline' },
	{ name: 'account', href: '/account', label: 'Account', icon: 'person', outline: 'person-outline' },
] as const;

export function AppTabBar({ hidden }: { hidden: boolean }) {
	const router = useRouter();
	const path = usePathname();
	const insets = useSafeAreaInsets();
	const [keyboard, setKeyboard] = useState(false);
	const current = tabs.find((tab) => tab.href === path);
	const origin = useRef(current);

	// Remember where a stack of detail links started, including across fullscreen.
	useEffect(() => {
		if (current) origin.current = current;
	}, [current]);

	useEffect(() => {
		if (Platform.OS === 'web') return;
		const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
		const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
		return () => { show.remove(); hide.remove(); };
	}, []);

	if (hidden || keyboard) return null;
	const selected = current?.name ?? origin.current?.name ?? (
		path.startsWith('/playlist/') ? 'playlists' : path.startsWith('/franchise/') ? 'franchises' :
			path.startsWith('/watch/') || path === '/list' ? 'browse' : 'account'
	);

	return (
		<View accessibilityRole="tablist" style={[styles.bar, {
			paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right,
		}]}>
			{tabs.map((tab) => {
				const active = tab.name === selected;
				return (
					<Pressable
						key={tab.name}
						accessibilityRole="tab"
						accessibilityLabel={tab.label}
						aria-selected={active}
						style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
						onPress={() => {
							if (current === tab) return;
							// Pop detail screens so returning to a tab releases the player
							// and preserves the existing tab's filters and scroll position.
							if (current) router.navigate(tab.href);
							else router.dismissTo(tab.href);
						}}
					>
						<Ionicons name={active ? tab.icon : tab.outline} size={23}
							color={active ? COLORS.accentLight : COLORS.muted} />
						<Text maxFontSizeMultiplier={1.2} numberOfLines={1}
							style={[styles.label, active && styles.active]}>{tab.label}</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

const styles = StyleSheet.create({
	bar: {
		flexDirection: 'row', backgroundColor: COLORS.navigation,
		borderTopColor: COLORS.border, borderTopWidth: StyleSheet.hairlineWidth,
	},
	tab: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3 },
	label: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
	active: { color: COLORS.accentLight },
	pressed: { opacity: 0.65 },
});
