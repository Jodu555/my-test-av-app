import { Ionicons } from '@expo/vector-icons';
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

import { EpisodeRow } from '@/components/watch/EpisodeRow';
import { SeasonPicker, type MissingSeason } from '@/components/watch/SeasonPicker';
import { Button } from '@/components/ui/Button';
import { COLORS, RADIUS } from '@/constants/theme';
import { episodeCode } from '@/lib/format';
import { watchProgressPercent } from '@/lib/media';
import type {
	DetailedEpisode,
	DetailedSeason,
	ParsedUpdateEntry,
	Season,
	SeasonPickerLayout,
	WatchHistory,
} from '@/types';

export interface MissingEpisodeCard {
	fileName: string;
	episodeIndex?: number;
	seasonIndex?: number;
	language?: string;
}

interface SeasonBrowserProps {
	seasonsMeta: Season[];
	layout: SeasonPickerLayout;
	loadingSeasonUUIDs: Record<string, boolean>;
	selectedSeasonUUID: string;
	onSelectSeason: (uuid: string) => void;
	onPrefetchSeason?: (uuid: string) => void;
	progressBySeason: Record<string, number>;
	selectedSeasonMeta?: Season;
	selectedSeason?: DetailedSeason;
	seasonError: string;
	onRetrySeason: () => void;
	historyByWatchable: Map<string, WatchHistory>;
	currentEntityUUID?: string;
	onSelectEpisode: (episode: DetailedEpisode) => void;
	markingSeason: boolean;
	actionsDisabled: boolean;
	onMarkSeason: (watched: boolean) => void;
	viewMode?: 'list' | 'compact';
	missingSeasons?: MissingSeason[];
	missingEpisodes?: MissingEpisodeCard[];
}

function formatMissingEntry(entry: ParsedUpdateEntry): MissingEpisodeCard {
	const parsed = entry.parsed;
	const rawSeason = parsed?.season ?? parsed?.season_IDX;
	const rawEpisode = parsed?.episode ?? parsed?.episode_IDX;
	const seasonIndex =
		rawSeason !== undefined && rawSeason !== null && Number.isFinite(Number(rawSeason))
			? Number(rawSeason)
			: undefined;
	const episodeIndex =
		rawEpisode !== undefined && rawEpisode !== null && Number.isFinite(Number(rawEpisode))
			? Number(rawEpisode)
			: undefined;
	return {
		fileName: entry.file || parsed?.title || 'Unknown episode',
		episodeIndex,
		seasonIndex,
		language: typeof parsed?.language === 'string' ? parsed.language : undefined,
	};
}

export function deriveMissingUpdateInfo(entries: ParsedUpdateEntry[]): {
	missingSeasons: MissingSeason[];
	missingEpisodes: MissingEpisodeCard[];
} {
	const unknownSeasonCounts = new Map<number, number>();
	const episodes: MissingEpisodeCard[] = [];
	for (const entry of entries) {
		if (entry.parsed?.movie) continue;
		const card = formatMissingEntry(entry);
		if (card.seasonIndex === undefined) {
			const next = (unknownSeasonCounts.get(0) ?? 0) + 1;
			unknownSeasonCounts.set(0, next);
		} else {
			episodes.push(card);
		}
	}
	const missingSeasons: MissingSeason[] = [];
	if ((unknownSeasonCounts.get(0) ?? 0) > 0) {
		missingSeasons.push({ season: 0, episodeCount: unknownSeasonCounts.get(0) ?? 0 });
	}
	return { missingSeasons, missingEpisodes: episodes };
}

export function SeasonBrowser({
	seasonsMeta,
	layout,
	loadingSeasonUUIDs,
	selectedSeasonUUID,
	onSelectSeason,
	onPrefetchSeason,
	progressBySeason,
	selectedSeasonMeta,
	selectedSeason,
	seasonError,
	onRetrySeason,
	historyByWatchable,
	currentEntityUUID,
	onSelectEpisode,
	markingSeason,
	actionsDisabled,
	onMarkSeason,
	viewMode = 'list',
	missingSeasons = [],
	missingEpisodes = [],
}: SeasonBrowserProps) {
	const selectedProgress = progressBySeason[selectedSeasonUUID] ?? 0;
	const episodeCount = selectedSeason
		? selectedSeason.episodes.length
		: Number(selectedSeasonMeta?.episodes ?? 0);
	const headingMeta =
		episodeCount > 0
			? `${episodeCount} ${episodeCount === 1 ? 'episode' : 'episodes'}${
					selectedProgress > 0 ? ` · ${selectedProgress}% watched` : ''
				}`
			: selectedProgress > 0
				? `${selectedProgress}% watched`
				: 'Episodes';
	const actionsBusy = markingSeason || actionsDisabled;

	const currentSeasonMissing = missingEpisodes
		.filter(
			(entry) =>
				selectedSeasonMeta?.season_IDX !== undefined &&
				entry.seasonIndex !== undefined &&
				Number(entry.seasonIndex) === Number(selectedSeasonMeta.season_IDX),
		)
		.filter((entry) => {
			if (entry.episodeIndex === undefined || !selectedSeason) return true;
			return !selectedSeason.episodes.some(
				(episode) => episode.episode_IDX === entry.episodeIndex,
			);
		});

	return (
		<View>
			<SeasonPicker
				layout={layout}
				seasons={seasonsMeta}
				selectedSeasonUUID={selectedSeasonUUID}
				onSelectSeason={onSelectSeason}
				detailedSeasons={selectedSeason ? [selectedSeason] : []}
				loadingSeasonUUIDs={loadingSeasonUUIDs}
				progressBySeason={progressBySeason}
				missingSeasons={missingSeasons}
				onPrefetchSeason={onPrefetchSeason}
			/>

			<View style={styles.toolbar}>
				<View style={styles.heading}>
					<Text style={styles.headingTitle}>
						Season {selectedSeasonMeta?.season_IDX ?? '—'}
					</Text>
					<Text style={styles.headingMeta} numberOfLines={1}>
						{headingMeta}
					</Text>
				</View>
				<View style={styles.actions}>
					{markingSeason ? (
						<ActivityIndicator size="small" color={COLORS.accent} />
					) : null}
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Mark season as watched"
						accessibilityState={{ disabled: actionsBusy, busy: markingSeason }}
						disabled={actionsBusy || !selectedSeasonUUID}
						onPress={() => onMarkSeason(true)}
						style={({ pressed }) => [
							styles.markPill,
							styles.markPillWatched,
							(pressed || actionsBusy) && styles.markPillDim,
						]}
					>
						<Ionicons name="checkmark" size={13} color="#4ade80" />
						<Text style={styles.markTextWatched}>Watched</Text>
					</Pressable>
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Mark season as unwatched"
						accessibilityState={{ disabled: actionsBusy, busy: markingSeason }}
						disabled={actionsBusy || !selectedSeasonUUID}
						onPress={() => onMarkSeason(false)}
						style={({ pressed }) => [
							styles.markPill,
							(pressed || actionsBusy) && styles.markPillDim,
						]}
					>
						<Ionicons name="close" size={13} color={COLORS.mutedLight} />
						<Text style={styles.markText}>Unwatched</Text>
					</Pressable>
				</View>
			</View>

			{seasonError ? (
				<View style={styles.errorCard}>
					<View style={styles.errorIcon}>
						<Ionicons name="alert-circle-outline" size={21} color="#ff6b76" />
					</View>
					<View style={styles.errorBody}>
						<Text style={styles.errorTitle}>Could not load this season</Text>
						<Text style={styles.errorText}>{seasonError}</Text>
					</View>
					<Button title="Retry" variant="secondary" size="sm" onPress={onRetrySeason} />
				</View>
			) : !selectedSeason ? (
				<View style={styles.loadingCard}>
					<ActivityIndicator size="small" color={COLORS.accent} />
					<Text style={styles.loadingText}>
						Loading season{selectedSeasonMeta ? ` ${selectedSeasonMeta.season_IDX}` : ''}…
					</Text>
				</View>
			) : selectedSeason.episodes.length === 0 &&
			  currentSeasonMissing.length === 0 ? (
				<View style={styles.emptyCard}>
					<Ionicons name="tv-outline" size={24} color={COLORS.muted} />
					<Text style={styles.emptyTitle}>No episodes available</Text>
					<Text style={styles.emptyText}>
						This season does not have any playable episodes yet.
					</Text>
				</View>
			) : (
				<>
					{viewMode === 'compact' ? (
						<View style={styles.compactGrid}>
							{[...selectedSeason.episodes]
								.sort((a, b) => a.episode_IDX - b.episode_IDX)
								.map((episode) => {
									const entry = historyByWatchable.get(episode.UUID);
									const progress = Math.round(
										watchProgressPercent(entry?.watchTime, episode.watchableEntitys),
									);
									const watched = progress > 90;
									const current = currentEntityUUID === episode.UUID;
									return (
										<Pressable
											key={episode.UUID}
											accessibilityRole="button"
											accessibilityLabel={`Episode ${episode.episode_IDX}${
												watched
													? ', watched'
													: progress > 0
														? `, ${progress}% watched`
														: ''
											}`}
											accessibilityState={{ selected: current }}
											onPress={() => onSelectEpisode(episode)}
											style={({ pressed }) => [
												styles.compactCard,
												current && styles.compactCardCurrent,
												watched && !current && styles.compactCardWatched,
												pressed && styles.compactCardPressed,
											]}
										>
											<View style={styles.compactTop}>
												<Text
													style={[
														styles.compactCode,
														current && styles.compactCodeCurrent,
													]}
													numberOfLines={1}
												>
													{episodeCode(episode.season_IDX, episode.episode_IDX)}
												</Text>
												{current ? (
													<Ionicons
														name="play-circle"
														size={18}
														color={COLORS.white}
													/>
												) : watched ? (
													<Ionicons
														name="checkmark-circle"
														size={17}
														color={COLORS.success}
													/>
												) : null}
											</View>
											<Text
												style={[
													styles.compactNumber,
													current && styles.compactNumberCurrent,
												]}
											>
												EP {episode.episode_IDX}
											</Text>
											<Text
												style={[
													styles.compactMeta,
													current && styles.compactMetaCurrent,
												]}
												numberOfLines={1}
											>
												{watched
													? 'Watched'
													: progress > 0
														? `${Math.min(99, progress)}% watched`
														: `${episode.watchableEntitys.length} ${
																episode.watchableEntitys.length === 1
																	? 'track'
																	: 'tracks'
															}`}
											</Text>
											{progress > 0 && !watched ? (
												<View style={styles.compactTrack}>
													<View
														style={[
															styles.compactFill,
															{
																width: `${Math.max(5, Math.min(100, progress))}%` as `${number}%`,
															},
														]}
													/>
												</View>
											) : null}
										</Pressable>
									);
								})}

							{currentSeasonMissing.map((entry, index) => (
								<View
									key={`missing-ep-${entry.fileName}-${index}`}
									style={[styles.compactCard, styles.missingEpisodeCard]}
								>
									<View style={styles.compactTop}>
										<Text style={styles.missingEpisodeCode} numberOfLines={1}>
											{entry.episodeIndex !== undefined
												? episodeCode(
														entry.seasonIndex ?? selectedSeasonMeta?.season_IDX ?? 0,
														entry.episodeIndex,
													)
												: 'MISSING'}
										</Text>
										<Ionicons
											name="alert-circle-outline"
											size={17}
											color={COLORS.warning}
										/>
									</View>
									<Text style={styles.missingEpisodeTitle} numberOfLines={2}>
										{entry.fileName}
									</Text>
									<Text style={styles.missingEpisodeMeta} numberOfLines={1}>
										Not in library{entry.language ? ` · ${entry.language}` : ''}
									</Text>
								</View>
							))}
						</View>
					) : (
						<View style={styles.list}>
							{[...selectedSeason.episodes]
								.sort((a, b) => a.episode_IDX - b.episode_IDX)
								.map((episode) => {
									const entry = historyByWatchable.get(episode.UUID);
									const progress = watchProgressPercent(
										entry?.watchTime,
										episode.watchableEntitys,
									);
									return (
										<EpisodeRow
											key={episode.UUID}
											episode={episode}
											progress={progress}
											current={currentEntityUUID === episode.UUID}
											onPress={() => onSelectEpisode(episode)}
										/>
									);
								})}
							{currentSeasonMissing.map((entry, index) => (
								<View
									key={`missing-ep-row-${entry.fileName}-${index}`}
									style={styles.missingEpisodeRow}
								>
									<View style={styles.missingEpisodeIcon}>
										<Ionicons
											name="alert-circle-outline"
											size={19}
											color={COLORS.warning}
										/>
									</View>
									<View style={styles.missingEpisodeRowBody}>
										<Text style={styles.missingEpisodeRowTitle} numberOfLines={1}>
											{entry.episodeIndex !== undefined
												? `Episode ${entry.episodeIndex}`
												: 'Missing episode'}
											{entry.language ? ` · ${entry.language}` : ''}
										</Text>
										<Text style={styles.missingEpisodeRowFile} numberOfLines={1}>
											{entry.fileName} · not in library
										</Text>
									</View>
								</View>
							))}
						</View>
					)}
				</>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		flexWrap: 'wrap',
		gap: 9,
		marginHorizontal: 16,
		marginTop: 16,
	},
	heading: {
		flexShrink: 1,
		minWidth: 100,
	},
	headingTitle: {
		color: COLORS.text,
		fontSize: 17,
		fontWeight: '800',
		letterSpacing: -0.2,
	},
	headingMeta: {
		color: COLORS.mutedLight,
		fontSize: 12,
		marginTop: 2,
	},
	actions: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
	},
	markPill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		height: 32,
		paddingHorizontal: 9,
		borderRadius: 9,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	markPillWatched: {
		borderColor: 'rgba(34, 197, 94, 0.34)',
		backgroundColor: COLORS.successSoft,
	},
	markPillDim: {
		opacity: 0.5,
	},
	markText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		fontWeight: '700',
	},
	markTextWatched: {
		color: '#4ade80',
		fontSize: 11.5,
		fontWeight: '700',
	},
	list: {
		paddingHorizontal: 16,
		marginTop: 12,
	},
	compactGrid: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 9,
		paddingHorizontal: 16,
		marginTop: 12,
	},
	compactCard: {
		flexGrow: 1,
		flexBasis: '30%',
		minWidth: 102,
		minHeight: 107,
		padding: 11,
		borderRadius: 14,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	compactCardCurrent: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	compactCardWatched: {
		backgroundColor: 'rgba(34,197,94,0.08)',
		borderColor: 'rgba(34,197,94,0.28)',
	},
	compactCardPressed: {
		opacity: 0.76,
	},
	compactTop: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 4,
	},
	compactCode: {
		flexShrink: 1,
		color: COLORS.mutedLight,
		fontSize: 9.5,
		fontWeight: '800',
		letterSpacing: 0.3,
	},
	compactCodeCurrent: {
		color: 'rgba(255,255,255,0.82)',
	},
	compactNumber: {
		color: COLORS.text,
		fontSize: 17,
		fontWeight: '800',
		marginTop: 7,
	},
	compactNumberCurrent: {
		color: COLORS.white,
	},
	compactMeta: {
		color: COLORS.mutedLight,
		fontSize: 10.5,
		fontWeight: '600',
		marginTop: 3,
	},
	compactMetaCurrent: {
		color: 'rgba(255,255,255,0.82)',
	},
	compactTrack: {
		height: 3,
		borderRadius: 2,
		backgroundColor: COLORS.surfaceRaised,
		overflow: 'hidden',
		marginTop: 7,
	},
	compactFill: {
		height: '100%',
		borderRadius: 2,
		backgroundColor: COLORS.success,
	},
	missingEpisodeCard: {
		backgroundColor: COLORS.warningSoft,
		borderColor: COLORS.warningBorder,
	},
	missingEpisodeCode: {
		color: COLORS.warningLight,
		fontSize: 9.5,
		fontWeight: '800',
		letterSpacing: 0.3,
	},
	missingEpisodeTitle: {
		color: COLORS.warningLight,
		fontSize: 11.5,
		fontWeight: '700',
		marginTop: 7,
	},
	missingEpisodeMeta: {
		color: COLORS.mutedLight,
		fontSize: 10,
		marginTop: 3,
	},
	missingEpisodeRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		padding: 11,
		marginTop: 8,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.warningSoft,
		borderWidth: 1,
		borderColor: COLORS.warningBorder,
	},
	missingEpisodeIcon: {
		width: 36,
		height: 36,
		borderRadius: 10,
		backgroundColor: COLORS.warningSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	missingEpisodeRowBody: {
		flex: 1,
		minWidth: 0,
	},
	missingEpisodeRowTitle: {
		color: COLORS.warningLight,
		fontSize: 13,
		fontWeight: '700',
	},
	missingEpisodeRowFile: {
		color: COLORS.mutedLight,
		fontSize: 11,
		marginTop: 2,
	},
	errorCard: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		marginHorizontal: 16,
		marginTop: 12,
		padding: 12,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: 'rgba(229, 9, 26, 0.3)',
	},
	errorIcon: {
		width: 38,
		height: 38,
		borderRadius: 11,
		backgroundColor: COLORS.dangerSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	errorBody: {
		flex: 1,
		minWidth: 0,
	},
	errorTitle: {
		color: COLORS.text,
		fontSize: 13,
		fontWeight: '700',
	},
	errorText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		lineHeight: 16,
		marginTop: 2,
	},
	loadingCard: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 9,
		marginHorizontal: 16,
		marginTop: 12,
		paddingVertical: 28,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	loadingText: {
		color: COLORS.mutedLight,
		fontSize: 13,
		fontWeight: '600',
	},
	emptyCard: {
		alignItems: 'center',
		gap: 6,
		marginHorizontal: 16,
		marginTop: 12,
		paddingHorizontal: 20,
		paddingVertical: 26,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	emptyTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '700',
	},
	emptyText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		textAlign: 'center',
	},
});
