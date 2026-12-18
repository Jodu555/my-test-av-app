import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
	FlatList,
	Pressable,
	RefreshControl,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StackHeader } from '@/components/StackHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { episodeCode, formatRuntime } from '@/lib/format';
import {
	defaultPreviewImageUrl,
	placeholderCover,
	seriesCoverUrl,
} from '@/lib/media';
import type { FrontendSeries, WatchHistoryWithDetails } from '@/types';

type HistoryView = 'series' | 'entities';

interface SeriesWatchSummary {
	kind: 'series';
	series_UUID: string;
	watchedCount: number;
	totalCount: number;
	percentage: number;
	totalWatchTime: number;
	lastWatchedAt: number;
}

interface EntityWatchSummary extends WatchHistoryWithDetails {
	kind: 'entity';
	progressPercentage: number;
}

type HistoryItem = SeriesWatchSummary | EntityWatchSummary;

function entryTimestamp(entry: WatchHistoryWithDetails): number {
	return entry.updated_at ?? entry.created_at ?? 0;
}

function SmartImage({
	candidates,
	style,
}: {
	candidates: string[];
	style: object;
}) {
	const [candidateIndex, setCandidateIndex] = useState(0);
	const uri = candidates[Math.min(candidateIndex, candidates.length - 1)];

	useEffect(() => {
		setCandidateIndex(0);
	}, [candidates]);

	return (
		<Image
			source={{ uri }}
			style={style}
			contentFit="cover"
			transition={180}
			cachePolicy="disk"
			onError={() =>
				setCandidateIndex((current) =>
					Math.min(current + 1, Math.max(0, candidates.length - 1)),
				)
			}
		/>
	);
}

function SeriesHistoryCard({
	item,
	series,
	token,
	onPress,
}: {
	item: SeriesWatchSummary;
	series: FrontendSeries | undefined;
	token: string;
	onPress: () => void;
}) {
	const title = series?.title || series?.infos?.title || 'Unknown series';
	const cover = series ? seriesCoverUrl(series, token) : placeholderCover(item.series_UUID);
	const candidates = [cover, placeholderCover(item.series_UUID)].filter(Boolean);
	const percentage = Math.max(0, Math.min(100, item.percentage));

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={`Open ${title}, ${item.watchedCount} of ${item.totalCount} watched`}
			onPress={onPress}
			style={({ pressed }) => [styles.gridCard, pressed && styles.cardPressed]}
		>
			<View style={styles.coverWrap}>
				<SmartImage candidates={candidates} style={styles.cover} />
				<View style={styles.coverShade} pointerEvents="none" />
				<View style={styles.cardProgressTrack} pointerEvents="none">
					<View
						style={[
							styles.cardProgressFill,
							{ width: `${percentage}%` as `${number}%` },
						]}
					/>
				</View>
			</View>
			<View style={styles.cardBody}>
				<Text style={styles.cardTitle} numberOfLines={2}>
					{title}
				</Text>
				<View style={styles.metaLine}>
					<Ionicons name="checkmark-circle-outline" size={13} color={COLORS.mutedLight} />
					<Text style={styles.metaText} numberOfLines={1}>
						{item.watchedCount} / {item.totalCount} watched
					</Text>
				</View>
				{item.percentage > 0 ? (
					<Text style={styles.percentText}>{percentage}% complete</Text>
				) : null}
			</View>
		</Pressable>
	);
}

function EntityHistoryCard({
	item,
	series,
	token,
	onPress,
}: {
	item: EntityWatchSummary;
	series: FrontendSeries | undefined;
	token: string;
	onPress: () => void;
}) {
	const isMovie = item.watchable_UUID.startsWith('MO-');
	const title = series?.title || series?.infos?.title || 'Unknown series';
	const seriesFallback = series
		? seriesCoverUrl(series, token)
		: placeholderCover(item.series_UUID);
	const preview =
		!isMovie && token
			? defaultPreviewImageUrl(item.series_UUID, item.watchable_UUID, token)
			: null;
	const candidates = [
		preview,
		seriesFallback,
		placeholderCover(`${item.series_UUID}-${item.watchable_UUID}`),
	].filter(Boolean) as string[];

	const percent = isMovie
		? item.progressPercentage
		: item.progressPercentage;
	const label = isMovie
		? item.movie_IDX > 0
			? `Movie ${item.movie_IDX}`
			: 'Movie'
		: item.season_IDX > 0 && item.episode_IDX > 0
			? episodeCode(item.season_IDX, item.episode_IDX)
			: 'Episode';
	const watched = percent >= 80;

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={`Open ${title}, ${label}`}
			onPress={onPress}
			style={({ pressed }) => [styles.gridCard, pressed && styles.cardPressed]}
		>
			<View style={[styles.coverWrap, styles.entityCoverWrap]}>
				<SmartImage candidates={candidates} style={styles.cover} />
				<View style={styles.coverShade} pointerEvents="none" />
				<View style={styles.entityBadge} pointerEvents="none">
					<Text style={styles.entityBadgeText}>{label}</Text>
				</View>
				<View style={styles.cardProgressTrack} pointerEvents="none">
					<View
						style={[
							styles.cardProgressFill,
							watched && styles.cardProgressFillWatched,
							{ width: `${Math.max(0, Math.min(100, percent))}%` as `${number}%` },
						]}
					/>
				</View>
			</View>
			<View style={styles.cardBody}>
				<Text style={styles.cardTitle} numberOfLines={2}>
					{title}
				</Text>
				<Text style={styles.metaText} numberOfLines={1}>
					{formatRuntime(Math.max(0, item.watchTime))} /{' '}
					{item.runtime > 0 ? formatRuntime(item.runtime) : 'N/A'}
				</Text>
			</View>
		</Pressable>
	);
}

export default function HistoryScreen() {
	const router = useRouter();

	const allHistory = useStore((state) => state.allHistory);
	const allHistoryLoading = useStore((state) => state.allHistoryLoading);
	const allHistoryError = useStore((state) => state.allHistoryError);
	const fetchAllHistory = useStore((state) => state.fetchAllHistory);
	const seriesByUUID = useStore((state) => state.seriesByUUID);
	const seriesError = useStore((state) => state.seriesError);
	const fetchSeries = useStore((state) => state.fetchSeries);
	const authToken = useStore((state) => state.authToken);

	const [view, setView] = useState<HistoryView>('series');
	const [refreshing, setRefreshing] = useState(false);
	const [requested, setRequested] = useState(false);

	useFocusEffect(
		useCallback(() => {
			setRequested(true);
			void fetchAllHistory();
			void fetchSeries();
		}, [fetchAllHistory, fetchSeries]),
	);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await Promise.all([fetchAllHistory(), fetchSeries()]);
		setRefreshing(false);
	}, [fetchAllHistory, fetchSeries]);

	const seriesItems = useMemo<SeriesWatchSummary[]>(() => {
		const grouped = new Map<string, WatchHistoryWithDetails[]>();
		for (const entry of allHistory) {
			const current = grouped.get(entry.series_UUID);
			if (current) current.push(entry);
			else grouped.set(entry.series_UUID, [entry]);
		}

		const result: SeriesWatchSummary[] = [];
		grouped.forEach((entries, seriesUUID) => {
			const totalWatchTime = entries.reduce((sum, item) => sum + item.watchTime, 0);
			const watchedCount = entries.filter((item) => {
				const runtime = item.runtime > 0 ? item.runtime : 600;
				return item.watchTime >= runtime * 0.8;
			}).length;
			const series = seriesByUUID[seriesUUID];
			const totalCount = series
				? series.seasons.reduce((sum, season) => sum + (Number(season.episodes) || 0), 0) +
					series.movies.length
				: 0;
			result.push({
				kind: 'series',
				series_UUID: seriesUUID,
				watchedCount,
				totalCount,
				percentage: totalCount > 0 ? Math.round((watchedCount / totalCount) * 100) : 0,
				totalWatchTime,
				lastWatchedAt: Math.max(0, ...entries.map(entryTimestamp)),
			});
		});
		return result.sort((a, b) => b.totalWatchTime - a.totalWatchTime);
	}, [allHistory, seriesByUUID]);

	const entityItems = useMemo<EntityWatchSummary[]>(
		() =>
			allHistory
				.map((item) => ({
					...item,
					kind: 'entity' as const,
					progressPercentage:
						item.runtime > 0
							? Math.min(
									100,
									Math.max(0, Math.round((item.watchTime / item.runtime) * 100)),
								)
							: 0,
				}))
				.sort((a, b) => b.watchTime - a.watchTime),
		[allHistory],
	);

	const displayItems: HistoryItem[] = view === 'series' ? seriesItems : entityItems;

	const uniqueSeriesCount = seriesItems.length;
	const initialLoading = !requested || (allHistoryLoading && allHistory.length === 0);
	const initialError =
		requested && !allHistoryLoading && !!allHistoryError && allHistory.length === 0;

	const openSeries = (seriesUUID: string) => {
		router.push({ pathname: '/watch/[uuid]', params: { uuid: seriesUUID } });
	};

	const renderItem = ({ item }: { item: HistoryItem }) =>
		item.kind === 'series' ? (
			<SeriesHistoryCard
				item={item}
				series={seriesByUUID[item.series_UUID]}
				token={authToken}
				onPress={() => openSeries(item.series_UUID)}
			/>
		) : (
			<EntityHistoryCard
				item={item}
				series={seriesByUUID[item.series_UUID]}
				token={authToken}
				onPress={() => router.push({
					pathname: '/watch/[uuid]',
					params: { uuid: item.series_UUID, [item.watchable_UUID.startsWith('MO-') ? 'movie' : 'episode']: item.watchable_UUID },
				})}
			/>
		);

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader title="Watch history" />

				<View style={styles.intro}>
					<View style={styles.introRow}>
						<View style={styles.introText}>
							<Text style={styles.introTitle}>Pick up where you left off</Text>
							<Text style={styles.introSubtitle}>
								{allHistory.length > 0
									? `${allHistory.length} ${
											allHistory.length === 1 ? 'entry' : 'entries'
										} across ${uniqueSeriesCount} ${
											uniqueSeriesCount === 1 ? 'series' : 'series'
										}`
									: 'Your progress on episodes and movies appears here.'}
							</Text>
						</View>
						<View style={styles.introIcon}>
							<Ionicons name="time-outline" size={22} color={COLORS.accent} />
						</View>
					</View>

					<View style={styles.toggleRow}>
						<View style={styles.toggleGroup}>
							{(
								[
									{ key: 'series' as const, label: 'Series', icon: 'tv-outline' as const },
									{
										key: 'entities' as const,
										label: 'Entities',
										icon: 'film-outline' as const,
									},
								]
							).map((option) => {
								const active = view === option.key;
								return (
									<Pressable
										key={option.key}
										accessibilityRole="button"
										accessibilityState={{ selected: active }}
										accessibilityLabel={`Show ${option.label}`}
										onPress={() => setView(option.key)}
										style={[
											styles.toggleButton,
											active && styles.toggleButtonActive,
										]}
									>
										<Ionicons
											name={option.icon}
											size={15}
											color={active ? COLORS.white : COLORS.textSecondary}
										/>
										<Text
											style={[
												styles.toggleLabel,
												active && styles.toggleLabelActive,
											]}
										>
											{option.label}
										</Text>
										<Text
											style={[
												styles.toggleCount,
												active && styles.toggleCountActive,
											]}
										>
											{option.key === 'series'
												? seriesItems.length
												: entityItems.length}
										</Text>
									</Pressable>
								);
							})}
						</View>
					</View>
				</View>

				{initialLoading ? (
					<LoadingView message="Loading watch history…" />
				) : initialError ? (
					<ErrorView
						title="Could not load watch history"
						message={allHistoryError}
						onRetry={() => fetchAllHistory()}
					/>
				) : (
					<FlatList
						data={displayItems}
						key={view}
						numColumns={2}
						keyExtractor={(item) =>
							item.kind === 'series' ? `series-${item.series_UUID}` : item.UUID
						}
						renderItem={renderItem}
						columnWrapperStyle={styles.columnWrapper}
						showsVerticalScrollIndicator={false}
						contentContainerStyle={[
							styles.listContent,
							displayItems.length === 0 && styles.emptyListContent,
						]}
						refreshControl={
							<RefreshControl
								refreshing={refreshing}
								onRefresh={handleRefresh}
								tintColor={COLORS.accent}
								colors={[COLORS.accent]}
								progressBackgroundColor={COLORS.surface}
							/>
						}
						ListHeaderComponent={
							<>
								{allHistoryError && allHistory.length > 0 ? (
									<View style={styles.inlineError}>
										<Ionicons
											name="alert-circle-outline"
											size={17}
											color="#ff6b76"
										/>
										<Text style={styles.inlineErrorText}>
											{allHistoryError}
										</Text>
										<Button
											title="Retry"
											variant="secondary"
											size="sm"
											onPress={() => fetchAllHistory()}
										/>
									</View>
								) : null}
								{seriesError && allHistory.length > 0 ? (
									<View style={styles.inlineWarning}>
										<Ionicons
											name="information-circle-outline"
											size={16}
											color={COLORS.warning}
										/>
										<Text style={styles.inlineWarningText}>
											Some titles could not be matched to the library.
										</Text>
									</View>
								) : null}
								{displayItems.length > 0 ? (
									<Text style={styles.sectionTitle}>
										{view === 'series'
											? `Series (${seriesItems.length})`
											: `Episodes & Movies (${entityItems.length})`}
									</Text>
								) : null}
							</>
						}
						ListEmptyComponent={
							allHistory.length === 0 ? (
								<EmptyState
									icon="time-outline"
									title="No watch history yet"
									description="Start an episode or movie and your progress will show up here so you can jump back in anytime."
									actionLabel="Browse library"
									actionIcon="compass-outline"
									onAction={() => router.dismissTo('/browse')}
								/>
							) : (
								<EmptyState
									icon={view === 'series' ? 'tv-outline' : 'film-outline'}
									title={
										view === 'series'
											? 'No watched series yet'
											: 'No watched episodes or movies yet'
									}
									description="Try another view or explore more titles to start watching."
									actionLabel="Show series"
									actionIcon="tv-outline"
									onAction={() => setView('series')}
								/>
							)
						}
					/>
				)}
			</SafeAreaView>
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: COLORS.bg,
	},
	flex: {
		flex: 1,
	},
	intro: {
		paddingTop: 6,
		paddingBottom: 4,
	},
	introRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		paddingHorizontal: 16,
	},
	introText: {
		flex: 1,
	},
	introTitle: {
		color: COLORS.text,
		fontSize: 20,
		fontWeight: '800',
		letterSpacing: -0.2,
	},
	introSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 17,
		marginTop: 3,
	},
	introIcon: {
		width: 46,
		height: 46,
		borderRadius: 14,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	toggleRow: {
		paddingHorizontal: 16,
		paddingTop: 14,
	},
	toggleGroup: {
		flexDirection: 'row',
		gap: 4,
		padding: 3,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	toggleButton: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 7,
		height: 38,
		borderRadius: RADIUS.md,
	},
	toggleButtonActive: {
		backgroundColor: COLORS.accent,
	},
	toggleLabel: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '700',
	},
	toggleLabelActive: {
		color: COLORS.white,
	},
	toggleCount: {
		color: COLORS.muted,
		fontSize: 11,
		fontWeight: '700',
	},
	toggleCountActive: {
		color: 'rgba(255,255,255,0.8)',
	},
	listContent: {
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 32,
	},
	emptyListContent: {
		flexGrow: 1,
	},
	columnWrapper: {
		gap: 12,
	},
	sectionTitle: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '700',
		marginBottom: 10,
		marginTop: 4,
	},
	gridCard: {
		flex: 1,
		marginBottom: 14,
		borderRadius: RADIUS.lg,
		overflow: 'hidden',
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	cardPressed: {
		opacity: 0.85,
		transform: [{ scale: 0.98 }],
	},
	coverWrap: {
		width: '100%',
		height: 190,
		backgroundColor: COLORS.surfaceAlt,
	},
	entityCoverWrap: {
		height: 130,
	},
	cover: {
		width: '100%',
		height: '100%',
	},
	coverShade: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: 'rgba(5, 5, 15, 0.14)',
	},
	cardProgressTrack: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: 4,
		backgroundColor: 'rgba(255,255,255,0.22)',
	},
	cardProgressFill: {
		height: '100%',
		backgroundColor: COLORS.accent,
	},
	cardProgressFillWatched: {
		backgroundColor: '#4ade80',
	},
	entityBadge: {
		position: 'absolute',
		top: 8,
		left: 8,
		paddingHorizontal: 7,
		paddingVertical: 3,
		borderRadius: 6,
		backgroundColor: 'rgba(5,5,15,0.78)',
	},
	entityBadgeText: {
		color: COLORS.white,
		fontSize: 10,
		fontWeight: '800',
		letterSpacing: 0.2,
	},
	cardBody: {
		padding: 10,
		gap: 5,
	},
	cardTitle: {
		color: COLORS.text,
		fontSize: 13.5,
		fontWeight: '700',
		lineHeight: 17,
	},
	metaLine: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
	},
	metaText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		fontWeight: '600',
		flexShrink: 1,
	},
	percentText: {
		color: COLORS.accent,
		fontSize: 10.5,
		fontWeight: '700',
	},
	inlineError: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginBottom: 10,
		padding: 10,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	inlineErrorText: {
		flex: 1,
		color: COLORS.textSecondary,
		fontSize: 12,
	},
	inlineWarning: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
		marginBottom: 10,
		padding: 9,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	inlineWarningText: {
		flex: 1,
		color: COLORS.mutedLight,
		fontSize: 11.5,
	},
});
