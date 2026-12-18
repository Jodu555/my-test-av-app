import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
	ActivityIndicator,
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	type LayoutChangeEvent,
} from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import type { DetailedSeason, Season, SeasonPickerLayout } from '@/types';

export interface MissingSeason {
	season: number;
	episodeCount: number;
}

interface SeasonPickerProps {
	layout: SeasonPickerLayout;
	seasons: Season[];
	selectedSeasonUUID: string;
	onSelectSeason: (uuid: string) => void;
	detailedSeasons?: DetailedSeason[];
	loadingSeasonUUIDs?: Record<string, boolean>;
	progressBySeason?: Record<string, number>;
	missingSeasons?: MissingSeason[];
	onPrefetchSeason?: (uuid: string) => void;
	onEndReached?: () => void;
}

function clampProgress(value: number | undefined): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
	return Math.max(0, Math.min(100, Math.round(value)));
}

function episodeCount(count: number) {
	return `${count} ${count === 1 ? 'episode' : 'episodes'}`;
}

function seasonLabel(season: Season, count: number, progress: number) {
	return `Season ${season.season_IDX}, ${episodeCount(count)}${progress > 0 ? `, ${progress}% watched` : ''}`;
}

export function SeasonPicker({
	layout,
	seasons,
	selectedSeasonUUID,
	onSelectSeason,
	detailedSeasons = [],
	loadingSeasonUUIDs = {},
	progressBySeason = {},
	missingSeasons = [],
	onPrefetchSeason,
	onEndReached,
}: SeasonPickerProps) {
	const [dropdownOpen, setDropdownOpen] = useState(false);
	const scrollRef = useRef<ScrollView>(null);
	const [viewportWidth, setViewportWidth] = useState(0);
	const [contentWidth, setContentWidth] = useState(0);
	const scrollX = useRef(0);
	const [edges, setEdges] = useState({ left: false, right: false });
	const positions = useRef(new Map<string, { x: number; width: number }>());
	const trackPosition = (uuid: string) => (event: LayoutChangeEvent) => {
		const { x, width } = event.nativeEvent.layout;
		positions.current.set(`${layout}:${uuid}`, { x, width });
	};

	const ordered = useMemo(
		() => [...seasons].sort((a, b) => a.season_IDX - b.season_IDX),
		[seasons],
	);
	const detailedByUUID = useMemo(() => {
		const map = new Map<string, DetailedSeason>();
		for (const season of detailedSeasons) map.set(season.UUID, season);
		return map;
	}, [detailedSeasons]);

	const selectedSeason = ordered.find((season) => season.UUID === selectedSeasonUUID);
	useEffect(() => {
		if (!viewportWidth || !contentWidth || (layout !== 'timeline' && layout !== 'pills')) return;
		const frame = requestAnimationFrame(() => {
			const active = positions.current.get(`${layout}:${selectedSeasonUUID}`);
			const max = Math.max(0, contentWidth - viewportWidth);
			let target = Math.min(max, scrollX.current);
			if (active && (active.x < target + 32 || active.x + active.width > target + viewportWidth - 32)) {
				target = Math.min(max, Math.max(0, active.x + (active.width - viewportWidth) / 2));
			}
			scrollRef.current?.scrollTo({ x: target, animated: true });
			setEdges({ left: target > 8, right: target < max - 8 });
		});
		return () => cancelAnimationFrame(frame);
	}, [layout, selectedSeasonUUID, contentWidth, viewportWidth]);

	const scrollRail = (direction: 1 | -1) => {
		const amount = Math.max(160, viewportWidth * 0.72);
		const target = Math.max(0, Math.min(contentWidth - viewportWidth, scrollX.current + direction * amount));
		scrollRef.current?.scrollTo({ x: target, animated: true });
	};

	const handleRailScroll = (x: number) => {
		scrollX.current = x;
		const left = x > 8;
		const right = x + viewportWidth < contentWidth - 8;
		if (edges.left !== left || edges.right !== right) setEdges({ left, right });
		if (
			onEndReached &&
			contentWidth > viewportWidth &&
			x + viewportWidth >= contentWidth - 48
		) {
			onEndReached();
		}
	};

	const rail = (children: ReactNode) => (
		<View style={styles.railShell}>
			<ScrollView
				ref={scrollRef}
				horizontal
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={layout === 'timeline' ? styles.timelineContent : styles.pillsContent}
				onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
				onContentSizeChange={setContentWidth}
				onScroll={(event) => handleRailScroll(event.nativeEvent.contentOffset.x)}
				scrollEventThrottle={16}
			>
				{children}
			</ScrollView>
			{edges.left && (
				<Pressable accessibilityRole="button" accessibilityLabel="Scroll seasons left"
					onPress={() => scrollRail(-1)} style={[styles.railArrow, styles.railArrowLeft]}>
					<Ionicons name="chevron-back" size={18} color={COLORS.text} />
				</Pressable>
			)}
			{edges.right && (
				<Pressable accessibilityRole="button" accessibilityLabel="Scroll seasons right"
					onPress={() => scrollRail(1)} style={[styles.railArrow, styles.railArrowRight]}>
					<Ionicons name="chevron-forward" size={18} color={COLORS.text} />
				</Pressable>
			)}
		</View>
	);

	const renderProgress = (uuid: string, active = false, width = true) => {
		const progress = clampProgress(progressBySeason[uuid]);
		if (progress <= 0) return null;
		const complete = progress >= 100;
		return (
			<View
				style={[
					styles.progressTrack,
					active && styles.progressTrackActive,
					!width && styles.progressTrackFlex,
				]}
			>
				<View
					style={[
						styles.progressFill,
						complete && styles.progressFillComplete,
						active && styles.progressFillActive,
						{ width: `${Math.max(4, progress)}%` as `${number}%` },
					]}
				/>
			</View>
		);
	};

	const renderLoadingOrCheck = (uuid: string, active = false) => {
		if (loadingSeasonUUIDs[uuid]) {
			return (
				<ActivityIndicator
					size="small"
					color={active ? COLORS.white : COLORS.accent}
					style={styles.spinner}
				/>
			);
		}
		const progress = clampProgress(progressBySeason[uuid]);
		if (progress >= 100) {
			return (
				<Ionicons
					name="checkmark-circle"
					size={15}
					color={active ? COLORS.white : COLORS.success}
				/>
			);
		}
		return null;
	};

	const getCount = (season: Season): number => {
		const detailed = detailedByUUID.get(season.UUID);
		if (detailed) return detailed.episodes.length;
		return Number(season.episodes) || 0;
	};

	const getIsLoading = (season: Season): boolean => Boolean(loadingSeasonUUIDs[season.UUID]);

	const missingCards = (compact = false) =>
		missingSeasons.map((missing) => (
			<View
				key={`missing-${missing.season}`}
				accessibilityLabel={`Missing season ${missing.season}, ${episodeCount(missing.episodeCount)}`}
				style={[styles.missing, compact && styles.missingCompact]}
			>
				<Ionicons name="alert-circle-outline" size={15} color={COLORS.warning} />
				<View style={styles.missingTextWrap}>
					<Text style={styles.missingTitle} numberOfLines={1}>
						Missing Season {missing.season}
					</Text>
					<Text style={styles.missingMeta} numberOfLines={1}>
						{missing.episodeCount} {missing.episodeCount === 1 ? 'episode' : 'episodes'}
					</Text>
				</View>
			</View>
		));

	// ── Dropdown ───────────────────────────────────────────────────────────
	if (layout === 'dropdown') {
		const activeLoading = selectedSeason ? getIsLoading(selectedSeason) : false;
		return (
			<View style={styles.container}>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Change season"
					onPress={() => setDropdownOpen(true)}
					style={({ pressed }) => [styles.dropdownButton, pressed && styles.pressed]}
				>
					<View style={styles.dropdownTextWrap}>
						<Text style={styles.dropdownValue} numberOfLines={1}>
							{selectedSeason
								? `Season ${selectedSeason.season_IDX} (${episodeCount(getCount(selectedSeason))})`
								: 'Choose a season'}
						</Text>
						<Text style={styles.dropdownHint} numberOfLines={1}>
							{activeLoading
								? 'Loading…'
								: missingSeasons.length > 0
									? `${missingSeasons.length} missing ${missingSeasons.length === 1 ? 'season' : 'seasons'}`
									: 'Change seasons'}
						</Text>
					</View>
					{activeLoading ? <ActivityIndicator size="small" color={COLORS.accent} /> : null}
					<Ionicons name="chevron-down" size={18} color={COLORS.textSecondary} />
				</Pressable>

				<Modal
					visible={dropdownOpen}
					transparent
					animationType="fade"
					statusBarTranslucent
					onRequestClose={() => setDropdownOpen(false)}
				>
					<View style={styles.dropdownModalRoot}>
						<Pressable
							style={StyleSheet.absoluteFill}
							accessibilityLabel="Close season list"
							onPress={() => setDropdownOpen(false)}
						/>
						<View style={styles.dropdownModalCard}>
							<View style={styles.dropdownModalHeader}>
								<Text style={styles.dropdownModalTitle}>Choose a season</Text>
								<Pressable onPress={() => setDropdownOpen(false)} hitSlop={8}>
									<Ionicons name="close" size={20} color={COLORS.textSecondary} />
								</Pressable>
							</View>
							<ScrollView
								style={styles.dropdownList}
								showsVerticalScrollIndicator={false}
							>
								{ordered.map((season) => {
									const active = season.UUID === selectedSeasonUUID;
									const loading = getIsLoading(season);
									const count = getCount(season);
									return (
										<Pressable
											key={season.UUID}
											accessibilityRole="button"
											accessibilityLabel={seasonLabel(season, count, clampProgress(progressBySeason[season.UUID]))}
											accessibilityState={{ selected: active, busy: loading }}
											onPress={() => {
												setDropdownOpen(false);
												onSelectSeason(season.UUID);
											}}
											style={({ pressed }) => [
												styles.dropdownItem,
												active && styles.dropdownItemActive,
												pressed && styles.pressed,
											]}
										>
											<View style={styles.dropdownItemBody}>
												<Text
													style={[
														styles.dropdownItemTitle,
														active && styles.dropdownItemTitleActive,
													]}
												>
													Season {season.season_IDX} ({episodeCount(count)})
													{loading ? ' · loading…' : ''}
												</Text>
												{renderProgress(season.UUID, active)}
											</View>
											{renderLoadingOrCheck(season.UUID, active)}
											{active ? (
												<Ionicons name="checkmark" size={17} color={COLORS.accentLight} />
											) : null}
										</Pressable>
									);
								})}
								{missingSeasons.map((missing) => (
									<View
										key={`missing-${missing.season}`}
										style={[styles.dropdownItem, styles.dropdownItemDisabled]}
									>
										<View style={styles.dropdownItemBody}>
											<Text style={styles.missingTitle}>
												Missing Season {missing.season} ({episodeCount(missing.episodeCount)})
											</Text>
										</View>
										<Ionicons
											name="alert-circle-outline"
											size={16}
											color={COLORS.warning}
										/>
									</View>
								))}
							</ScrollView>
						</View>
					</View>
				</Modal>
			</View>
		);
	}

	// ── Cards grid ─────────────────────────────────────────────────────────
	if (layout === 'cards') {
		return (
			<View style={styles.container}>
				<View style={styles.cardsGrid}>
					{ordered.map((season) => {
						const active = season.UUID === selectedSeasonUUID;
						const loading = getIsLoading(season);
						const count = getCount(season);
						const progress = clampProgress(progressBySeason[season.UUID]);
						return (
							<Pressable
								key={season.UUID}
								accessibilityRole="button"
								accessibilityLabel={seasonLabel(season, count, progress)}
								accessibilityState={{ selected: active, busy: loading }}
								onPressIn={() => onPrefetchSeason?.(season.UUID)}
								onPress={() => onSelectSeason(season.UUID)}
								style={({ pressed }) => [
									styles.card,
									active && styles.cardActive,
									pressed && styles.pressed,
								]}
							>
								<View style={styles.cardTop}>
									<Text style={[styles.cardEyebrow, active && styles.cardEyebrowActive]}>
										SEASON
									</Text>
									{renderLoadingOrCheck(season.UUID, active)}
								</View>
								<Text style={[styles.cardNumber, active && styles.cardNumberActive]}>
									{season.season_IDX}
								</Text>
								<Text style={[styles.cardMeta, active && styles.cardMetaActive]}>
									{count} {count === 1 ? 'episode' : 'episodes'}
									{loading ? ' · loading…' : progress > 0 && progress < 100 ? ` · ${progress}%` : ''}
								</Text>
								{renderProgress(season.UUID, active)}
							</Pressable>
						);
					})}
					{missingSeasons.map((missing) => (
						<View
							key={`missing-card-${missing.season}`}
							style={[styles.card, styles.cardMissing]}
						>
							<View style={styles.cardTop}>
								<Text style={styles.missingEyebrow}>MISSING</Text>
								<Ionicons name="alert-circle-outline" size={15} color={COLORS.warning} />
							</View>
							<Text style={styles.missingNumber}>{missing.season}</Text>
							<Text style={styles.missingMeta}>
								{missing.episodeCount}{' '}
								{missing.episodeCount === 1 ? 'episode' : 'episodes'}
							</Text>
						</View>
					))}
				</View>
			</View>
		);
	}

	// ── Timeline ───────────────────────────────────────────────────────────
	if (layout === 'timeline') {
		return (
			<View style={styles.container}>
				{rail(<>
					{ordered.map((season, index) => {
						const active = season.UUID === selectedSeasonUUID;
						const loading = getIsLoading(season);
						const count = getCount(season);
						const progress = clampProgress(progressBySeason[season.UUID]);
						const complete = progress >= 100;
						const previousComplete =
							index > 0 && clampProgress(progressBySeason[ordered[index - 1].UUID]) >= 100;
						return (
							<Pressable
								key={season.UUID}
								accessibilityRole="button"
								accessibilityLabel={seasonLabel(season, count, progress)}
								accessibilityState={{ selected: active, busy: loading }}
								onPressIn={() => onPrefetchSeason?.(season.UUID)}
								onPress={() => onSelectSeason(season.UUID)}
								style={({ pressed }) => [
									styles.timelineStep,
									pressed && styles.pressed,
								]}
								onLayout={trackPosition(season.UUID)}
							>
								{index > 0 ? (
									<View
										style={[
											styles.timelineConnector,
											previousComplete && styles.timelineConnectorComplete,
											complete && styles.timelineConnectorComplete,
										]}
									/>
								) : null}
								<View
									style={[
										styles.timelineDot,
										complete && styles.timelineDotComplete,
										active && styles.timelineDotActive,
									]}
								>
									{loading ? (
										<ActivityIndicator size="small" color={active ? COLORS.white : COLORS.accent} />
									) : complete ? (
										<Ionicons name="checkmark" size={13} color={COLORS.bg} />
									) : (
										<Text
											style={[
												styles.timelineDotText,
												active && styles.timelineDotTextActive,
											]}
										>
											{season.season_IDX}
										</Text>
									)}
								</View>
								<Text
									style={[
										styles.timelineLabel,
										active && styles.timelineLabelActive,
									]}
									numberOfLines={1}
								>
									Season {season.season_IDX}
								</Text>
								<Text style={styles.timelineMeta} numberOfLines={1}>
									{count} Ep.
									{progress > 0 && progress < 100 ? ` · ${progress}%` : ''}
								</Text>
								{progress > 0 ? (
									<View style={styles.timelineMiniTrack}>
										<View
											style={[
												styles.timelineMiniFill,
												complete && styles.progressFillComplete,
												active && styles.progressFillActive,
												{ width: `${Math.max(4, progress)}%` as `${number}%` },
											]}
										/>
									</View>
								) : null}
							</Pressable>
						);
					})}
					{missingSeasons.map((missing) => (
						<View
							key={`missing-timeline-${missing.season}`}
							style={styles.timelineStep}
						>
							<View style={[styles.timelineDot, styles.timelineDotMissing]}>
								<Ionicons name="alert" size={12} color={COLORS.warning} />
							</View>
							<Text style={[styles.timelineLabel, styles.missingTitle]} numberOfLines={1}>
								Missing {missing.season}
							</Text>
							<Text style={styles.missingMeta} numberOfLines={1}>
								{missing.episodeCount} Ep.
							</Text>
						</View>
					))}
				</>)}
			</View>
		);
	}

	// ── Pills rail (default / fallback) ────────────────────────────────────
	const pillItems = ordered.map((season) => {
		const active = season.UUID === selectedSeasonUUID;
		const loading = getIsLoading(season);
		const count = getCount(season);
		const progress = clampProgress(progressBySeason[season.UUID]);
		return (
			<Pressable
				key={season.UUID}
				accessibilityRole="button"
				accessibilityLabel={seasonLabel(season, count, progress)}
				accessibilityState={{ selected: active, busy: loading }}
				onLayout={trackPosition(season.UUID)}
				onPressIn={() => onPrefetchSeason?.(season.UUID)}
				onPress={() => onSelectSeason(season.UUID)}
				style={({ pressed }) => [
					styles.pill,
					active && styles.pillActive,
					pressed && styles.pressed,
				]}
			>
				<View style={styles.pillTop}>
					<Text
						style={[styles.pillTitle, active && styles.pillTitleActive]}
						numberOfLines={1}
					>
						Season {season.season_IDX}
					</Text>
					{renderLoadingOrCheck(season.UUID, active)}
				</View>
				<Text style={[styles.pillMeta, active && styles.pillMetaActive]} numberOfLines={1}>
					{count} Ep.
					{loading ? ' · loading…' : progress > 0 && progress < 100 ? ` · ${progress}%` : ''}
				</Text>
				{renderProgress(season.UUID, active)}
			</Pressable>
		);
	});

	return (
		<View style={styles.container}>
			{rail(<>{pillItems}{missingCards(true)}</>)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		marginTop: 10,
	},
	pressed: {
		opacity: 0.76,
	},
	spinner: {
		transform: [{ scale: 0.72 }],
	},
	progressTrack: {
		height: 3,
		borderRadius: 2,
		backgroundColor: COLORS.surfaceRaised,
		overflow: 'hidden',
		marginTop: 8,
	},
	progressTrackActive: {
		backgroundColor: 'rgba(255,255,255,0.26)',
	},
	progressTrackFlex: {
		width: 46,
		marginTop: 0,
	},
	progressFill: {
		height: '100%',
		borderRadius: 2,
		backgroundColor: COLORS.success,
	},
	progressFillComplete: {
		backgroundColor: COLORS.success,
	},
	progressFillActive: {
		backgroundColor: COLORS.white,
	},
	dropdownButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
		marginHorizontal: 16,
		paddingHorizontal: 13,
		paddingVertical: 11,
		borderRadius: 13,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.borderStrong,
	},
	dropdownTextWrap: {
		flex: 1,
		minWidth: 0,
	},
	dropdownValue: {
		color: COLORS.text,
		fontSize: 13.5,
		fontWeight: '700',
	},
	dropdownHint: {
		color: COLORS.mutedLight,
		fontSize: 11,
		marginTop: 2,
	},
	dropdownModalRoot: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 20,
	},
	dropdownModalCard: {
		width: '100%',
		maxWidth: 440,
		maxHeight: '72%',
		borderRadius: RADIUS.xl,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.borderStrong,
		overflow: 'hidden',
	},
	dropdownModalHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 15,
		paddingVertical: 13,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: COLORS.border,
	},
	dropdownModalTitle: {
		color: COLORS.text,
		fontSize: 15,
		fontWeight: '800',
	},
	dropdownList: {
		padding: 8,
	},
	dropdownItem: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
		paddingHorizontal: 11,
		paddingVertical: 10,
		borderRadius: 11,
		marginBottom: 4,
	},
	dropdownItemActive: {
		backgroundColor: COLORS.accentSoft,
	},
	dropdownItemDisabled: {
		opacity: 0.8,
	},
	dropdownItemBody: {
		flex: 1,
		minWidth: 0,
	},
	dropdownItemTitle: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '700',
	},
	dropdownItemTitleActive: {
		color: COLORS.text,
	},
	cardsGrid: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 10,
		paddingHorizontal: 16,
	},
	card: {
		flexGrow: 1,
		flexBasis: '46%',
		minWidth: 132,
		paddingHorizontal: 13,
		paddingVertical: 12,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	cardActive: {
		backgroundColor: COLORS.accentSoft,
		borderColor: COLORS.accent,
	},
	cardMissing: {
		backgroundColor: COLORS.warningSoft,
		borderColor: COLORS.warningBorder,
	},
	cardTop: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 6,
	},
	cardEyebrow: {
		color: COLORS.muted,
		fontSize: 9.5,
		fontWeight: '800',
		letterSpacing: 0.9,
	},
	cardEyebrowActive: {
		color: COLORS.accentLight,
	},
	cardNumber: {
		color: COLORS.textSecondary,
		fontSize: 27,
		fontWeight: '800',
		marginTop: 5,
	},
	cardNumberActive: {
		color: COLORS.white,
	},
	cardMeta: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		marginTop: 2,
		fontWeight: '600',
	},
	cardMetaActive: {
		color: 'rgba(255,255,255,0.82)',
	},
	missingEyebrow: {
		color: COLORS.warningLight,
		fontSize: 9.5,
		fontWeight: '800',
		letterSpacing: 0.9,
	},
	missingNumber: {
		color: COLORS.warningLight,
		fontSize: 27,
		fontWeight: '800',
		marginTop: 5,
	},
	missingTitle: {
		color: COLORS.warningLight,
		fontSize: 12.5,
		fontWeight: '700',
	},
	missingMeta: {
		color: COLORS.mutedLight,
		fontSize: 11,
		marginTop: 2,
	},
	missing: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		minWidth: 150,
		paddingHorizontal: 11,
		paddingVertical: 10,
		borderRadius: 12,
		backgroundColor: COLORS.warningSoft,
		borderWidth: 1,
		borderColor: COLORS.warningBorder,
	},
	missingCompact: {
		minWidth: 140,
	},
	missingTextWrap: {
		flex: 1,
		minWidth: 0,
	},
	timelineContent: {
		paddingHorizontal: 16,
		paddingTop: 8,
		paddingBottom: 4,
	},
	timelineStep: {
		width: 94,
		alignItems: 'center',
		position: 'relative',
	},
	timelineConnector: {
		position: 'absolute',
		top: 15,
		left: '-50%',
		width: '100%',
		height: 2,
		backgroundColor: COLORS.borderStrong,
	},
	timelineConnectorComplete: {
		backgroundColor: 'rgba(34,197,94,0.55)',
	},
	timelineDot: {
		width: 32,
		height: 32,
		borderRadius: 16,
		backgroundColor: COLORS.surface,
		borderWidth: 1.5,
		borderColor: COLORS.borderStrong,
		alignItems: 'center',
		justifyContent: 'center',
		zIndex: 1,
	},
	timelineDotComplete: {
		backgroundColor: COLORS.success,
		borderColor: COLORS.success,
	},
	timelineDotActive: {
		backgroundColor: COLORS.accentDark,
		borderColor: COLORS.accent,
	},
	timelineDotMissing: {
		backgroundColor: COLORS.warningSoft,
		borderColor: COLORS.warningBorder,
	},
	timelineDotText: {
		color: COLORS.mutedLight,
		fontSize: 12,
		fontWeight: '800',
	},
	timelineDotTextActive: {
		color: COLORS.white,
	},
	timelineLabel: {
		color: COLORS.textSecondary,
		fontSize: 11.5,
		fontWeight: '700',
		marginTop: 6,
	},
	timelineLabelActive: {
		color: COLORS.white,
	},
	timelineMeta: {
		color: COLORS.muted,
		fontSize: 10,
		marginTop: 2,
	},
	timelineMiniTrack: {
		width: 52,
		height: 3,
		borderRadius: 2,
		backgroundColor: COLORS.surfaceRaised,
		overflow: 'hidden',
		marginTop: 6,
	},
	timelineMiniFill: {
		height: '100%',
		borderRadius: 2,
		backgroundColor: COLORS.success,
	},
	railShell: {
		position: 'relative',
	},
	pillsContent: {
		gap: 8,
		paddingHorizontal: 16,
		paddingTop: 3,
		paddingBottom: 3,
	},
	pill: {
		minWidth: 112,
		paddingHorizontal: 12,
		paddingVertical: 10,
		borderRadius: 13,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	pillActive: {
		backgroundColor: COLORS.accentDark,
		borderColor: COLORS.accent,
	},
	pillTop: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
	},
	pillTitle: {
		flexShrink: 1,
		color: COLORS.text,
		fontSize: 13.5,
		fontWeight: '700',
	},
	pillTitleActive: {
		color: COLORS.white,
	},
	pillMeta: {
		color: COLORS.mutedLight,
		fontSize: 11,
		marginTop: 3,
	},
	pillMetaActive: {
		color: 'rgba(255,255,255,0.82)',
	},
	railArrow: {
		position: 'absolute',
		top: 9,
		zIndex: 5,
		width: 30,
		height: 42,
		borderRadius: 12,
		backgroundColor: 'rgba(17,17,26,0.92)',
		borderWidth: 1,
		borderColor: COLORS.borderStrong,
		alignItems: 'center',
		justifyContent: 'center',
	},
	railArrowLeft: {
		left: 4,
	},
	railArrowRight: {
		right: 4,
	},
});
