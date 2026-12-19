import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

import { AddToPlaylistModal } from '@/components/AddToPlaylistModal';
import { StackHeader } from '@/components/StackHeader';
import { MoviesBrowser } from '@/components/watch/MoviesBrowser';
import { PlayerSection, type LanguageOption } from '@/components/watch/PlayerSection';
import { SeasonBrowser, type MissingEpisodeCard } from '@/components/watch/SeasonBrowser';
import { type MissingSeason } from '@/components/watch/SeasonPicker';
import { SeriesEditPanel } from '@/components/watch/SeriesEditPanel';
import { WatchHero } from '@/components/watch/WatchHero';
import {
	InlineErrorBanner,
	NoticeBanner,
	PlaylistBanner,
	RelatedSeriesRail,
	type WatchNotice,
} from '@/components/watch/WatchExtras';
import { VideoPlayer, type SeekRequest } from '@/components/VideoPlayer';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import { COLORS, RADIUS } from '@/constants/theme';
import { usePlayerFullscreen } from '@/hooks/usePlayerFullscreen';
import useStore, { type ActionResult } from '@/hooks/useStore';
import { queueSettingsUpdate } from '@/lib/socketClient';
import { episodeCode, formatDuration, yearFromDate } from '@/lib/format';
import {
	buildVideoUrl,
	isWatchedPercent,
	languageLabel,
	placeholderCover,
	previewImageUrl,
	seriesCoverUrl,
	watchProgressPercent,
} from '@/lib/media';
import type {
	DetailedEpisode,
	DetailedMovie,
	DetailedSeason,
	FrontendSeries,
	Season,
	SeriesEditInput,
	WatchHistory,
} from '@/types';
import { Role } from '@/types';

type ContentTab = 'seasons' | 'movies';

// On Android the video and its controls need a bounded parent throughout
// rotation. Keep them on the screen itself, outside the scrolling details.
const dockPlayer = Platform.OS === 'android';

function firstParam(value: string | string[] | undefined): string {
	return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function sortSeasonsMeta(seasons: Season[] | undefined): Season[] {
	return [...(seasons ?? [])].sort((a, b) => a.season_IDX - b.season_IDX);
}

function historyTimestamp(entry: WatchHistory): number {
	return entry.updated_at ?? entry.created_at ?? 0;
}

function formatDateRange(
	series: { infos?: { startDate?: string; endDate?: string } } | null,
): string {
	if (!series) return '';
	const start = yearFromDate(series.infos?.startDate);
	const end = yearFromDate(series.infos?.endDate);
	if (start && end && start !== end) return `${start}–${end}`;
	return start || end || '';
}

export default function WatchScreen() {
	const router = useRouter();
	const isFocused = useIsFocused();
	const params = useLocalSearchParams<{
		uuid?: string | string[];
		episode?: string | string[];
		movie?: string | string[];
		season?: string | string[];
		playlist?: string | string[];
		viewMode?: string | string[];
	}>();
	const seriesUUID = firstParam(params.uuid);
	const paramEpisode = firstParam(params.episode) || null;
	const paramMovie = firstParam(params.movie) || null;
	const paramSeason = firstParam(params.season) || null;
	const paramPlaylist = firstParam(params.playlist) || null;
	const paramViewMode = firstParam(params.viewMode) || null;

	const activeSeriesUUID = useStore((state) => state.activeSeriesUUID);
	const detailedSerie = useStore((state) => state.detailedSerie);
	const detailedSeasons = useStore((state) => state.detailedSeasons);
	const detailedMovies = useStore((state) => state.detailedMovies);
	const seasonLoading = useStore((state) => state.seasonLoading);
	const seasonErrors = useStore((state) => state.seasonErrors);
	const selectedEntity = useStore((state) => state.selectedEntity);
	const selectedWatchableEntity = useStore((state) => state.selectedWatchableEntity);
	const watchOverviewLoading = useStore((state) => state.watchOverviewLoading);
	const watchOverviewError = useStore((state) => state.watchOverviewError);
	const watchHistory = useStore((state) => state.watchHistory);
	const watchHistoryLoading = useStore((state) => state.watchHistoryLoading);
	const watchHistoryError = useStore((state) => state.watchHistoryError);
	const seasonProgress = useStore((state) => state.seasonProgress);
	const seriesUpdates = useStore((state) => state.seriesUpdates);
	const seriesUpdatesError = useStore((state) => state.seriesUpdatesError);
	const relatedSeriesUUIDs = useStore((state) => state.relatedSeriesUUIDs);
	const series = useStore((state) => state.series);
	const seriesByUUID = useStore((state) => state.seriesByUUID);
	const playlists = useStore((state) => state.playlists);
	const user = useStore((state) => state.user);
	const authToken = useStore((state) => state.authToken);

	const loadWatchOverview = useStore((state) => state.loadWatchOverview);
	const loadWatchHistory = useStore((state) => state.loadWatchHistory);
	const loadSeasonProgress = useStore((state) => state.loadSeasonProgress);
	const ensureSeasonLoaded = useStore((state) => state.ensureSeasonLoaded);
	const setLanguage = useStore((state) => state.setLanguage);
	const updateWatchTime = useStore((state) => state.updateWatchTime);
	const markSeasonWatched = useStore((state) => state.markSeasonWatched);
	const markMovieWatched = useStore((state) => state.markMovieWatched);
	const fetchSeries = useStore((state) => state.fetchSeries);
	const fetchPlaylists = useStore((state) => state.fetchPlaylists);
	const fetchSeriesUpdates = useStore((state) => state.fetchSeriesUpdates);
	const clearSeriesUpdates = useStore((state) => state.clearSeriesUpdates);
	const loadRelated = useStore((state) => state.loadRelated);
	const updateSeriesInfo = useStore((state) => state.updateSeriesInfo);

	const [bootNonce, setBootNonce] = useState(0);
	const [activeTab, setActiveTab] = useState<ContentTab>('seasons');
	const [selectedSeasonUUID, setSelectedSeasonUUID] = useState(paramSeason ?? '');
	const [seekRequest, setSeekRequest] = useState<(SeekRequest & { entity: string }) | null>(null);
	const [autoPlayOnMount, setAutoPlayOnMount] = useState(false);
	const [dismissedLatestUUID, setDismissedLatestUUID] = useState<string | null>(null);
	const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
	const [notice, setNotice] = useState<WatchNotice | null>(null);
	const [markingSeason, setMarkingSeason] = useState(false);
	const [markingMovieUUID, setMarkingMovieUUID] = useState<string | null>(null);
	const [markingAllMovies, setMarkingAllMovies] = useState<'watched' | 'unwatched' | null>(null);
	const [resumingFromHistory, setResumingFromHistory] = useState(false);
	const [editingSeries, setEditingSeries] = useState(false);
	const [savingSeries, setSavingSeries] = useState(false);
	const [viewMode, setViewMode] = useState<'list' | 'compact'>(
		paramViewMode === 'compact' ? 'compact' : 'list',
	);

	const wasPlayingRef = useRef(false);
	const hasFocusedRef = useRef(false);
	const focusedSeriesRef = useRef(seriesUUID);
	const selectedEntityUUIDRef = useRef<string | null>(null);
	const scrollRef = useRef<ScrollView>(null);
	const bootedSeriesRef = useRef('');
	const lastAppliedRouteSigRef = useRef('');
	const initialParamsRef = useRef({
		episode: paramEpisode,
		movie: paramMovie,
		season: paramSeason,
		playlist: paramPlaylist,
		viewMode: paramViewMode,
	});
	initialParamsRef.current = {
		episode: paramEpisode,
		movie: paramMovie,
		season: paramSeason,
		playlist: paramPlaylist,
		viewMode: paramViewMode,
	};
	const navBusyRef = useRef(false);
	const switchToRef = useRef<(direction: 1 | -1, autoplay?: boolean) => Promise<boolean>>(
		async () => false,
	);
	selectedEntityUUIDRef.current = selectedEntity?.UUID ?? null;

	// A pushed watch screen replaces the store's global active series. Reload this
	// screen's series when returning to it from a deeper watch route.
	useFocusEffect(
		useCallback(() => {
			if (!hasFocusedRef.current) {
				hasFocusedRef.current = true;
				focusedSeriesRef.current = seriesUUID;
				return;
			}
			if (focusedSeriesRef.current !== seriesUUID) {
				focusedSeriesRef.current = seriesUUID;
				return;
			}
			if (seriesUUID && useStore.getState().activeSeriesUUID !== seriesUUID) {
				setBootNonce((value) => value + 1);
			}
		}, [seriesUUID]),
	);

	const setQueryParams = useCallback(
		(updates: {
			episode?: string | null;
			movie?: string | null;
			season?: string | null;
			viewMode?: 'list' | 'compact' | null;
		}) => {
			const nextEpisode = updates.episode === undefined ? paramEpisode : updates.episode;
			const nextMovie = updates.movie === undefined ? paramMovie : updates.movie;
			const nextSeason = updates.season === undefined ? paramSeason : updates.season;
			lastAppliedRouteSigRef.current = `${nextEpisode ?? ''}|${nextMovie ?? ''}|${nextSeason ?? ''}`;
			const payload: Record<string, string | undefined> = {};
			if ('episode' in updates) payload.episode = updates.episode ?? undefined;
			if ('movie' in updates) payload.movie = updates.movie ?? undefined;
			if ('season' in updates) payload.season = updates.season ?? undefined;
			if ('viewMode' in updates) payload.viewMode = updates.viewMode ?? undefined;
			(router.setParams as (next: Record<string, string | undefined>) => void)(payload);
		},
		[router, paramEpisode, paramMovie, paramSeason],
	);

	const scrollToPlayer = useCallback(() => {
		setTimeout(() => {
			scrollRef.current?.scrollTo({ y: 0, animated: true });
		}, 90);
	}, []);

	// Boot the watch overview + history/progress once per series/retry. Route
	// query changes are handled separately so selecting an episode never reboots.
	useEffect(() => {
		if (!seriesUUID) return;
		let cancelled = false;
		const bootParams = { ...initialParamsRef.current };
		const bootEpisode = bootParams.episode;
		const bootMovie = bootParams.movie;
		const bootSeason = bootParams.season;
		const bootPlaylist = bootParams.playlist;
		bootedSeriesRef.current = '';

		setActiveTab('seasons');
		setSelectedSeasonUUID(bootSeason ?? '');
		setSeekRequest(null);
		setAutoPlayOnMount(false);
		setDismissedLatestUUID(null);
		setPlaylistModalOpen(false);
		setNotice(null);
		setMarkingSeason(false);
		setMarkingMovieUUID(null);
		setMarkingAllMovies(null);
		setResumingFromHistory(false);
		setEditingSeries(false);
		setViewMode(bootParams.viewMode === 'compact' ? 'compact' : 'list');
		wasPlayingRef.current = false;
		navBusyRef.current = false;

		const boot = async () => {
			const overviewPromise = loadWatchOverview(seriesUUID, {
				episodeUUID: bootEpisode,
				seasonUUID: bootSeason,
			});
			const historyPromise = loadWatchHistory(seriesUUID);
			const progressPromise = loadSeasonProgress(seriesUUID);
			void fetchSeries();
			if (bootPlaylist) void fetchPlaylists();

			const overviewOk = await overviewPromise;
			if (cancelled || !overviewOk) return;

			const state = useStore.getState();
			if (
				state.activeSeriesUUID !== seriesUUID ||
				!state.detailedSerie ||
				state.detailedSerie.UUID !== seriesUUID
			) {
				return;
			}

			const seasons = sortSeasonsMeta(state.detailedSerie.seasons);
			const movies = [...state.detailedMovies].sort((a, b) => a.movie_IDX - b.movie_IDX);
			let nextTab: ContentTab =
				seasons.length > 0 ? 'seasons' : movies.length > 0 ? 'movies' : 'seasons';
			let nextSeason =
				bootSeason && seasons.some((season) => season.UUID === bootSeason) ? bootSeason : '';
			let entityToSelect: string | null = null;

			if (bootMovie) {
				const movie = movies.find((item) => item.UUID === bootMovie);
				if (movie) {
					entityToSelect = movie.UUID;
					nextTab = 'movies';
				}
			}
			if (!entityToSelect && bootEpisode) {
				const seasonWithEpisode = state.detailedSeasons.find((season) =>
					season.episodes.some((episode) => episode.UUID === bootEpisode),
				);
				if (seasonWithEpisode) {
					entityToSelect = bootEpisode;
					if (!nextSeason) nextSeason = seasonWithEpisode.UUID;
					nextTab = 'seasons';
				}
			}
			if (
				!entityToSelect &&
				bootSeason &&
				seasons.some((season) => season.UUID === bootSeason) &&
				!state.detailedSeasons.some((season) => season.UUID === bootSeason)
			) {
				await ensureSeasonLoaded(seriesUUID, bootSeason);
				if (cancelled) return;
				nextSeason = bootSeason;
			}
			if (!nextSeason && seasons.length > 0) {
				nextSeason = seasons[0]?.UUID ?? '';
			}

			const latest = useStore.getState();
			if (entityToSelect) latest.selectEntity(entityToSelect);
			else latest.selectEntity(null);
			setActiveTab(nextTab);
			setSelectedSeasonUUID(nextSeason);
			bootedSeriesRef.current = seriesUUID;
			lastAppliedRouteSigRef.current = `${bootEpisode ?? ''}|${bootMovie ?? ''}|${bootSeason ?? ''}`;
			void historyPromise.catch(() => undefined);
			void progressPromise.catch(() => undefined);
		};

		void boot();
		return () => {
			cancelled = true;
			if (bootedSeriesRef.current === seriesUUID) bootedSeriesRef.current = '';
		};
	}, [
		seriesUUID,
		bootNonce,
		loadWatchOverview,
		loadWatchHistory,
		loadSeasonProgress,
		fetchSeries,
		fetchPlaylists,
		ensureSeasonLoaded,
	]);

	// Route query changes after boot (back/forward links or programmatic params).
	const routeQuerySignature = `${paramEpisode ?? ''}|${paramMovie ?? ''}|${paramSeason ?? ''}`;

	useEffect(() => {
		if (!seriesUUID || bootedSeriesRef.current !== seriesUUID) return;
		if (routeQuerySignature === lastAppliedRouteSigRef.current) return;
		lastAppliedRouteSigRef.current = routeQuerySignature;

		const state = useStore.getState();
		if (state.activeSeriesUUID !== seriesUUID) return;
		const target = paramMovie || paramEpisode || null;

		if (target) {
			const isMovie = target.startsWith('MO-');
			const loaded = isMovie
				? state.detailedMovies.some((movie) => movie.UUID === target)
				: state.detailedSeasons.some((season) =>
						season.episodes.some((episode) => episode.UUID === target),
					);
			if (!loaded) {
				void (async () => {
					const ok = await loadWatchOverview(seriesUUID, {
						episodeUUID: paramEpisode || undefined,
					});
					if (!ok || lastAppliedRouteSigRef.current !== routeQuerySignature) return;
					const latest = useStore.getState();
					if (latest.activeSeriesUUID !== seriesUUID) return;
					const foundSeason = latest.detailedSeasons.find((season) =>
						season.episodes.some((episode) => episode.UUID === target),
					);
					const foundMovie = latest.detailedMovies.find((movie) => movie.UUID === target);
					if (foundSeason) {
						latest.selectEntity(target);
						setActiveTab('seasons');
						setSelectedSeasonUUID(paramSeason || foundSeason.UUID);
						setAutoPlayOnMount(false);
					} else if (foundMovie) {
						latest.selectEntity(target);
						setActiveTab('movies');
						setAutoPlayOnMount(false);
					}
				})();
				return;
			}
			if (state.selectedEntity?.UUID !== target) {
				state.selectEntity(target);
				setAutoPlayOnMount(false);
			}
			if (isMovie) {
				setActiveTab('movies');
			} else {
				setActiveTab('seasons');
				const season = state.detailedSeasons.find((item) =>
					item.episodes.some((episode) => episode.UUID === target),
				);
				if (season && season.UUID !== selectedSeasonUUID) setSelectedSeasonUUID(season.UUID);
			}
		} else if (state.selectedEntity) {
			state.selectEntity(null);
			setAutoPlayOnMount(false);
		}

		if (paramSeason && paramSeason !== selectedSeasonUUID) {
			setSelectedSeasonUUID(paramSeason);
		}
	}, [
		routeQuerySignature,
		seriesUUID,
		paramEpisode,
		paramMovie,
		paramSeason,
		selectedSeasonUUID,
		loadWatchOverview,
	]);

	useEffect(() => {
		if (paramViewMode === 'list' || paramViewMode === 'compact') {
			setViewMode(paramViewMode);
		}
	}, [paramViewMode]);

	// Lazy-load the selected season if it was not part of the overview payload.
	useEffect(() => {
		if (
			!seriesUUID ||
			!selectedSeasonUUID ||
			activeSeriesUUID !== seriesUUID ||
			!detailedSerie ||
			detailedSerie.UUID !== seriesUUID
		) {
			return;
		}
		if (detailedSeasons.some((season) => season.UUID === selectedSeasonUUID)) return;
		if (seasonLoading[selectedSeasonUUID] || seasonErrors[selectedSeasonUUID]) return;
		void ensureSeasonLoaded(seriesUUID, selectedSeasonUUID);
	}, [
		seriesUUID,
		selectedSeasonUUID,
		activeSeriesUUID,
		detailedSerie,
		detailedSeasons,
		seasonLoading,
		seasonErrors,
		ensureSeasonLoaded,
	]);

	// Reset transient playback state whenever the selected entity changes.
	useEffect(() => {
		setSeekRequest((request) => request?.entity === selectedEntity?.UUID ? request : null);
		setDismissedLatestUUID((uuid) => uuid === selectedEntity?.UUID ? uuid : null);
	}, [selectedEntity?.UUID]);

	const hasOverview = activeSeriesUUID === seriesUUID && detailedSerie?.UUID === seriesUUID;
	const seriesMeta = hasOverview ? detailedSerie : null;
	const sortedSeasonMeta = useMemo(() => sortSeasonsMeta(seriesMeta?.seasons), [seriesMeta]);
	const sortedMovies = useMemo(
		() => (hasOverview ? [...detailedMovies].sort((a, b) => a.movie_IDX - b.movie_IDX) : []),
		[hasOverview, detailedMovies],
	);

	const prefetchSeason = useCallback(
		(seasonUUID: string) => {
			if (!seriesUUID || !seasonUUID) return;
			const state = useStore.getState();
			if (state.activeSeriesUUID !== seriesUUID) return;
			if (seasonUUID === selectedSeasonUUID) return;
			if (state.detailedSeasons.some((season) => season.UUID === seasonUUID)) return;
			if (state.seasonLoading[seasonUUID] || state.seasonErrors[seasonUUID]) return;
			void state.ensureSeasonLoaded(seriesUUID, seasonUUID);
		},
		[seriesUUID, selectedSeasonUUID],
	);

	useEffect(() => {
		if (!hasOverview || !selectedSeasonUUID) return;
		const index = sortedSeasonMeta.findIndex((season) => season.UUID === selectedSeasonUUID);
		if (index === -1 || sortedSeasonMeta.length < 2) return;
		for (const offset of [-1, 1]) {
			const adjacent = sortedSeasonMeta[index + offset];
			if (adjacent) prefetchSeason(adjacent.UUID);
		}
	}, [
		hasOverview,
		selectedSeasonUUID,
		sortedSeasonMeta,
		detailedSeasons,
		seasonLoading,
		seasonErrors,
		prefetchSeason,
	]);

	useEffect(() => {
		if (paramPlaylist) void fetchPlaylists();
	}, [paramPlaylist, fetchPlaylists]);

	useEffect(() => {
		if (!seriesUUID || !hasOverview) return;
		if (!authToken) {
			clearSeriesUpdates();
			return;
		}
		void fetchSeriesUpdates(seriesUUID);
		if (!paramPlaylist) void loadRelated(seriesUUID, 5);
		return () => {
			clearSeriesUpdates();
		};
	}, [
		seriesUUID,
		hasOverview,
		authToken,
		paramPlaylist,
		fetchSeriesUpdates,
		loadRelated,
		clearSeriesUpdates,
	]);

	const { missingSeasons, missingEpisodes } = useMemo(() => {
		const known = new Set(sortedSeasonMeta.map((season) => season.season_IDX));
		const grouped = new Map<number, number>();
		const episodes: MissingEpisodeCard[] = [];
		for (const entry of seriesUpdates) {
			const parsed = entry.parsed;
			if (!parsed || parsed.movie) continue;
			const rawSeason = parsed.season ?? parsed.season_IDX;
			const rawEpisode = parsed.episode ?? parsed.episode_IDX;
			if (rawSeason === undefined || rawSeason === null || String(rawSeason).trim() === '') {
				continue;
			}
			const season = Number(rawSeason);
			if (!Number.isFinite(season)) continue;
			const episode =
				rawEpisode !== undefined && rawEpisode !== null && String(rawEpisode).trim() !== ''
					? Number(rawEpisode)
					: undefined;
			if (!known.has(season)) {
				grouped.set(season, (grouped.get(season) ?? 0) + 1);
				continue;
			}
			episodes.push({
				fileName: entry.file || parsed.title || 'Unknown episode',
				seasonIndex: season,
				episodeIndex: episode !== undefined && Number.isFinite(episode) ? episode : undefined,
				language: typeof parsed.language === 'string' ? parsed.language : undefined,
			});
		}
		const missing: MissingSeason[] = [...grouped.entries()]
			.sort(([a], [b]) => a - b)
			.map(([season, episodeCount]) => ({ season, episodeCount }));
		return { missingSeasons: missing, missingEpisodes: episodes };
	}, [seriesUpdates, sortedSeasonMeta]);

	const historyByWatchable = useMemo(() => {
		const map = new Map<string, WatchHistory>();
		for (const entry of watchHistory) map.set(entry.watchable_UUID, entry);
		return map;
	}, [watchHistory]);

	const progressByMovie = useMemo(() => {
		const result: Record<string, number> = {};
		for (const movie of sortedMovies) {
			const entry = historyByWatchable.get(movie.UUID);
			result[movie.UUID] = watchProgressPercent(entry?.watchTime, movie.watchableEntitys);
		}
		return result;
	}, [sortedMovies, historyByWatchable]);

	const progressBySeason = useMemo(() => {
		const result: Record<string, number> = {};
		for (const season of sortedSeasonMeta) {
			const summary = seasonProgress[season.UUID];
			const loaded = detailedSeasons.find((item) => item.UUID === season.UUID);
			// Summary data covers unloaded seasons. For loaded episodes, reflect
			// local playback and socket updates without waiting for a refresh.
			if (loaded && loaded.episodes.length > 0 && !watchHistoryLoading && !watchHistoryError) {
				let watchedCount = 0;
				for (const episode of loaded.episodes) {
					const entry = historyByWatchable.get(episode.UUID);
					const percent = watchProgressPercent(entry?.watchTime, episode.watchableEntitys);
					if (isWatchedPercent(percent)) watchedCount += 1;
				}
				result[season.UUID] =
					watchedCount === loaded.episodes.length
						? 100
						: Math.min(99, Math.round((watchedCount / loaded.episodes.length) * 100));
			} else {
				result[season.UUID] = summary?.percent ?? 0;
			}
		}
		return result;
	}, [sortedSeasonMeta, seasonProgress, detailedSeasons, historyByWatchable, watchHistoryLoading, watchHistoryError]);

	const firstEpisode = useMemo(() => {
		const seasons = [...detailedSeasons].sort((a, b) => a.season_IDX - b.season_IDX);
		for (const season of seasons) {
			const episodes = [...season.episodes].sort((a, b) => a.episode_IDX - b.episode_IDX);
			if (episodes[0]) return episodes[0];
		}
		return null;
	}, [detailedSeasons]);

	const latestResumeEntry = useMemo(() => {
		if (!hasOverview) return null;
		const entries = [...watchHistory].sort((a, b) => historyTimestamp(b) - historyTimestamp(a));
		for (const entry of entries) {
			if (entry.watchTime <= 1) continue;
			if (entry.watchable_UUID.startsWith('MO-')) {
				const movie = detailedMovies.find((item) => item.UUID === entry.watchable_UUID);
				if (!movie || isWatchedPercent(progressByMovie[movie.UUID] ?? 0)) continue;
				return entry;
			}
			let found: DetailedEpisode | undefined;
			for (const season of detailedSeasons) {
				const episode = season.episodes.find((item) => item.UUID === entry.watchable_UUID);
				if (episode) {
					found = episode;
					break;
				}
			}
			if (found) {
				const history = historyByWatchable.get(found.UUID);
				const percent = watchProgressPercent(history?.watchTime, found.watchableEntitys);
				if (isWatchedPercent(percent)) continue;
			}
			return entry;
		}
		return null;
	}, [
		hasOverview,
		watchHistory,
		detailedMovies,
		detailedSeasons,
		historyByWatchable,
		progressByMovie,
	]);

	const selectedIsMovie = Boolean(selectedEntity?.UUID.startsWith('MO-'));
	const entityTitle = !selectedEntity
		? ''
		: selectedIsMovie
			? (selectedEntity as DetailedMovie).primaryName
			: `Episode ${(selectedEntity as DetailedEpisode).episode_IDX}`;
	const displayTitle = seriesMeta?.infos?.title || seriesMeta?.title || '';
	const seasonLayout = user?.settings?.seasonPicker?.value || 'timeline';
	const canEditSeries = Boolean(user && user.role >= Role.Mod && hasOverview && seriesMeta);
	const playerTitle = !selectedEntity
		? ''
		: selectedIsMovie
			? (selectedEntity as DetailedMovie).primaryName
			: `${seriesMeta?.title || displayTitle} - ${String(
					(selectedEntity as DetailedEpisode).season_IDX,
				).padStart(2, '0')}x${String(
					(selectedEntity as DetailedEpisode).episode_IDX,
				).padStart(2, '0')}`;
	const entitySubtitle = !selectedEntity
		? ''
		: selectedIsMovie
			? `Movie · ${displayTitle}`
			: `Season ${(selectedEntity as DetailedEpisode).season_IDX} · ${displayTitle}`;

	const languageOptions = useMemo<LanguageOption[]>(() => {
		if (!selectedEntity) return [];
		const seen = new Set<string>();
		const options: LanguageOption[] = [];
		for (const watchable of selectedEntity.watchableEntitys) {
			if (seen.has(watchable.lang)) continue;
			seen.add(watchable.lang);
			options.push({ lang: watchable.lang, label: languageLabel(watchable.lang) });
		}
		return options;
	}, [selectedEntity]);

	const playerSource = useMemo(() => {
		if (!seriesMeta || !selectedEntity || !selectedWatchableEntity) return null;
		return {
			uri: buildVideoUrl(selectedWatchableEntity, authToken),
			metadata: {
				title: displayTitle || 'CineFinn',
				artist: 'season_IDX' in selectedEntity
					? `Season ${selectedEntity.season_IDX}, Episode ${selectedEntity.episode_IDX}`
					: selectedEntity.primaryName || `Movie ${selectedEntity.movie_IDX}`,
				// v2 serves images publicly. Keep the account token out of system media metadata.
				artwork: seriesMeta.infos?.image || seriesMeta.infos?.imageURL
					? seriesCoverUrl(seriesMeta)
					: undefined,
			},
		};
	}, [authToken, displayTitle, selectedEntity, selectedWatchableEntity, seriesMeta]);
	const currentHistoryEntry = selectedEntity
		? historyByWatchable.get(selectedEntity.UUID)
		: undefined;
	const showJumpToLatest = Boolean(
		selectedEntity &&
			currentHistoryEntry &&
			currentHistoryEntry.watchTime > 1 &&
			dismissedLatestUUID !== selectedEntity.UUID &&
			user?.settings?.showLatestWatchButton?.value !== false,
	);

	const selectedSeasonMeta = sortedSeasonMeta.find((season) => season.UUID === selectedSeasonUUID);
	const selectedSeason = detailedSeasons.find((season) => season.UUID === selectedSeasonUUID);
	const selectedSeasonError = selectedSeasonUUID ? seasonErrors[selectedSeasonUUID] || '' : '';
	const hasSeasons = sortedSeasonMeta.length > 0;
	const hasMovies = sortedMovies.length > 0;
	const effectiveTab: ContentTab =
		activeTab === 'seasons' && hasSeasons
			? 'seasons'
			: activeTab === 'movies' && hasMovies
				? 'movies'
				: hasSeasons
					? 'seasons'
					: hasMovies
						? 'movies'
						: 'seasons';

	const canNavigate = useMemo(() => {
		if (!selectedEntity) return { prev: false, next: false };
		if (selectedEntity.UUID.startsWith('MO-')) {
			const index = sortedMovies.findIndex((movie) => movie.UUID === selectedEntity.UUID);
			return {
				prev: index > 0,
				next: index >= 0 && index < sortedMovies.length - 1,
			};
		}
		const currentSeason = detailedSeasons.find((season) =>
			season.episodes.some((episode) => episode.UUID === selectedEntity.UUID),
		);
		if (!currentSeason) return { prev: false, next: false };
		const episodes = [...currentSeason.episodes].sort((a, b) => a.episode_IDX - b.episode_IDX);
		const index = episodes.findIndex((episode) => episode.UUID === selectedEntity.UUID);
		const prevSame = index > 0;
		const nextSame = index >= 0 && index < episodes.length - 1;
		const metaIndex = sortedSeasonMeta.findIndex((season) => season.UUID === currentSeason.UUID);
		if (metaIndex === -1) return { prev: prevSame, next: nextSame };
		let prevSeason = false;
		let nextSeason = false;
		for (let i = 0; i < metaIndex; i += 1) {
			if ((Number(sortedSeasonMeta[i]?.episodes) || 0) > 0) {
				prevSeason = true;
				break;
			}
		}
		for (let i = metaIndex + 1; i < sortedSeasonMeta.length; i += 1) {
			if ((Number(sortedSeasonMeta[i]?.episodes) || 0) > 0) {
				nextSeason = true;
				break;
			}
		}
		return { prev: prevSame || prevSeason, next: nextSame || nextSeason };
	}, [selectedEntity, sortedMovies, detailedSeasons, sortedSeasonMeta]);

	const activePlaylist = useMemo(
		() => (paramPlaylist ? playlists.find((playlist) => playlist.UUID === paramPlaylist) : undefined),
		[paramPlaylist, playlists],
	);

	const playlistRelated = useMemo<FrontendSeries[]>(() => {
		if (!activePlaylist) return [];
		return activePlaylist.items
			.filter((uuid) => uuid !== seriesUUID)
			.map((uuid) => seriesByUUID[uuid])
			.filter((item): item is FrontendSeries => Boolean(item))
			.slice(0, 10);
	}, [activePlaylist, seriesUUID, seriesByUUID]);

	const genreRelated = useMemo<FrontendSeries[]>(() => {
		if (!hasOverview) return [];
		const current = seriesByUUID[seriesUUID];
		const primaryTag = current?.tags?.[0];
		if (!primaryTag) return [];
		return series
			.filter((item) => item.UUID !== seriesUUID && (item.tags ?? []).includes(primaryTag))
			.slice(0, 10);
	}, [hasOverview, seriesByUUID, seriesUUID, series]);

	const apiRelated = useMemo<FrontendSeries[]>(() => {
		if (playlistRelated.length > 0) return [];
		return relatedSeriesUUIDs
			.map((uuid) => seriesByUUID[uuid])
			.filter((item): item is FrontendSeries => Boolean(item))
			.slice(0, 5);
	}, [playlistRelated.length, relatedSeriesUUIDs, seriesByUUID]);

	const relatedFromPlaylist = playlistRelated.length > 0;
	const relatedTitle = relatedFromPlaylist
		? `More from ${activePlaylist?.name ?? 'playlist'}`
		: 'More like this';
	const relatedSeries = relatedFromPlaylist
		? playlistRelated
		: apiRelated.length > 0
			? apiRelated
			: genreRelated.slice(0, 5);

	const coverUri = seriesMeta ? seriesCoverUrl(seriesMeta, authToken) : '';
	const dateRange = seriesMeta ? formatDateRange(seriesMeta) : '';
	const totalEpisodes = sortedSeasonMeta.reduce(
		(sum, season) => sum + (Number(season.episodes) || 0),
		0,
	);
	const heroMetaParts = [
		dateRange,
		totalEpisodes > 0 ? `${totalEpisodes} ${totalEpisodes === 1 ? 'episode' : 'episodes'}` : '',
		sortedMovies.length > 0
			? `${sortedMovies.length} ${sortedMovies.length === 1 ? 'movie' : 'movies'}`
			: '',
	].filter(Boolean);
	const primaryLabel = latestResumeEntry
		? 'Resume'
		: firstEpisode
			? `Play ${episodeCode(firstEpisode.season_IDX, firstEpisode.episode_IDX)}`
			: sortedMovies[0]
				? 'Play movie'
				: 'Nothing to play';
	const primaryDisabled = !latestResumeEntry && !firstEpisode && sortedMovies.length === 0;

	const selectEpisode = (
		episodeUUID: string,
		seasonUUID: string,
		options: { autoplay?: boolean } = {},
	) => {
		const state = useStore.getState();
		if (state.activeSeriesUUID !== seriesUUID) return;
		setSelectedSeasonUUID(seasonUUID);
		setActiveTab('seasons');
		if (state.selectedEntity?.UUID === episodeUUID) return;
		const exists = state.detailedSeasons.some((season) =>
			season.episodes.some((episode) => episode.UUID === episodeUUID),
		);
		if (!exists) return;
		const hadEntity = Boolean(state.selectedEntity);
		const shouldPlay = options.autoplay === true || !hadEntity || wasPlayingRef.current;
		state.selectEntity(episodeUUID);
		setAutoPlayOnMount(shouldPlay);
		setNotice(null);
		setQueryParams({ episode: episodeUUID, movie: null, season: seasonUUID });
		scrollToPlayer();
	};

	const selectMovie = (movieUUID: string, options: { autoplay?: boolean } = {}) => {
		const state = useStore.getState();
		if (state.activeSeriesUUID !== seriesUUID) return;
		setActiveTab('movies');
		if (state.selectedEntity?.UUID === movieUUID) return;
		if (!state.detailedMovies.some((movie) => movie.UUID === movieUUID)) return;
		const hadEntity = Boolean(state.selectedEntity);
		const shouldPlay = options.autoplay === true || !hadEntity || wasPlayingRef.current;
		state.selectEntity(movieUUID);
		setAutoPlayOnMount(shouldPlay);
		setNotice(null);
		setQueryParams({ movie: movieUUID, episode: null, season: null });
		scrollToPlayer();
	};

	const closePlayer = () => {
		const state = useStore.getState();
		wasPlayingRef.current = false;
		state.selectEntity(null);
		setAutoPlayOnMount(false);
		setSeekRequest(null);
		setDismissedLatestUUID(null);
		setQueryParams({ episode: null, movie: null });
	};

	const handleEpisodeClick = (episode: DetailedEpisode) => {
		const state = useStore.getState();
		if (state.selectedEntity?.UUID === episode.UUID) {
			closePlayer();
			return;
		}
		selectEpisode(episode.UUID, episode.season_UUID);
	};

	const handleMovieClick = (movieUUID: string) => {
		const state = useStore.getState();
		if (state.selectedEntity?.UUID === movieUUID) {
			closePlayer();
			return;
		}
		selectMovie(movieUUID);
	};

	const handleSelectLanguage = (lang: string) => {
		if (selectedWatchableEntity?.lang === lang) return;
		setLanguage(lang);
		scrollToPlayer();
	};

	const handleVolumeChange = useCallback((nextVolume: number) => {
		const state = useStore.getState();
		if (!state.user) return;
		const value = Math.max(0, Math.min(1, Number.isFinite(nextVolume) ? nextVolume : 1));
		const nextSettings = {
			...state.user.settings,
			volume: { ...state.user.settings.volume, value },
		};
		state.setUserSettings(nextSettings);
		queueSettingsUpdate(nextSettings, false);
	}, []);

	const handleSetViewMode = (mode: 'list' | 'compact') => {
		setViewMode(mode);
		setQueryParams({ viewMode: mode });
	};

	const handleSaveSeries = async (input: SeriesEditInput): Promise<ActionResult> => {
		setSavingSeries(true);
		const result = await updateSeriesInfo(seriesUUID, input);
		setSavingSeries(false);
		if (result.ok) {
			setEditingSeries(false);
			setNotice({ kind: 'success', text: 'Series info updated.' });
		}
		return result;
	};

	const resumeEntry = (entry: WatchHistory) => {
		setSeekRequest({ id: Date.now(), time: entry.watchTime, entity: entry.watchable_UUID });
		setDismissedLatestUUID(entry.watchable_UUID);
	};

	const handlePlaybackTimeUpdate = (time: number) => {
		if (!selectedWatchableEntity || useStore.getState().activeSeriesUUID !== seriesUUID) return;
		void updateWatchTime(selectedWatchableEntity.watchable_UUID, time);
	};

	const handleEntityPlayingChange = (entityUUID: string, playing: boolean) => {
		if (!entityUUID || selectedEntityUUIDRef.current !== entityUUID) return;
		wasPlayingRef.current = playing;
	};

	const handlePlaybackEnded = (_time: number) => {
		const settings = useStore.getState().user?.settings;
		if (settings?.autoSkip?.value === false) return;
		void switchToRef.current(1, true);
	};

	const switchTo = async (direction: 1 | -1, autoplay = false): Promise<boolean> => {
		if (navBusyRef.current) return false;
		navBusyRef.current = true;
		try {
			const state = useStore.getState();
			if (state.activeSeriesUUID !== seriesUUID) return false;
			const current = state.selectedEntity;
			if (!current) return false;

			if (current.UUID.startsWith('MO-')) {
				const movies = [...state.detailedMovies].sort((a, b) => a.movie_IDX - b.movie_IDX);
				const index = movies.findIndex((movie) => movie.UUID === current.UUID);
				const target = index >= 0 ? movies[index + direction] : undefined;
				if (!target) return false;
				selectMovie(target.UUID, { autoplay });
				return true;
			}

			const currentSeason = state.detailedSeasons.find((season) =>
				season.episodes.some((episode) => episode.UUID === current.UUID),
			);
			if (!currentSeason) return false;
			const episodes = [...currentSeason.episodes].sort((a, b) => a.episode_IDX - b.episode_IDX);
			const index = episodes.findIndex((episode) => episode.UUID === current.UUID);
			if (index === -1) return false;
			const adjacent = episodes[index + direction];
			if (adjacent) {
				selectEpisode(adjacent.UUID, currentSeason.UUID, { autoplay });
				return true;
			}

			const seasonsMeta = sortSeasonsMeta(state.detailedSerie?.seasons);
			const metaIndex = seasonsMeta.findIndex((season) => season.UUID === currentSeason.UUID);
			if (metaIndex === -1) return false;
			for (let i = metaIndex + direction; i >= 0 && i < seasonsMeta.length; i += direction) {
				const meta = seasonsMeta[i];
				if (!meta || (Number(meta.episodes) || 0) <= 0) continue;
				const nextSeason = await state.ensureSeasonLoaded(seriesUUID, meta.UUID);
				if (useStore.getState().selectedEntity?.UUID !== current.UUID) return false;
				if (!nextSeason) {
					if (useStore.getState().activeSeriesUUID === seriesUUID) {
						setNotice({
							kind: 'error',
							text:
								direction > 0
									? 'Could not load the next season.'
									: 'Could not load the previous season.',
						});
					}
					return false;
				}
				const nextEpisodes = [...nextSeason.episodes].sort(
					(a, b) => a.episode_IDX - b.episode_IDX,
				);
				if (nextEpisodes.length === 0) continue;
				const target = direction > 0 ? nextEpisodes[0] : nextEpisodes[nextEpisodes.length - 1];
				if (target) {
					selectEpisode(target.UUID, nextSeason.UUID, { autoplay });
					return true;
				}
			}
			return false;
		} finally {
			navBusyRef.current = false;
		}
	};
	switchToRef.current = switchTo;

	const handlePrimaryAction = async () => {
		if (resumingFromHistory) return;
		if (latestResumeEntry) {
			if (latestResumeEntry.watchable_UUID.startsWith('MO-')) {
				const movie = sortedMovies.find((item) => item.UUID === latestResumeEntry.watchable_UUID);
				if (movie) {
					resumeEntry(latestResumeEntry);
					selectMovie(movie.UUID, { autoplay: true });
					return;
				}
			} else {
				const state = useStore.getState();
				let season: DetailedSeason | undefined = state.detailedSeasons.find((item) =>
					item.episodes.some((episode) => episode.UUID === latestResumeEntry.watchable_UUID),
				);
				if (!season) {
					setResumingFromHistory(true);
					try {
						const ok = await state.loadWatchOverview(seriesUUID, {
							episodeUUID: latestResumeEntry.watchable_UUID,
						});
						if (ok && useStore.getState().activeSeriesUUID === seriesUUID) {
							season = useStore
								.getState()
								.detailedSeasons.find((item) =>
									item.episodes.some(
										(episode) => episode.UUID === latestResumeEntry.watchable_UUID,
									),
								);
						}
					} finally {
						setResumingFromHistory(false);
					}
				}
				if (season) {
					const episode = season.episodes.find((item) => item.UUID === latestResumeEntry.watchable_UUID);
					if (episode && !isWatchedPercent(watchProgressPercent(latestResumeEntry.watchTime, episode.watchableEntitys))) {
						resumeEntry(latestResumeEntry);
					}
					selectEpisode(latestResumeEntry.watchable_UUID, season.UUID, { autoplay: true });
					return;
				}
				setNotice({
					kind: 'error',
					text: 'Could not open the last watched episode. Pick one from the list below.',
				});
				return;
			}
		}
		if (firstEpisode) {
			selectEpisode(firstEpisode.UUID, firstEpisode.season_UUID, { autoplay: true });
			return;
		}
		const firstMovie = sortedMovies[0];
		if (firstMovie) selectMovie(firstMovie.UUID, { autoplay: true });
	};

	const handleSelectSeason = (uuid: string) => {
		setSelectedSeasonUUID(uuid);
		setActiveTab('seasons');
		setNotice(null);
		setQueryParams({ season: uuid });
		if (seriesUUID) {
			const state = useStore.getState();
			if (
				state.activeSeriesUUID === seriesUUID &&
				!state.detailedSeasons.some((season) => season.UUID === uuid) &&
				!state.seasonLoading[uuid]
			) {
				void state.ensureSeasonLoaded(seriesUUID, uuid);
			}
		}
	};

	const handleMarkSeason = async (watched: boolean) => {
		if (!selectedSeasonUUID || markingSeason) return;
		setMarkingSeason(true);
		setNotice(null);
		const result = await markSeasonWatched(selectedSeasonUUID, watched);
		setMarkingSeason(false);
		if (result.ok) {
			setNotice({
				kind: 'success',
				text: watched ? 'Season marked as watched.' : 'Season marked as unwatched.',
			});
		} else {
			setNotice({ kind: 'error', text: result.error || 'Could not update this season.' });
		}
	};

	const handleToggleMovie = async (movieUUID: string, watched: boolean) => {
		if (markingMovieUUID || markingAllMovies) return;
		setMarkingMovieUUID(movieUUID);
		setNotice(null);
		const result = await markMovieWatched(movieUUID, watched);
		setMarkingMovieUUID(null);
		if (result.ok) {
			setNotice({
				kind: 'success',
				text: watched ? 'Movie marked as watched.' : 'Movie marked as unwatched.',
			});
		} else {
			setNotice({ kind: 'error', text: result.error || 'Could not update this movie.' });
		}
	};

	const handleMarkAllMovies = async (watched: boolean) => {
		if (markingMovieUUID || markingAllMovies || sortedMovies.length === 0) return;
		setMarkingAllMovies(watched ? 'watched' : 'unwatched');
		setNotice(null);
		let failed = 0;
		let lastError = '';
		for (const movie of sortedMovies) {
			const result = await markMovieWatched(movie.UUID, watched);
			if (!result.ok) {
				failed += 1;
				lastError = result.error || '';
			}
		}
		setMarkingAllMovies(null);
		if (failed === 0) {
			setNotice({
				kind: 'success',
				text: watched ? 'All movies marked as watched.' : 'All movies marked as unwatched.',
			});
		} else {
			setNotice({
				kind: 'error',
				text: `${failed} of ${sortedMovies.length} movies could not be updated.${
					lastError ? ` ${lastError}` : ''
				}`,
			});
		}
	};

	const openRelated = (item: FrontendSeries) => {
		if (relatedFromPlaylist && activePlaylist) {
			router.push({
				pathname: '/watch/[uuid]',
				params: { uuid: item.UUID, playlist: activePlaylist.UUID },
			});
			return;
		}
		router.push({ pathname: '/watch/[uuid]', params: { uuid: item.UUID } });
	};

	const isDisabled = Boolean(
		seriesMeta?.infos?.disabled ||
			(seriesUUID ? seriesByUUID[seriesUUID]?.infos?.disabled : false),
	);

	const headerRight =
		hasOverview && !isDisabled && seriesUUID ? (
			<IconButton
				name="add"
				variant="surface"
				containerSize={36}
				size={20}
				accessibilityLabel="Add series to playlist"
				onPress={() => setPlaylistModalOpen(true)}
			/>
		) : undefined;

	const overviewErrorForSeries =
		activeSeriesUUID === seriesUUID && !watchOverviewLoading ? watchOverviewError : '';
	const showOverviewError = !hasOverview && Boolean(overviewErrorForSeries);
	const showOverviewLoading = !hasOverview && !showOverviewError;
	const { container, fullscreen, toggle } = usePlayerFullscreen(
		isFocused && hasOverview && !isDisabled && !!playerSource,
	);
	const toggleFullscreen = useCallback(() => {
		if (!dockPlayer) scrollRef.current?.scrollTo({ y: 0, animated: false });
		toggle();
	}, [toggle]);

	if (!seriesUUID) {
		return (
			<View style={styles.root}>
				<StackHeader title="Watch" />
				<EmptyState
					icon="help-circle-outline"
					title="Title not found"
					description="This watch link is missing a series ID."
					actionLabel="Go to Browse"
					actionIcon="compass-outline"
					onAction={() => router.dismissTo('/browse')}
				/>
			</View>
		);
	}

	if (showOverviewError) {
		return (
			<View style={styles.root}>
				<StackHeader title="Watch" />
				<ErrorView
					title="Could not load this title"
					message={overviewErrorForSeries || 'Something went wrong.'}
					onRetry={() => setBootNonce((value) => value + 1)}
				/>
			</View>
		);
	}

	if (showOverviewLoading || !seriesMeta) {
		return (
			<View style={styles.root}>
				<StackHeader title="Watch" />
				<LoadingView message="Loading title…" />
			</View>
		);
	}

	if (isDisabled) {
		return (
			<View style={styles.root}>
				<StackHeader title={displayTitle || 'Watch'} />
				<EmptyState
					icon="cloud-offline-outline"
					title="Video data is not available yet"
					description="This title is still being prepared or has been disabled by the server. Check back later or explore another series."
					actionLabel="Back to Browse"
					actionIcon="compass-outline"
					onAction={() => router.dismissTo('/browse')}
				/>
			</View>
		);
	}

	const previous = () => { void switchTo(-1, false); };
	const next = () => { void switchTo(1, false); };
	const player = selectedEntity && playerSource && selectedWatchableEntity ? (
		<VideoPlayer
			key={selectedEntity.UUID}
			entityKey={selectedEntity.UUID}
			fullscreen={fullscreen}
			onToggleFullscreen={toggleFullscreen}
			title={playerTitle || entityTitle}
			showTitleContainer={user?.settings?.showVideoTitleContainer?.value !== false}
			initialVolume={Platform.OS === 'web' ? user?.settings?.volume?.value : 1}
			source={playerSource}
			developerMode={user?.settings.developerMode.value}
			segments={selectedWatchableEntity.segments}
			skipSegments={user?.settings.skipSegments.value}
			previewUrl={(index) => previewImageUrl(
				seriesUUID, selectedWatchableEntity.watchable_UUID, selectedWatchableEntity.UUID,
				`preview${index}.jpg`, authToken,
			)}
			autoPlayOnMount={autoPlayOnMount}
			paused={!isFocused}
			seekRequest={seekRequest?.entity === selectedEntity.UUID ? seekRequest : null}
			onTimeUpdate={handlePlaybackTimeUpdate}
			onEnded={handlePlaybackEnded}
			onPlayingChange={(playing) => handleEntityPlayingChange(selectedEntity.UUID, playing)}
			onVolumeChange={Platform.OS === 'web' ? handleVolumeChange : undefined}
			canPrevious={canNavigate.prev}
			canNext={canNavigate.next}
			onPrevious={previous}
			onNext={next}
		/>
	) : null;

	return (
		<View ref={container} style={[styles.root, fullscreen && styles.fullscreen]}>
			{!fullscreen && <StackHeader title={displayTitle || 'Watch'} right={headerRight} />}
			{dockPlayer && player}

			<ScrollView
				ref={scrollRef}
				style={fullscreen && dockPlayer ? styles.hidden : styles.flex}
				scrollEnabled={!fullscreen}
				contentContainerStyle={fullscreen ? styles.flex : styles.scrollContent}
				showsVerticalScrollIndicator={false}
			>
				{!dockPlayer && player}
				{selectedEntity ? (
					<PlayerSection
						fullscreen={fullscreen}
						entityTitle={entityTitle}
						entitySubtitle={entitySubtitle}
						hasSource={!!playerSource}
						languages={languageOptions}
						activeLanguage={selectedWatchableEntity?.lang ?? null}
						paused={!isFocused}
						showJumpToLatest={showJumpToLatest}
						latestTimeLabel={currentHistoryEntry ? formatDuration(currentHistoryEntry.watchTime) : undefined}
						onJumpToLatest={() => currentHistoryEntry && resumeEntry(currentHistoryEntry)}
						onSelectLanguage={handleSelectLanguage}
						canPrevious={canNavigate.prev}
						canNext={canNavigate.next}
						onPrevious={previous}
						onNext={next}
						onClose={closePlayer}
					/>
				) : editingSeries ? (
					<SeriesEditPanel
						series={seriesMeta}
						saving={savingSeries}
						onCancel={() => setEditingSeries(false)}
						onSave={handleSaveSeries}
					/>
				) : (
					<WatchHero
						seriesTitle={displayTitle || 'Untitled'}
						coverUri={coverUri}
						fallbackCoverUri={placeholderCover(seriesUUID)}
						metaParts={heroMetaParts}
						tags={seriesMeta.tags ?? []}
						description={seriesMeta.infos?.description ?? ''}
						primaryLabel={primaryLabel}
						primaryLoading={resumingFromHistory}
						primaryDisabled={primaryDisabled}
						onPrimary={() => { void handlePrimaryAction(); }}
						onAddToPlaylist={() => setPlaylistModalOpen(true)}
						canEdit={canEditSeries}
						onEdit={() => setEditingSeries(true)}
					/>
				)}

				<View style={fullscreen && styles.hidden}>
					{notice ? <NoticeBanner notice={notice} /> : null}

					{watchHistoryError ? (
						<InlineErrorBanner
							message={watchHistoryError}
							onRetry={() => {
								void loadWatchHistory(seriesUUID);
							}}
						/>
					) : null}

					{activePlaylist ? (
						<PlaylistBanner
							name={activePlaylist.name}
							onPress={() =>
								router.push({
									pathname: '/playlist/[uuid]',
									params: { uuid: activePlaylist.UUID },
								})
							}
						/>
					) : null}

					{hasSeasons || hasMovies ? (
						<>
							<View style={styles.tabs}>
								{hasSeasons ? (
									<Pressable
										accessibilityRole="button"
										accessibilityLabel={`Seasons, ${sortedSeasonMeta.length}`}
										accessibilityState={{ selected: effectiveTab === 'seasons' }}
										onPress={() => setActiveTab('seasons')}
										style={[
											styles.tab,
											effectiveTab === 'seasons' && styles.tabActive,
										]}
									>
										<Ionicons
											name="tv-outline"
											size={16}
											color={
												effectiveTab === 'seasons'
													? COLORS.white
													: COLORS.textSecondary
											}
										/>
										<Text
											style={[
												styles.tabText,
												effectiveTab === 'seasons' && styles.tabTextActive,
											]}
										>
											Seasons
										</Text>
										<View
											style={[
												styles.tabBadge,
												effectiveTab === 'seasons' && styles.tabBadgeActive,
											]}
										>
											<Text
												style={[
													styles.tabBadgeText,
													effectiveTab === 'seasons' &&
														styles.tabBadgeTextActive,
												]}
											>
												{sortedSeasonMeta.length}
											</Text>
										</View>
									</Pressable>
								) : null}

								{hasMovies ? (
									<Pressable
										accessibilityRole="button"
										accessibilityLabel={`Movies, ${sortedMovies.length}`}
										accessibilityState={{ selected: effectiveTab === 'movies' }}
										onPress={() => setActiveTab('movies')}
										style={[
											styles.tab,
											effectiveTab === 'movies' && styles.tabActive,
										]}
									>
										<Ionicons
											name="film-outline"
											size={16}
											color={
												effectiveTab === 'movies'
													? COLORS.white
													: COLORS.textSecondary
											}
										/>
										<Text
											style={[
												styles.tabText,
												effectiveTab === 'movies' && styles.tabTextActive,
											]}
										>
											Movies
										</Text>
										<View
											style={[
												styles.tabBadge,
												effectiveTab === 'movies' && styles.tabBadgeActive,
											]}
										>
											<Text
												style={[
													styles.tabBadgeText,
													effectiveTab === 'movies' &&
														styles.tabBadgeTextActive,
												]}
											>
												{sortedMovies.length}
											</Text>
										</View>
									</Pressable>
								) : null}
							</View>

							{effectiveTab === 'seasons' ? (
								<>
									<View style={styles.viewModeRow}>
										<Text style={styles.viewModeLabel}>Episode view</Text>
										<View style={styles.viewModeGroup}>
											<Pressable
												accessibilityRole="button"
												accessibilityLabel="List view"
												accessibilityState={{ selected: viewMode === 'list' }}
												onPress={() => handleSetViewMode('list')}
												style={[
													styles.viewModeButton,
													viewMode === 'list' && styles.viewModeButtonActive,
												]}
											>
												<Ionicons
													name="list-outline"
													size={16}
													color={
														viewMode === 'list'
															? COLORS.white
															: COLORS.textSecondary
													}
												/>
												<Text
													style={[
														styles.viewModeText,
														viewMode === 'list' &&
															styles.viewModeTextActive,
													]}
												>
													List
												</Text>
											</Pressable>
											<Pressable
												accessibilityRole="button"
												accessibilityLabel="Compact grid view"
												accessibilityState={{
													selected: viewMode === 'compact',
												}}
												onPress={() => handleSetViewMode('compact')}
												style={[
													styles.viewModeButton,
													viewMode === 'compact' &&
														styles.viewModeButtonActive,
												]}
											>
												<Ionicons
													name="grid-outline"
													size={16}
													color={
														viewMode === 'compact'
															? COLORS.white
															: COLORS.textSecondary
													}
												/>
												<Text
													style={[
														styles.viewModeText,
														viewMode === 'compact' &&
															styles.viewModeTextActive,
													]}
												>
													Compact
												</Text>
											</Pressable>
										</View>
									</View>
									{user?.settings?.developerMode?.value ? (
										<View style={styles.devCard}>
											<Text style={styles.devTitle}>Season debug</Text>
											<Text style={styles.devText}>
												seasonUUID: {selectedSeason?.UUID ?? '—'}{'\n'}
												seasonIdx: {selectedSeason?.season_IDX ?? '—'}{'\n'}
												episodeCount: {selectedSeason?.episodes.length ?? 0}{'\n'}
												missingSeasons: {missingSeasons.length} · missingEpisodes:{' '}
												{missingEpisodes.length}
												{seriesUpdatesError
													? `\nupdatesError: ${seriesUpdatesError}`
													: ''}
											</Text>
										</View>
									) : null}
									<SeasonBrowser
										seasonsMeta={sortedSeasonMeta}
										layout={seasonLayout}
										loadingSeasonUUIDs={seasonLoading}
										selectedSeasonUUID={selectedSeasonUUID}
										onSelectSeason={handleSelectSeason}
										onPrefetchSeason={prefetchSeason}
										progressBySeason={progressBySeason}
										selectedSeasonMeta={selectedSeasonMeta}
										selectedSeason={selectedSeason}
										seasonError={selectedSeasonError}
										onRetrySeason={() => {
											if (selectedSeasonUUID) {
												void ensureSeasonLoaded(
													seriesUUID,
													selectedSeasonUUID,
												);
											}
										}}
										historyByWatchable={historyByWatchable}
										currentEntityUUID={selectedEntity?.UUID}
										onSelectEpisode={handleEpisodeClick}
										markingSeason={markingSeason}
										actionsDisabled={
											markingMovieUUID !== null ||
											markingAllMovies !== null
										}
										onMarkSeason={(watched) => {
											void handleMarkSeason(watched);
										}}
										viewMode={viewMode}
										missingSeasons={missingSeasons}
										missingEpisodes={missingEpisodes}
									/>
								</>
							) : (
								<MoviesBrowser
									movies={sortedMovies}
									progressByMovie={progressByMovie}
									currentEntityUUID={selectedEntity?.UUID}
									onSelectMovie={handleMovieClick}
									markingMovieUUID={markingMovieUUID}
									markingAll={markingAllMovies}
									onToggleMovie={(movieUUID, watched) => {
										void handleToggleMovie(movieUUID, watched);
									}}
									onMarkAll={(watched) => {
										void handleMarkAllMovies(watched);
									}}
									actionsDisabled={markingSeason}
								/>
							)}
						</>
					) : (
						<View style={styles.noContent}>
							<Ionicons name="file-tray-outline" size={26} color={COLORS.muted} />
							<Text style={styles.noContentTitle}>No episodes or movies yet</Text>
							<Text style={styles.noContentText}>
								This series does not have any playable content at the moment.
							</Text>
						</View>
					)}

					<RelatedSeriesRail
						title={relatedTitle}
						series={relatedSeries}
						onPressSeries={openRelated}
					/>
				</View>
			</ScrollView>

			<AddToPlaylistModal
				visible={playlistModalOpen}
				seriesUUID={seriesUUID}
				seriesTitle={displayTitle || undefined}
				onClose={() => setPlaylistModalOpen(false)}
			/>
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
	fullscreen: { backgroundColor: COLORS.black },
	hidden: { display: 'none' },
	scrollContent: {
		paddingBottom: 40,
	},
	tabs: {
		flexDirection: 'row',
		gap: 4,
		marginHorizontal: 16,
		marginTop: 20,
		padding: 4,
		borderRadius: 14,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	tab: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 6,
		height: 40,
		borderRadius: 10,
	},
	tabActive: {
		backgroundColor: COLORS.accent,
	},
	tabText: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '700',
	},
	tabTextActive: {
		color: COLORS.white,
	},
	tabBadge: {
		minWidth: 21,
		height: 20,
		borderRadius: 10,
		paddingHorizontal: 5,
		backgroundColor: COLORS.surfaceRaised,
		alignItems: 'center',
		justifyContent: 'center',
	},
	tabBadgeActive: {
		backgroundColor: 'rgba(255,255,255,0.22)',
	},
	tabBadgeText: {
		color: COLORS.mutedLight,
		fontSize: 10.5,
		fontWeight: '700',
	},
	tabBadgeTextActive: {
		color: COLORS.white,
	},
	viewModeRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10,
		marginHorizontal: 16,
		marginTop: 12,
	},
	viewModeLabel: {
		color: COLORS.muted,
		fontSize: 10.5,
		fontWeight: '800',
		letterSpacing: 0.7,
		textTransform: 'uppercase',
	},
	viewModeGroup: {
		flexDirection: 'row',
		gap: 3,
		padding: 3,
		borderRadius: 10,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	viewModeButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		height: 30,
		paddingHorizontal: 10,
		borderRadius: 7,
	},
	viewModeButtonActive: {
		backgroundColor: COLORS.accent,
	},
	viewModeText: {
		color: COLORS.textSecondary,
		fontSize: 11.5,
		fontWeight: '700',
	},
	viewModeTextActive: {
		color: COLORS.white,
	},
	devCard: {
		marginHorizontal: 16,
		marginTop: 10,
		padding: 10,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	devTitle: {
		color: COLORS.muted,
		fontSize: 10,
		fontWeight: '800',
		letterSpacing: 0.6,
		textTransform: 'uppercase',
		marginBottom: 4,
	},
	devText: {
		color: COLORS.textSecondary,
		fontSize: 10.5,
		lineHeight: 15,
	},
	noContent: {
		alignItems: 'center',
		gap: 6,
		marginHorizontal: 16,
		marginTop: 20,
		paddingHorizontal: 22,
		paddingVertical: 28,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	noContentTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '700',
	},
	noContentText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		textAlign: 'center',
	},
});
