import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
	Pressable,
	RefreshControl,
	ScrollView,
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
import { parseDateValue } from '@/lib/format';
import { Role, type CalendarEntry } from '@/types';

interface CalendarEvent {
	id: string;
	title: string;
	date: Date | null;
	episode: string | null;
	season: string | null;
	type: string;
	serieID: string;
	languageTags: string[];
	watched: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function sourceLabel(type: string): string {
	if (type === 'aniworld') return 'AniWorld';
	if (type === 'sto') return 'STO';
	return type ? type.toUpperCase() : 'Unknown';
}

function eventDate(entry: CalendarEntry): Date | null {
	const fromTs = parseDateValue(entry.ts);
	if (fromTs) return fromTs;
	return parseDateValue(entry.date);
}

function eventTitle(entry: CalendarEntry): string {
	return entry.title || entry.slug || 'Untitled release';
}

function sameDay(a: Date, b: Date): boolean {
	return (
		a.getFullYear() === b.getFullYear() &&
		a.getMonth() === b.getMonth() &&
		a.getDate() === b.getDate()
	);
}

function dayKey(date: Date): string {
	return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatMonth(date: Date): string {
	return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function formatDayHeading(date: Date): string {
	return date.toLocaleDateString(undefined, {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
	});
}

export default function StaffCalendarScreen() {
	const router = useRouter();
	const user = useStore((state) => state.user);
	const role = typeof user?.role === 'number' ? user.role : Role.User;
	const canView = role >= Role.Admin;

	const entries = useStore((state) => state.calendarEntries);
	const loading = useStore((state) => state.calendarLoading);
	const error = useStore((state) => state.calendarError);
	const fetchCalendar = useStore((state) => state.fetchCalendar);
	const seriesByUUID = useStore((state) => state.seriesByUUID);
	const fetchSeries = useStore((state) => state.fetchSeries);
	const playlists = useStore((state) => state.playlists);
	const fetchPlaylists = useStore((state) => state.fetchPlaylists);
	const allHistory = useStore((state) => state.allHistory);
	const fetchAllHistory = useStore((state) => state.fetchAllHistory);

	const [currentMonth, setCurrentMonth] = useState(() => {
		const now = new Date();
		return new Date(now.getFullYear(), now.getMonth(), 1);
	});
	const [compact, setCompact] = useState(false);
	const [selectedTags, setSelectedTags] = useState<string[]>([]);
	const [selectedPlaylists, setSelectedPlaylists] = useState<string[]>([]);
	const [watchedOnly, setWatchedOnly] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [requested, setRequested] = useState(false);

	useEffect(() => {
		if (!canView) return;
		setRequested(true);
		void Promise.all([fetchCalendar(), fetchSeries(), fetchPlaylists(), fetchAllHistory()]);
	}, [canView, fetchCalendar, fetchSeries, fetchPlaylists, fetchAllHistory]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await Promise.all([
			fetchCalendar(),
			fetchSeries(),
			fetchPlaylists(),
			fetchAllHistory(),
		]);
		setRefreshing(false);
	}, [fetchCalendar, fetchSeries, fetchPlaylists, fetchAllHistory]);

	const watchedEpisodes = useMemo(() => {
		const keys = new Set<string>();
		for (const entry of allHistory) {
			if (!(entry.runtime > 0) || entry.watchTime < entry.runtime * 0.8) continue;
			if (entry.movie_IDX > 0) {
				keys.add(`${entry.series_UUID}|movie|${entry.movie_IDX}`);
			} else if (entry.season_IDX >= 0 && entry.episode_IDX > 0) {
				keys.add(`${entry.series_UUID}|ep|${entry.season_IDX}|${entry.episode_IDX}`);
			}
		}
		return keys;
	}, [allHistory]);

	const events = useMemo<CalendarEvent[]>(() => {
		return entries
			.map((entry, index) => {
				const date = eventDate(entry);
				const seasonNum = entry.season != null ? Number(entry.season) : NaN;
				const episodeNum = entry.episode != null ? Number(entry.episode) : NaN;
				const watched =
					(Number.isFinite(seasonNum) &&
						Number.isFinite(episodeNum) &&
						watchedEpisodes.has(
							`${entry.serieID}|ep|${seasonNum}|${episodeNum}`,
						)) ||
					(watchedEpisodes.has(`${entry.serieID}|movie|${Number(entry.filmID)}`) &&
						Boolean(entry.filmID));
				return {
					id: `${entry.serieID || entry.slug || 'entry'}-${entry.season ?? ''}-${entry.episode ?? ''}-${entry.ts}-${index}`,
					title: eventTitle(entry),
					date,
					episode: entry.episode,
					season: entry.season,
					type: entry.type || '',
					serieID: entry.serieID || '',
					languageTags: [sourceLabel(entry.type || '')].filter(Boolean),
					watched,
				};
			})
			.filter((event) => Boolean(event.date))
			.sort((a, b) => (a.date!.getTime() ?? 0) - (b.date!.getTime() ?? 0));
	}, [entries, watchedEpisodes]);

	const availableTags = useMemo(() => {
		const set = new Set<string>();
		for (const event of events) {
			for (const tag of event.languageTags) set.add(tag);
		}
		return Array.from(set).sort((a, b) => a.localeCompare(b));
	}, [events]);

	const playlistSeriesMap = useMemo(() => {
		const map = new Map<string, Set<string>>();
		for (const playlist of playlists) {
			map.set(playlist.UUID, new Set(playlist.items ?? []));
		}
		return map;
	}, [playlists]);

	const filteredEvents = useMemo(() => {
		return events.filter((event) => {
			if (
				selectedTags.length > 0 &&
				!event.languageTags.some((tag) => selectedTags.includes(tag))
			) {
				return false;
			}
			if (watchedOnly && !event.watched) return false;
			if (selectedPlaylists.length > 0) {
				const inPlaylist = selectedPlaylists.some((uuid) =>
					playlistSeriesMap.get(uuid)?.has(event.serieID),
				);
				if (!inPlaylist) return false;
			}
			return true;
		});
	}, [
		events,
		selectedTags,
		selectedPlaylists,
		playlistSeriesMap,
		watchedOnly,
	]);

	const monthEvents = useMemo(
		() =>
			filteredEvents.filter(
				(event) =>
					event.date!.getFullYear() === currentMonth.getFullYear() &&
					event.date!.getMonth() === currentMonth.getMonth(),
			),
		[filteredEvents, currentMonth],
	);

	const monthWeeks = useMemo(() => {
		const year = currentMonth.getFullYear();
		const month = currentMonth.getMonth();
		const first = new Date(year, month, 1);
		const last = new Date(year, month + 1, 0);
		let offset = first.getDay() - 1;
		if (offset < 0) offset = 6;
		const totalDays = last.getDate();
		const cells: { date: Date; inMonth: boolean; events: CalendarEvent[] }[] = [];
		const byDay = new Map<string, CalendarEvent[]>();
		for (const event of monthEvents) {
			const key = dayKey(event.date!);
			const bucket = byDay.get(key);
			if (bucket) bucket.push(event);
			else byDay.set(key, [event]);
		}
		const previousMonthDays = new Date(year, month, 0).getDate();
		for (let i = offset - 1; i >= 0; i -= 1) {
			cells.push({
				date: new Date(year, month - 1, previousMonthDays - i),
				inMonth: false,
				events: [],
			});
		}
		for (let day = 1; day <= totalDays; day += 1) {
			const date = new Date(year, month, day);
			cells.push({
				date,
				inMonth: true,
				events: byDay.get(dayKey(date)) ?? [],
			});
		}
		let nextDay = 1;
		while (cells.length % 7 !== 0) {
			cells.push({
				date: new Date(year, month + 1, nextDay),
				inMonth: false,
				events: [],
			});
			nextDay += 1;
		}
		const weeks: typeof cells[] = [];
		for (let i = 0; i < cells.length; i += 7) {
			weeks.push(cells.slice(i, i + 7));
		}
		return weeks;
	}, [currentMonth, monthEvents]);

	const groupedDays = useMemo(() => {
		const groups: { date: Date; events: CalendarEvent[] }[] = [];
		for (const event of monthEvents) {
			const last = groups[groups.length - 1];
			if (last && sameDay(last.date, event.date!)) {
				last.events.push(event);
			} else {
				groups.push({ date: event.date!, events: [event] });
			}
		}
		return groups;
	}, [monthEvents]);

	const today = new Date();
	const changeMonth = (delta: number) => {
		setCurrentMonth(
			(previous) =>
				new Date(previous.getFullYear(), previous.getMonth() + delta, 1),
		);
	};

	const toggleTag = (tag: string) => {
		setSelectedTags((current) =>
			current.includes(tag)
				? current.filter((value) => value !== tag)
				: [...current, tag],
		);
	};

	const togglePlaylist = (uuid: string) => {
		setSelectedPlaylists((current) =>
			current.includes(uuid)
				? current.filter((value) => value !== uuid)
				: [...current, uuid],
		);
	};

	if (!canView) {
		return (
			<View style={styles.root}>
				<SafeAreaView style={styles.flex} edges={['bottom']}>
					<StackHeader title="Release calendar" />
					<EmptyState
						icon="lock-closed-outline"
						title="Administrator access required"
						description="The release calendar is restricted to administrators."
					/>
				</SafeAreaView>
			</View>
		);
	}

	const initialLoading =
		!requested || (loading && entries.length === 0);
	const initialError =
		requested && !loading && Boolean(error) && entries.length === 0;

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader
					title="Release calendar"
					right={
						<Button
							title={compact ? 'Full' : 'Compact'}
							variant="secondary"
							size="sm"
							icon={compact ? 'expand-outline' : 'contract-outline'}
							onPress={() => setCompact((value) => !value)}
						/>
					}
				/>

				{initialLoading ? (
					<LoadingView message="Loading release calendar…" />
				) : initialError ? (
					<ErrorView
						title="Could not load the calendar"
						message={error}
						onRetry={fetchCalendar}
					/>
				) : (
					<ScrollView
						style={styles.flex}
						contentContainerStyle={styles.content}
						showsVerticalScrollIndicator={false}
						refreshControl={
							<RefreshControl
								refreshing={refreshing}
								onRefresh={handleRefresh}
								tintColor={COLORS.accent}
								colors={[COLORS.accent]}
								progressBackgroundColor={COLORS.surface}
							/>
						}
					>
						<View style={styles.monthBar}>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Previous month"
								onPress={() => changeMonth(-1)}
								style={({ pressed }) => [
									styles.monthButton,
									pressed && styles.pressed,
								]}
							>
								<Ionicons
									name="chevron-back"
									size={20}
									color={COLORS.text}
								/>
							</Pressable>
							<View style={styles.monthCenter}>
								<Text style={styles.monthLabel}>
									{formatMonth(currentMonth)}
								</Text>
								<Pressable
									onPress={() => {
										const now = new Date();
										setCurrentMonth(
											new Date(now.getFullYear(), now.getMonth(), 1),
										);
									}}
									style={styles.todayLink}
								>
									<Text style={styles.todayLinkText}>Today</Text>
								</Pressable>
							</View>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Next month"
								onPress={() => changeMonth(1)}
								style={({ pressed }) => [
									styles.monthButton,
									pressed && styles.pressed,
								]}
							>
								<Ionicons
									name="chevron-forward"
									size={20}
									color={COLORS.text}
								/>
							</Pressable>
						</View>

						{error ? (
							<View style={styles.warningBanner}>
								<Ionicons
									name="alert-circle-outline"
									size={16}
									color={COLORS.warning}
								/>
								<Text style={styles.warningText}>{error}</Text>
							</View>
						) : null}

						<View style={styles.filtersBlock}>
							<View style={styles.filterHeader}>
								<Text style={styles.filterLabel}>Release sources</Text>
								{availableTags.length > 0 ? (
									<Pressable
										onPress={() => setSelectedTags([])}
										hitSlop={8}
									>
										<Text style={styles.clearText}>Clear</Text>
									</Pressable>
								) : null}
							</View>
							<ScrollView
								horizontal
								showsHorizontalScrollIndicator={false}
								contentContainerStyle={styles.chipRow}
							>
								<Pressable
									onPress={() => setSelectedTags([])}
									style={[
										styles.chip,
										selectedTags.length === 0 && styles.chipActive,
									]}
								>
									<Text
										style={[
											styles.chipText,
											selectedTags.length === 0 && styles.chipTextActive,
										]}
									>
										All
									</Text>
								</Pressable>
								{availableTags.map((tag) => {
									const active = selectedTags.includes(tag);
									return (
										<Pressable
											key={tag}
											onPress={() => toggleTag(tag)}
											style={[styles.chip, active && styles.chipActive]}
										>
											<Text
												style={[
													styles.chipText,
													active && styles.chipTextActive,
												]}
											>
												{tag}
											</Text>
										</Pressable>
									);
								})}
							</ScrollView>

							{playlists.length > 0 ? (
								<>
									<View style={styles.filterHeader}>
										<Text style={styles.filterLabel}>Playlists</Text>
									</View>
									<ScrollView
										horizontal
										showsHorizontalScrollIndicator={false}
										contentContainerStyle={styles.chipRow}
									>
										<Pressable
											onPress={() => setSelectedPlaylists([])}
											style={[
												styles.chip,
												selectedPlaylists.length === 0 &&
													styles.chipActive,
											]}
										>
											<Text
												style={[
													styles.chipText,
													selectedPlaylists.length === 0 &&
														styles.chipTextActive,
												]}
											>
												All playlists
											</Text>
										</Pressable>
										{playlists.map((playlist) => {
											const active = selectedPlaylists.includes(
												playlist.UUID,
											);
											return (
												<Pressable
													key={playlist.UUID}
													onPress={() =>
														togglePlaylist(playlist.UUID)
													}
													style={[
														styles.chip,
														active && styles.chipActive,
													]}
												>
													<Text
														style={[
															styles.chipText,
															active && styles.chipTextActive,
														]}
														numberOfLines={1}
													>
														{playlist.name}
													</Text>
												</Pressable>
											);
										})}
									</ScrollView>
								</>
							) : null}

							<Pressable
								accessibilityRole="switch"
								accessibilityState={{ checked: watchedOnly }}
								onPress={() => setWatchedOnly((value) => !value)}
								style={[
									styles.watchedToggle,
									watchedOnly && styles.watchedToggleActive,
								]}
							>
								<Ionicons
									name={
										watchedOnly
											? 'checkmark-circle'
											: 'ellipse-outline'
									}
									size={17}
									color={
										watchedOnly ? COLORS.accent : COLORS.mutedLight
									}
								/>
								<Text
									style={[
										styles.watchedToggleText,
										watchedOnly && styles.watchedToggleTextActive,
									]}
								>
									Watched only
								</Text>
							</Pressable>
						</View>

						<View style={styles.calendarGridCard}>
							<View style={styles.weekdayRow}>
								{WEEKDAYS.map((day) => (
									<Text key={day} style={styles.weekdayText}>
										{day}
									</Text>
								))}
							</View>
							{monthWeeks.map((week, weekIndex) => (
								<View key={weekIndex} style={styles.weekRow}>
									{week.map((cell) => {
										const isToday = sameDay(cell.date, today);
										const hasEvents = cell.events.length > 0;
										return (
											<View
												key={dayKey(cell.date)}
												style={[
													styles.dayCell,
													!cell.inMonth && styles.dayCellOutside,
													isToday && styles.dayCellToday,
												]}
											>
												<Text
													style={[
														styles.dayNumber,
														!cell.inMonth &&
															styles.dayNumberOutside,
														isToday && styles.dayNumberToday,
													]}
												>
													{cell.date.getDate()}
												</Text>
												{hasEvents ? (
													<View style={styles.dotRow}>
														{cell.events.slice(0, 3).map((event) => (
															<View
																key={event.id}
																style={[
																	styles.eventDot,
																	event.watched &&
																		styles.eventDotWatched,
																]}
															/>
														))}
													</View>
												) : null}
											</View>
										);
									})}
								</View>
							))}
						</View>

						<View style={styles.listHeader}>
							<Text style={styles.listTitle}>
								{formatMonth(currentMonth)}
							</Text>
							<Text style={styles.listCount}>
								{monthEvents.length}{' '}
								{monthEvents.length === 1 ? 'release' : 'releases'}
							</Text>
						</View>

						{groupedDays.length === 0 ? (
							<View style={styles.emptyBox}>
								<Ionicons
									name="calendar-clear-outline"
									size={30}
									color={COLORS.muted}
								/>
								<Text style={styles.emptyTitle}>
									No releases match your filters
								</Text>
								<Text style={styles.emptyText}>
									Try another month or clear the active source, playlist
									or watched filters.
								</Text>
							</View>
						) : (
							groupedDays.map((group) => (
								<View key={dayKey(group.date)} style={styles.dayGroup}>
									<View style={styles.dayHeadingRow}>
										<Text style={styles.dayHeading}>
											{formatDayHeading(group.date)}
										</Text>
										<View style={styles.dayLine} />
									</View>
									<View style={styles.eventList}>
										{group.events.map((event) => (
											<Pressable
												key={event.id}
												accessibilityRole="button"
												accessibilityLabel={`Open ${event.title}`}
												onPress={() => {
													if (event.serieID) {
														router.push({
															pathname: '/watch/[uuid]',
															params: { uuid: event.serieID },
														});
													}
												}}
												style={({ pressed }) => [
													styles.eventCard,
													compact && styles.eventCardCompact,
													pressed && styles.pressed,
												]}
											>
												{!compact ? (
													<View style={styles.eventIcon}>
														<Ionicons
															name={
																event.watched
																	? 'checkmark-circle'
																	: 'play-circle-outline'
															}
															size={22}
															color={
																event.watched
																	? '#4ade80'
																	: COLORS.accent
															}
														/>
													</View>
												) : null}
												<View style={styles.eventBody}>
													<Text
														style={styles.eventTitle}
														numberOfLines={compact ? 1 : 2}
													>
														{seriesByUUID[event.serieID]?.title ||
															event.title}
													</Text>
													<View style={styles.eventMetaRow}>
														{event.season ? (
															<View style={styles.episodePill}>
																<Text style={styles.episodePillText}>
																	S{event.season}
																	{event.episode
																		? ` · E${event.episode}`
																		: ''}
																</Text>
															</View>
														) : event.episode ? (
															<View style={styles.episodePill}>
																<Text style={styles.episodePillText}>
																	Ep {event.episode}
																</Text>
															</View>
														) : null}
														{event.languageTags.map((tag) => (
															<View
																key={tag}
																style={styles.sourcePill}
															>
																<Text style={styles.sourcePillText}>
																	{tag}
																</Text>
															</View>
														))}
													</View>
												</View>
												<Ionicons
													name="chevron-forward"
													size={17}
													color={COLORS.muted}
												/>
											</Pressable>
										))}
									</View>
								</View>
							))
						)}
					</ScrollView>
				)}
			</SafeAreaView>
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: COLORS.bg },
	flex: { flex: 1 },
	content: { padding: 16, paddingBottom: 44 },
	monthBar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 12,
	},
	monthButton: {
		width: 42,
		height: 42,
		borderRadius: 13,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	monthCenter: { alignItems: 'center' },
	monthLabel: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
	todayLink: { marginTop: 2, paddingHorizontal: 8, paddingVertical: 2 },
	todayLinkText: { color: COLORS.accent, fontSize: 11.5, fontWeight: '700' },
	pressed: { opacity: 0.78 },
	warningBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 10,
		marginTop: 12,
	},
	warningText: { color: COLORS.textSecondary, fontSize: 12, flex: 1 },
	filtersBlock: {
		marginTop: 14,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 12,
	},
	filterHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginBottom: 7,
		marginTop: 2,
	},
	filterLabel: {
		color: COLORS.mutedLight,
		fontSize: 10.5,
		fontWeight: '800',
		letterSpacing: 0.8,
		textTransform: 'uppercase',
	},
	clearText: { color: COLORS.accent, fontSize: 11.5, fontWeight: '700' },
	chipRow: { gap: 7, paddingRight: 8, paddingBottom: 4 },
	chip: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.pill,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 11,
		paddingVertical: 7,
		maxWidth: 180,
	},
	chipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
	chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
	chipTextActive: { color: COLORS.white },
	watchedToggle: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		alignSelf: 'flex-start',
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.pill,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 11,
		paddingVertical: 7,
		marginTop: 8,
	},
	watchedToggleActive: {
		borderColor: 'rgba(229,9,26,0.45)',
		backgroundColor: COLORS.accentSoft,
	},
	watchedToggleText: {
		color: COLORS.textSecondary,
		fontSize: 12,
		fontWeight: '700',
	},
	watchedToggleTextActive: { color: COLORS.white },
	calendarGridCard: {
		marginTop: 14,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 8,
	},
	weekdayRow: { flexDirection: 'row', marginBottom: 4 },
	weekdayText: {
		flex: 1,
		textAlign: 'center',
		color: COLORS.muted,
		fontSize: 10,
		fontWeight: '800',
		textTransform: 'uppercase',
	},
	weekRow: { flexDirection: 'row' },
	dayCell: {
		flex: 1,
		minHeight: 48,
		alignItems: 'center',
		paddingTop: 6,
		paddingBottom: 4,
		borderRadius: 9,
		gap: 4,
	},
	dayCellOutside: { opacity: 0.32 },
	dayCellToday: { backgroundColor: COLORS.accentSoft },
	dayNumber: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
	dayNumberOutside: { color: COLORS.muted },
	dayNumberToday: { color: '#ff8a93' },
	dotRow: { flexDirection: 'row', gap: 2, minHeight: 5 },
	eventDot: {
		width: 5,
		height: 5,
		borderRadius: 3,
		backgroundColor: COLORS.accent,
	},
	eventDotWatched: { backgroundColor: '#4ade80' },
	listHeader: {
		flexDirection: 'row',
		alignItems: 'baseline',
		justifyContent: 'space-between',
		marginTop: 22,
		marginBottom: 10,
	},
	listTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
	listCount: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
	emptyBox: {
		alignItems: 'center',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 28,
		gap: 7,
	},
	emptyTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '800', marginTop: 3 },
	emptyText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		textAlign: 'center',
		lineHeight: 18,
	},
	dayGroup: { marginBottom: 14 },
	dayHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
	dayHeading: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		fontWeight: '800',
		textTransform: 'uppercase',
		letterSpacing: 0.5,
	},
	dayLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
	eventList: { gap: 8 },
	eventCard: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 11,
	},
	eventCardCompact: { paddingVertical: 8 },
	eventIcon: {
		width: 36,
		height: 36,
		borderRadius: 11,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	eventBody: { flex: 1, minWidth: 0 },
	eventTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
	eventMetaRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		alignItems: 'center',
		gap: 5,
		marginTop: 5,
	},
	episodePill: {
		backgroundColor: COLORS.accentSoft,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 7,
		paddingVertical: 2,
	},
	episodePillText: { color: '#ff8a93', fontSize: 10, fontWeight: '800' },
	sourcePill: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 7,
		paddingVertical: 2,
	},
	sourcePillText: { color: COLORS.mutedLight, fontSize: 10, fontWeight: '700' },
});
