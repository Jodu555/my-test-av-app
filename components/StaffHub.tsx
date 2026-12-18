import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StackHeader } from '@/components/StackHeader';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { Role } from '@/types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface StaffLink {
	key: string;
	title: string;
	subtitle: string;
	icon: IoniconName;
	route: string;
	color: string;
	background: string;
	minRole: Role;
}

export const STAFF_LINKS: StaffLink[] = [
	{
		key: 'news',
		title: 'Newsroom',
		subtitle: 'Release notes and feature announcements',
		icon: 'newspaper-outline',
		route: '/news',
		color: '#60a5fa',
		background: 'rgba(96,165,250,0.14)',
		minRole: Role.User,
	},
	{
		key: 'list',
		title: 'Library list',
		subtitle: 'Compact library view with categories and sorting',
		icon: 'reader-outline',
		route: '/list',
		color: '#4ade80',
		background: 'rgba(74,222,128,0.14)',
		minRole: Role.User,
	},
	{
		key: 'todo',
		title: 'Todo board',
		subtitle: 'Shared planning list for the archive team',
		icon: 'checkbox-outline',
		route: '/staff/todo',
		color: '#fbbf24',
		background: 'rgba(251,191,36,0.14)',
		minRole: Role.User,
	},
	{
		key: 'rmvc',
		title: 'Remote video control',
		subtitle: 'Control a playing video from another device',
		icon: 'game-controller-outline',
		route: '/staff/rmvc',
		color: '#c084fc',
		background: 'rgba(192,132,252,0.14)',
		minRole: Role.User,
	},
	{
		key: 'calendar',
		title: 'Release calendar',
		subtitle: 'Upcoming episodes across the archive',
		icon: 'calendar-outline',
		route: '/staff/calendar',
		color: '#38bdf8',
		background: 'rgba(56,189,248,0.14)',
		minRole: Role.Admin,
	},
	{
		key: 'anidb',
		title: 'AniDB queue',
		subtitle: 'Inspect and refetch scraped AniDB entries',
		icon: 'cloud-download-outline',
		route: '/staff/anidb',
		color: '#fb7185',
		background: 'rgba(251,113,133,0.14)',
		minRole: Role.Mod,
	},
	{
		key: 'admin',
		title: 'Admin console',
		subtitle: 'Overview, accounts, subsystems, cache and config',
		icon: 'shield-checkmark-outline',
		route: '/staff/admin',
		color: '#f97316',
		background: 'rgba(249,115,22,0.14)',
		minRole: Role.Mod,
	},
];

export default function StaffHubScreen() {
	const router = useRouter();
	const user = useStore((state) => state.user);
	const role = typeof user?.role === 'number' ? user.role : Role.User;
	const visibleLinks = STAFF_LINKS.filter((link) => role >= link.minRole);

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader title="Tools & staff" />
				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.content}
					showsVerticalScrollIndicator={false}
				>
					<View style={styles.hero}>
						<View style={styles.heroIcon}>
							<Ionicons name="construct-outline" size={24} color={COLORS.accent} />
						</View>
						<View style={styles.heroText}>
							<Text style={styles.heroTitle}>CineFinn workspace</Text>
							<Text style={styles.heroSubtitle}>
								{role >= Role.Admin
									? 'Administrator access: every workspace tool is available.'
									: role >= Role.Mod
										? 'Moderator access: archive and content tools are available.'
										: 'Member access: community tools and news are available.'}
							</Text>
						</View>
					</View>

					<Text style={styles.sectionLabel}>
						{visibleLinks.length} {visibleLinks.length === 1 ? 'tool' : 'tools'}
					</Text>
					<View style={styles.grid}>
						{visibleLinks.map((link) => (
							<Pressable
								key={link.key}
								accessibilityRole="button"
								accessibilityLabel={link.title}
								onPress={() => router.push(link.route as never)}
								style={({ pressed }) => [
									styles.card,
									pressed && styles.cardPressed,
								]}
							>
								<View
									style={[
										styles.cardIcon,
										{ backgroundColor: link.background },
									]}
								>
									<Ionicons name={link.icon} size={21} color={link.color} />
								</View>
								<View style={styles.cardText}>
									<Text style={styles.cardTitle}>{link.title}</Text>
									<Text style={styles.cardSubtitle} numberOfLines={2}>
										{link.subtitle}
									</Text>
								</View>
								<Ionicons
									name="chevron-forward"
									size={18}
									color={COLORS.muted}
								/>
							</Pressable>
						))}
					</View>
				</ScrollView>
			</SafeAreaView>
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: COLORS.bg },
	flex: { flex: 1 },
	content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
	hero: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 13,
		padding: 16,
		borderRadius: RADIUS.xl,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	heroIcon: {
		width: 48,
		height: 48,
		borderRadius: 15,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	heroText: { flex: 1 },
	heroTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
	heroSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		marginTop: 3,
	},
	sectionLabel: {
		color: COLORS.muted,
		fontSize: 11.5,
		fontWeight: '800',
		letterSpacing: 0.8,
		textTransform: 'uppercase',
		marginTop: 22,
		marginBottom: 10,
		marginLeft: 2,
	},
	grid: { gap: 10 },
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		padding: 14,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	cardPressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
	cardIcon: {
		width: 42,
		height: 42,
		borderRadius: 13,
		alignItems: 'center',
		justifyContent: 'center',
	},
	cardText: { flex: 1 },
	cardTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '800' },
	cardSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 12,
		lineHeight: 16.5,
		marginTop: 2,
	},
});
