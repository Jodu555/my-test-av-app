import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';

export function GlobalBanner({ hidden }: { hidden: boolean }) {
	const insets = useSafeAreaInsets();
	const motd = useStore((state) => state.motd);
	const updateAvailable = useStore((state) => state.updateAvailable);
	const globalNotice = useStore((state) => state.globalNotice);
	const socketStatus = useStore((state) => state.socketStatus);
	const triggerReload = useStore((state) => state.triggerReload);
	const dismissUpdateNotice = useStore((state) => state.dismissUpdateNotice);
	const setGlobalNotice = useStore((state) => state.setGlobalNotice);

	const [dismissedMotd, setDismissedMotd] = useState('');
	const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (noticeTimer.current) clearTimeout(noticeTimer.current);
		if (!globalNotice) return;
		noticeTimer.current = setTimeout(() => {
			setGlobalNotice('');
		}, 4500);
		return () => {
			if (noticeTimer.current) clearTimeout(noticeTimer.current);
		};
	}, [globalNotice, setGlobalNotice]);

	const motdKey = `${motd?.type}:${motd?.message}`;
	const showMotd = Boolean(motd?.show && motd.message && dismissedMotd !== motdKey);
	const showSocketWarning = socketStatus === 'error' || socketStatus === 'disconnected';

	if (hidden || (!showMotd && !updateAvailable && !globalNotice && !showSocketWarning)) return null;

	const motdColor =
		motd?.type === 'error'
			? '#ff6b76'
			: motd?.type === 'warning'
				? '#fbbf24'
				: '#7dd3fc';

	return (
		<View style={[styles.wrap, { paddingTop: Math.max(insets.top, 6) }]}>
			{showMotd ? (
				<View
					style={[
						styles.banner,
						{
							backgroundColor:
								motd?.type === 'error'
									? 'rgba(229, 9, 26, 0.22)'
									: motd?.type === 'warning'
										? COLORS.warningSoft
										: COLORS.infoSoft,
							borderColor: `${motdColor}55`,
						},
					]}
				>
					<Ionicons
						name={
							motd?.type === 'error'
								? 'alert-circle-outline'
								: motd?.type === 'warning'
									? 'warning-outline'
									: 'information-circle-outline'
						}
						size={17}
						color={motdColor}
					/>
					<Text style={[styles.text, { color: motdColor }]} numberOfLines={3}>
						<Text style={styles.strong}>MOTD: </Text>
						{motd?.message}
					</Text>
					{motd?.type !== 'error' ? (
						<Pressable
							hitSlop={8}
							accessibilityRole="button"
							accessibilityLabel="Dismiss message of the day"
							onPress={() => setDismissedMotd(motdKey)}
						>
							<Ionicons name="close" size={17} color={motdColor} />
						</Pressable>
					) : null}
				</View>
			) : null}

			{updateAvailable ? (
				<View style={[styles.banner, styles.updateBanner]}>
					<Ionicons name="sparkles-outline" size={17} color="#86efac" />
					<Text style={[styles.text, { color: '#86efac' }]}>
						New content or app data is available.
					</Text>
					<Pressable
						onPress={() => {
							dismissUpdateNotice();
							triggerReload();
						}}
						style={styles.action}
					>
						<Text style={styles.actionText}>Refresh</Text>
					</Pressable>
				</View>
			) : null}

			{globalNotice ? (
				<View style={[styles.banner, styles.noticeBanner]}>
					<Ionicons name="checkmark-circle-outline" size={17} color="#86efac" />
					<Text style={[styles.text, { color: '#c8f7d8' }]}>{globalNotice}</Text>
					<Pressable onPress={() => setGlobalNotice('')} hitSlop={8}>
						<Ionicons name="close" size={17} color="#c8f7d8" />
					</Pressable>
				</View>
			) : null}

			{showSocketWarning ? (
				<View style={styles.socketRow}>
					<Ionicons
						name={socketStatus === 'error' ? 'cloud-offline-outline' : 'sync-outline'}
						size={12}
						color={COLORS.warning}
					/>
					<Text style={styles.socketText}>
						{socketStatus === 'error'
							? 'Live sync unavailable — reconnecting'
							: 'Reconnecting live sync…'}
					</Text>
				</View>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: {
		backgroundColor: COLORS.bg,
		paddingHorizontal: 12,
		paddingBottom: 6,
		gap: 6,
	},
	banner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		paddingHorizontal: 11,
		paddingVertical: 9,
		borderRadius: RADIUS.md,
		borderWidth: 1,
	},
	updateBanner: {
		backgroundColor: COLORS.successSoft,
		borderColor: 'rgba(34,197,94,0.35)',
	},
	noticeBanner: {
		backgroundColor: 'rgba(34,197,94,0.14)',
		borderColor: 'rgba(34,197,94,0.28)',
	},
	text: {
		flex: 1,
		fontSize: 12,
		lineHeight: 17,
		fontWeight: '600',
	},
	strong: {
		fontWeight: '800',
	},
	action: {
		paddingHorizontal: 10,
		paddingVertical: 5,
		borderRadius: RADIUS.pill,
		backgroundColor: 'rgba(34,197,94,0.22)',
	},
	actionText: {
		color: '#86efac',
		fontSize: 11,
		fontWeight: '800',
	},
	socketRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 5,
		paddingVertical: 3,
	},
	socketText: {
		color: COLORS.warning,
		fontSize: 10.5,
		fontWeight: '700',
	},
});
