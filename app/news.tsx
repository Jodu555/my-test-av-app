import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StackHeader } from '@/components/StackHeader';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import {
	NEWS_POSTS,
	type CategoryFilter,
	type NewsPost,
	type UpdateCategory,
} from '@/lib/newsData';

const CATEGORY_META: Record<
	UpdateCategory,
	{ label: string; color: string; background: string; icon: keyof typeof Ionicons.glyphMap }
> = {
	feature: {
		label: 'Feature',
		color: '#60a5fa',
		background: 'rgba(96, 165, 250, 0.14)',
		icon: 'sparkles-outline',
	},
	improvement: {
		label: 'Improvement',
		color: '#4ade80',
		background: 'rgba(74, 222, 128, 0.14)',
		icon: 'trending-up-outline',
	},
	fix: {
		label: 'Fix',
		color: '#fbbf24',
		background: 'rgba(251, 191, 36, 0.14)',
		icon: 'construct-outline',
	},
	maintenance: {
		label: 'Maintenance',
		color: '#c084fc',
		background: 'rgba(192, 132, 252, 0.14)',
		icon: 'settings-outline',
	},
};

const FILTERS: { key: CategoryFilter; label: string }[] = [
	{ key: 'all', label: 'All updates' },
	{ key: 'feature', label: 'Features' },
	{ key: 'improvement', label: 'Improvements' },
	{ key: 'fix', label: 'Fixes' },
	{ key: 'maintenance', label: 'Maintenance' },
];

function formatNewsDate(value: string): string {
	const date = new Date(`${value}T12:00:00`);
	if (Number.isNaN(date.getTime())) return value;
	return date.toLocaleDateString(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
	});
}

function CategoryChip({ category }: { category: UpdateCategory }) {
	const meta = CATEGORY_META[category] ?? CATEGORY_META.feature;
	return (
		<View style={[styles.categoryChip, { backgroundColor: meta.background }]}>
			<Ionicons name={meta.icon} size={12} color={meta.color} />
			<Text style={[styles.categoryChipText, { color: meta.color }]}>
				{meta.label}
			</Text>
		</View>
	);
}

export default function NewsScreen() {
	const serverVersion = useStore((state) => state.serverVersion);
	const [filter, setFilter] = useState<CategoryFilter>('all');
	const [selectedPost, setSelectedPost] = useState<NewsPost | null>(null);

	const sortedPosts = useMemo(
		() =>
			[...NEWS_POSTS].sort((a, b) => {
				const byDate = b.date.localeCompare(a.date);
				return byDate !== 0 ? byDate : a.title.localeCompare(b.title);
			}),
		[],
	);

	const filteredPosts = useMemo(
		() =>
			filter === 'all'
				? sortedPosts
				: sortedPosts.filter((post) => post.category === filter),
		[filter, sortedPosts],
	);

	const featured = filter === 'all' ? filteredPosts[0] : null;
	const listPosts = featured
		? filteredPosts.filter((post) => post.id !== featured.id)
		: filteredPosts;

	const counts = useMemo(() => {
		const result: Record<CategoryFilter, number> = {
			all: sortedPosts.length,
			feature: 0,
			improvement: 0,
			fix: 0,
			maintenance: 0,
		};
		for (const post of sortedPosts) result[post.category] += 1;
		return result;
	}, [sortedPosts]);

	const latestVersion =
		sortedPosts.find((post) => post.version)?.version ??
		(serverVersion ? serverVersion.replace(/^v/, '') : '2.2.5');

	const renderPostCard = (post: NewsPost, isFeatured = false) => {
		const meta = CATEGORY_META[post.category] ?? CATEGORY_META.feature;
		return (
			<Pressable
				key={post.id}
				accessibilityRole="button"
				accessibilityLabel={`Read ${post.title}`}
				onPress={() => setSelectedPost(post)}
				style={({ pressed }) => [
					isFeatured ? styles.featuredCard : styles.postCard,
					pressed && styles.pressed,
				]}
			>
				<View
					style={[
						styles.postAccent,
						{ backgroundColor: meta.color },
					]}
				/>
				<View style={styles.postBody}>
					<View style={styles.postMetaRow}>
						<CategoryChip category={post.category} />
						<Text style={styles.postDate}>{formatNewsDate(post.date)}</Text>
					</View>
					{isFeatured ? (
						<View style={styles.featuredKickerRow}>
							<View style={styles.liveDot} />
							<Text style={styles.featuredKicker}>Latest release</Text>
						</View>
					) : null}
					<Text
						style={isFeatured ? styles.featuredTitle : styles.postTitle}
						numberOfLines={isFeatured ? undefined : 2}
					>
						{post.title}
					</Text>
					<Text
						style={styles.postExcerpt}
						numberOfLines={isFeatured ? undefined : 3}
					>
						{post.excerpt}
					</Text>
					<View style={styles.postFooter}>
						<View style={styles.authorRow}>
							<View style={styles.avatar}>
								<Text style={styles.avatarText}>{post.author.initials}</Text>
							</View>
							<Text style={styles.authorText} numberOfLines={1}>
								{post.author.name} · {post.readTime} min read
							</Text>
						</View>
						{post.version ? (
							<View style={styles.versionPill}>
								<Text style={styles.versionPillText}>v{post.version}</Text>
							</View>
						) : null}
					</View>
				</View>
			</Pressable>
		);
	};

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader title="News" />
				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.scrollContent}
					showsVerticalScrollIndicator={false}
				>
					<View style={styles.hero}>
						<View style={styles.kickerRow}>
							<View style={styles.kickerDot} />
							<Text style={styles.kicker}>CineFinn Newsroom</Text>
						</View>
						<Text style={styles.heroTitle}>
							Everything new at{' '}
							<Text style={styles.heroAccent}>CineFinn.</Text>
						</Text>
						<Text style={styles.heroLede}>
							Release notes, feature announcements and a look behind the scenes.
							A running record of everything that makes your cinema a little
							better.
						</Text>
						<View style={styles.heroStats}>
							<View style={styles.heroStat}>
								<Text style={styles.heroStatValue}>v{latestVersion}</Text>
								<Text style={styles.heroStatLabel}>Latest release</Text>
							</View>
							<View style={styles.heroStatDivider} />
							<View style={styles.heroStat}>
								<Text style={styles.heroStatValue}>{sortedPosts.length}</Text>
								<Text style={styles.heroStatLabel}>Changelog posts</Text>
							</View>
							<View style={styles.heroStatDivider} />
							<View style={styles.heroStat}>
								<Text style={styles.heroStatValue}>
									{counts.feature + counts.improvement}
								</Text>
								<Text style={styles.heroStatLabel}>Features & fixes</Text>
							</View>
						</View>
					</View>

					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						contentContainerStyle={styles.filterRow}
					>
						{FILTERS.map((item) => {
							const active = filter === item.key;
							return (
								<Pressable
									key={item.key}
									accessibilityRole="button"
									accessibilityState={{ selected: active }}
									onPress={() => setFilter(item.key)}
									style={[
										styles.filterChip,
										active && styles.filterChipActive,
									]}
								>
									<Text
										style={[
											styles.filterChipText,
											active && styles.filterChipTextActive,
										]}
									>
										{item.label}
									</Text>
									<Text
										style={[
											styles.filterCount,
											active && styles.filterCountActive,
										]}
									>
										{counts[item.key]}
									</Text>
								</Pressable>
							);
						})}
					</ScrollView>

					{featured ? (
						<View style={styles.section}>{renderPostCard(featured, true)}</View>
					) : null}

					<View style={styles.sectionHeader}>
						<Text style={styles.sectionTitle}>
							{filter === 'all' ? 'All updates' : FILTERS.find((f) => f.key === filter)?.label}
						</Text>
						<Text style={styles.sectionCount}>
							{listPosts.length} {listPosts.length === 1 ? 'post' : 'posts'}
						</Text>
					</View>

					<View style={styles.section}>
						{listPosts.length === 0 ? (
							<View style={styles.emptyCard}>
								<Ionicons
									name="newspaper-outline"
									size={30}
									color={COLORS.mutedLight}
								/>
								<Text style={styles.emptyTitle}>Nothing here yet</Text>
								<Text style={styles.emptyText}>
									There are no posts in this category. Try another filter.
								</Text>
							</View>
						) : (
							listPosts.map((post) => renderPostCard(post))
						)}
					</View>

					<View style={styles.glanceCard}>
						<View style={styles.glanceHeader}>
							<View style={styles.glanceIcon}>
								<Ionicons name="pulse-outline" size={17} color={COLORS.accent} />
							</View>
							<Text style={styles.glanceTitle}>CineFinn at a glance</Text>
						</View>
						<Text style={styles.glanceText}>
							Built for people who care about their library. The v2 client and
							server keep your watch progress, playlists and settings synced in
							real time.
						</Text>
						<View style={styles.glanceStats}>
							<View style={styles.glanceStat}>
								<Text style={styles.glanceStatValue}>v{latestVersion}</Text>
								<Text style={styles.glanceStatLabel}>Server API</Text>
							</View>
							<View style={styles.glanceStat}>
								<Text style={styles.glanceStatValue}>Live</Text>
								<Text style={styles.glanceStatLabel}>Socket sync</Text>
							</View>
							<View style={styles.glanceStat}>
								<Text style={styles.glanceStatValue}>Mobile</Text>
								<Text style={styles.glanceStatLabel}>Native client</Text>
							</View>
						</View>
					</View>
				</ScrollView>
			</SafeAreaView>

			<Modal
				visible={!!selectedPost}
				animationType="slide"
				presentationStyle="pageSheet"
				onRequestClose={() => setSelectedPost(null)}
			>
				<View style={styles.modalRoot}>
					<SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
						<View style={styles.modalHeader}>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Close article"
								onPress={() => setSelectedPost(null)}
								style={styles.modalClose}
							>
								<Ionicons name="close" size={23} color={COLORS.text} />
							</Pressable>
							<Text style={styles.modalHeaderTitle}>Release notes</Text>
							<View style={styles.modalHeaderSpacer} />
						</View>
						{selectedPost ? (
							<ScrollView
								contentContainerStyle={styles.modalContent}
								showsVerticalScrollIndicator={false}
							>
								<View style={styles.modalMetaRow}>
									<CategoryChip category={selectedPost.category} />
									{selectedPost.version ? (
										<View style={styles.versionPill}>
											<Text style={styles.versionPillText}>
												v{selectedPost.version}
											</Text>
										</View>
									) : null}
								</View>
								<Text style={styles.modalTitle}>{selectedPost.title}</Text>
								<Text style={styles.modalExcerpt}>{selectedPost.excerpt}</Text>
								<View style={styles.modalAuthorRow}>
									<View style={[styles.avatar, styles.avatarLarge]}>
										<Text style={styles.avatarText}>
											{selectedPost.author.initials}
										</Text>
									</View>
									<View style={styles.modalAuthorText}>
										<Text style={styles.modalAuthorName}>
											{selectedPost.author.name}
										</Text>
										<Text style={styles.modalAuthorRole}>
											{selectedPost.author.role} ·{' '}
											{formatNewsDate(selectedPost.date)} ·{' '}
											{selectedPost.readTime} min read
										</Text>
									</View>
								</View>

								{selectedPost.highlights.length > 0 ? (
									<View style={styles.highlightsCard}>
										<Text style={styles.highlightsTitle}>Highlights</Text>
										{selectedPost.highlights.map((highlight, index) => (
											<View key={index} style={styles.highlightRow}>
												<View style={styles.highlightDot} />
												<Text style={styles.highlightText}>{highlight}</Text>
											</View>
										))}
									</View>
								) : null}

								{selectedPost.body.map((paragraph, index) => (
									<Text key={index} style={styles.modalParagraph}>
										{paragraph}
									</Text>
								))}
								<Text style={styles.modalEnd}>— The CineFinn team</Text>
							</ScrollView>
						) : null}
					</SafeAreaView>
				</View>
			</Modal>
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: COLORS.bg },
	flex: { flex: 1 },
	scrollContent: { paddingBottom: 40 },
	hero: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
	kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
	kickerDot: {
		width: 7,
		height: 7,
		borderRadius: 4,
		backgroundColor: COLORS.accent,
	},
	kicker: {
		color: COLORS.accent,
		fontSize: 12,
		fontWeight: '800',
		letterSpacing: 1.2,
		textTransform: 'uppercase',
	},
	heroTitle: {
		color: COLORS.text,
		fontSize: 34,
		fontWeight: '900',
		letterSpacing: -0.8,
		lineHeight: 39,
		marginTop: 12,
	},
	heroAccent: { color: COLORS.accent },
	heroLede: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 21,
		marginTop: 12,
	},
	heroStats: {
		flexDirection: 'row',
		alignItems: 'center',
		marginTop: 20,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingVertical: 13,
	},
	heroStat: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
	heroStatValue: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
	heroStatLabel: {
		color: COLORS.muted,
		fontSize: 10.5,
		fontWeight: '600',
		marginTop: 2,
		textAlign: 'center',
	},
	heroStatDivider: { width: 1, height: 30, backgroundColor: COLORS.border },
	filterRow: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 8 },
	filterChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.pill,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 13,
		paddingVertical: 8,
	},
	filterChipActive: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	filterChipText: {
		color: COLORS.textSecondary,
		fontSize: 12.5,
		fontWeight: '700',
	},
	filterChipTextActive: { color: COLORS.white },
	filterCount: {
		color: COLORS.muted,
		fontSize: 11,
		fontWeight: '700',
	},
	filterCountActive: { color: 'rgba(255,255,255,0.8)' },
	section: { paddingHorizontal: 16, gap: 12 },
	sectionHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 18,
		marginTop: 22,
		marginBottom: 10,
	},
	sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
	sectionCount: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
	featuredCard: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
		marginTop: 14,
	},
	postCard: {
		flexDirection: 'row',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	postAccent: { width: 4 },
	postBody: { flex: 1, padding: 15 },
	postMetaRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 8,
	},
	categoryChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	categoryChipText: { fontSize: 10.5, fontWeight: '800' },
	postDate: { color: COLORS.muted, fontSize: 11.5, fontWeight: '600' },
	featuredKickerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		marginTop: 14,
	},
	liveDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: COLORS.accent,
	},
	featuredKicker: {
		color: COLORS.accent,
		fontSize: 11,
		fontWeight: '800',
		letterSpacing: 0.8,
		textTransform: 'uppercase',
	},
	featuredTitle: {
		color: COLORS.text,
		fontSize: 22,
		fontWeight: '900',
		lineHeight: 27,
		letterSpacing: -0.3,
		marginTop: 7,
	},
	postTitle: {
		color: COLORS.text,
		fontSize: 16,
		fontWeight: '800',
		lineHeight: 21,
		marginTop: 10,
	},
	postExcerpt: {
		color: COLORS.mutedLight,
		fontSize: 13,
		lineHeight: 19,
		marginTop: 7,
	},
	postFooter: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10,
		marginTop: 14,
	},
	authorRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 },
	avatar: {
		width: 26,
		height: 26,
		borderRadius: 13,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	avatarLarge: { width: 38, height: 38, borderRadius: 19 },
	avatarText: { color: COLORS.accent, fontSize: 10, fontWeight: '800' },
	authorText: { color: COLORS.mutedLight, fontSize: 11.5, fontWeight: '600', flex: 1 },
	versionPill: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 4,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	versionPillText: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700' },
	pressed: { opacity: 0.78 },
	emptyCard: {
		alignItems: 'center',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 28,
	},
	emptyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800', marginTop: 10 },
	emptyText: {
		color: COLORS.mutedLight,
		fontSize: 13,
		textAlign: 'center',
		marginTop: 5,
		lineHeight: 18,
	},
	glanceCard: {
		marginHorizontal: 16,
		marginTop: 26,
		padding: 18,
		borderRadius: RADIUS.xl,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	glanceHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
	glanceIcon: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	glanceTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
	glanceText: {
		color: COLORS.mutedLight,
		fontSize: 13,
		lineHeight: 19,
		marginTop: 10,
	},
	glanceStats: { flexDirection: 'row', marginTop: 16, gap: 8 },
	glanceStat: {
		flex: 1,
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.md,
		padding: 10,
		alignItems: 'center',
	},
	glanceStatValue: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
	glanceStatLabel: { color: COLORS.muted, fontSize: 10.5, marginTop: 2 },
	modalRoot: { flex: 1, backgroundColor: COLORS.bg },
	modalHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		height: 52,
		paddingHorizontal: 10,
		borderBottomWidth: 1,
		borderBottomColor: COLORS.border,
	},
	modalClose: {
		width: 42,
		height: 42,
		alignItems: 'center',
		justifyContent: 'center',
	},
	modalHeaderTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
	modalHeaderSpacer: { width: 42 },
	modalContent: { padding: 20, paddingBottom: 44 },
	modalMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	modalTitle: {
		color: COLORS.text,
		fontSize: 28,
		fontWeight: '900',
		lineHeight: 34,
		letterSpacing: -0.5,
		marginTop: 14,
	},
	modalExcerpt: {
		color: COLORS.mutedLight,
		fontSize: 15,
		lineHeight: 22,
		marginTop: 10,
	},
	modalAuthorRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		marginTop: 18,
		paddingBottom: 18,
		borderBottomWidth: 1,
		borderBottomColor: COLORS.border,
	},
	modalAuthorText: { flex: 1 },
	modalAuthorName: { color: COLORS.text, fontSize: 13.5, fontWeight: '800' },
	modalAuthorRole: { color: COLORS.muted, fontSize: 11.5, marginTop: 2 },
	highlightsCard: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 15,
		marginTop: 18,
		marginBottom: 8,
	},
	highlightsTitle: {
		color: COLORS.text,
		fontSize: 13,
		fontWeight: '800',
		marginBottom: 10,
		textTransform: 'uppercase',
		letterSpacing: 0.6,
	},
	highlightRow: { flexDirection: 'row', gap: 9, marginBottom: 7 },
	highlightDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: COLORS.accent,
		marginTop: 7,
	},
	highlightText: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19, flex: 1 },
	modalParagraph: {
		color: COLORS.textSecondary,
		fontSize: 14.5,
		lineHeight: 23,
		marginTop: 14,
	},
	modalEnd: {
		color: COLORS.muted,
		fontSize: 13,
		fontStyle: 'italic',
		marginTop: 24,
	},
});
