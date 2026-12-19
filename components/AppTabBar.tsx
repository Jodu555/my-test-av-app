import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { Role } from '@/types';

const tabs = [
	{ name: 'index', href: '/', label: 'Home', icon: 'home', outline: 'home-outline' },
	{ name: 'browse', href: '/browse', label: 'Browse', icon: 'compass', outline: 'compass-outline' },
	{ name: 'playlists', href: '/playlists', label: 'Playlists', icon: 'list', outline: 'list-outline' },
	{ name: 'franchises', href: '/franchises', label: 'Franchises', icon: 'albums', outline: 'albums-outline' },
	{ name: 'account', href: '/account', label: 'Account', icon: 'person', outline: 'person-outline' },
] as const;

function SocketInfo() {
	const status = useStore((state) => state.socketStatus);
	const uuid = useStore((state) => state.socketUUID);
	const color = status === 'connected' ? COLORS.success : status === 'error' ? '#ff8a93' : COLORS.warning;
	return (
		<View style={styles.socketRow}>
			<View style={[styles.dot, { backgroundColor: color }]} />
			<Text accessibilityLiveRegion="polite" style={styles.status}>Socket {status}</Text>
			{uuid ? <Text selectable style={styles.uuid}>UUID {uuid}</Text> : null}
		</View>
	);
}

export function AppTabBar({ hidden }: { hidden: boolean }) {
	const router = useRouter();
	const path = usePathname();
	const insets = useSafeAreaInsets();
	const developerMode = useStore((state) => state.user?.settings.developerMode.value);
	const canToggle = useStore((state) => (state.user?.role ?? 0) >= Role.Mod);
	const toggleDeveloperMode = useStore((state) => state.toggleDeveloperMode);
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
		<View style={[styles.footer, {
			paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right,
		}]}>
			{developerMode && <SocketInfo />}
			<View accessibilityRole="tablist" style={styles.bar}>
				{tabs.map((tab) => {
					const active = tab.name === selected;
					const shortcut = tab.name === 'account' && canToggle;
					return (
						<Pressable
							key={tab.name}
							accessibilityRole="tab"
							accessibilityLabel={tab.label}
							accessibilityHint={shortcut ? 'Long press to toggle developer info' : undefined}
							onLongPress={shortcut ? toggleDeveloperMode : undefined}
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
		</View>
	);
}

const styles = StyleSheet.create({
	footer: {
		backgroundColor: COLORS.navigation,
		borderTopColor: COLORS.border, borderTopWidth: StyleSheet.hairlineWidth,
	},
	socketRow: {
		flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap',
		columnGap: 6, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: COLORS.accentSubtle,
	},
	dot: { width: 6, height: 6, borderRadius: 3 },
	status: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
	uuid: {
		color: COLORS.accentLight, fontSize: 11, marginLeft: 6,
		fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
	},
	bar: { flexDirection: 'row' },
	tab: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3 },
	label: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
	active: { color: COLORS.accentLight },
	pressed: { opacity: 0.65 },
});
