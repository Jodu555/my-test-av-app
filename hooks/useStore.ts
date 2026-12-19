import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { apiRequest, getErrorMessage } from '@/lib/api';
import { chooseWatchableEntity, seriesFromOverview } from '@/lib/media';
import {
	explicitSeasonPickerLayout,
	loadSeasonPickerOverlay,
	mergeSettingsWithOverlay,
	normalizeSettings,
	saveSeasonPickerOverlay,
} from '@/lib/settings';
import {
	emitSocketEvent,
	getActiveSocket,
	getPendingSettings,
	getSocketUniqueID,
	isSocketConnected,
	queueSettingsUpdate,
	type SocketStatus,
} from '@/lib/socketClient';
import { Role } from '@/types';
import type {
	Account,
	AdminAccount,
	AdminOverview,
	CalendarEntry,
	CarouselResponseItem,
	DetailedEpisode,
	DetailedMovie,
	DetailedSeason,
	DetailedSeriesOverview,
	FranchiseDataExtended,
	FrontendPlaylist,
	HealthResponse,
	FrontendSeries,
	JobRecord,
	Motd,
	ParsedUpdateEntry,
	SeasonPickerLayout,
	SeasonProgress,
	SeriesEditInput,
	SettingsObject,
	TodoItem,
	WatchHistory,
	WatchHistoryWithDetails,
	WatchableEntity,
} from '@/types';

export interface ActionResult {
	ok: boolean;
	error?: string;
	playlistUUID?: string;
}

export interface WatchOverviewOptions {
	episodeUUID?: string | null;
	seasonUUID?: string | null;
}

const TOKEN_KEY = 'authToken';
const ONBOARDING_SKIP_KEY = 'onboardingSkipUntil';
const SERIES_TTL_MS = 15 * 60 * 1000;

let seriesPromise: Promise<void> | null = null;
let playlistsPromise: Promise<void> | null = null;
let franchisesPromise: Promise<void> | null = null;
let recommendationsPromise: Promise<void> | null = null;
let overviewRequestCounter = 0;
let historyRequestCounter = 0;
const seasonRequests = new Map<string, Promise<DetailedSeason | null>>();
const restFallbackTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingRestTimes = new Map<string, number>();

function clearSessionRequests() {
	overviewRequestCounter += 1;
	historyRequestCounter += 1;
	seasonRequests.clear();
	for (const timer of restFallbackTimers.values()) clearTimeout(timer);
	restFallbackTimers.clear();
	pendingRestTimes.clear();
	seriesPromise = null;
	playlistsPromise = null;
	franchisesPromise = null;
	recommendationsPromise = null;
}

function createContentState() {
	return {
		// Index / series
		series: [] as FrontendSeries[],
		seriesByUUID: {} as Record<string, FrontendSeries>,
		seriesLoading: false,
		seriesError: '',
		lastSeriesFetched: 0,

		// Watch overview / lazy seasons
		activeSeriesUUID: null as string | null,
		detailedSerie: null as DetailedSeriesOverview | null,
		detailedSeasons: [] as DetailedSeason[],
		detailedMovies: [] as DetailedMovie[],
		selectedEntity: null as DetailedEpisode | DetailedMovie | null,
		selectedWatchableEntity: null as WatchableEntity | null,
		watchOverviewLoading: false,
		watchOverviewError: '',
		seasonLoading: {} as Record<string, boolean>,
		seasonErrors: {} as Record<string, string>,

		// Watch history / progress
		watchHistory: [] as WatchHistory[],
		watchHistoryLoading: false,
		watchHistoryError: '',
		seasonProgress: {} as Record<string, SeasonProgress>,
		seasonProgressLoading: false,

		// Full watch history
		allHistory: [] as WatchHistoryWithDetails[],
		allHistoryLoading: false,
		allHistoryError: '',

		// Playlists
		playlists: [] as FrontendPlaylist[],
		playlistsLoading: false,
		playlistsError: '',
		playlistsLoaded: false,

		// Franchises
		franchises: [] as FranchiseDataExtended[],
		franchisesLoading: false,
		franchisesError: '',
		franchisesLoaded: false,

		// Recommendations
		recommendations: [] as CarouselResponseItem[],
		recommendationsLoading: false,
		recommendationsError: '',
		recommendationsLoaded: false,

		// Watch extras / updates / related
		seriesUpdates: [] as ParsedUpdateEntry[],
		seriesUpdatesLoading: false,
		seriesUpdatesError: '',
		relatedSeriesUUIDs: [] as string[],
		relatedSeriesLoading: false,

		// Global health / MOTD / socket
		health: null as HealthResponse | null,
		healthReachable: true,
		motd: null as Motd | null,
		serverVersion: '',
		socketStatus: 'idle' as SocketStatus,
		socketError: '',
		socketUUID: '',
		socketID: '',
		updateAvailable: false,
		globalNotice: '',
		reloadNonce: 0,
		searchModalOpen: false,
		fullscreenRoute: null as string | null,

		// Staff data
		jobs: [] as JobRecord[],
		jobsLoading: false,
		jobsError: '',
		todos: [] as TodoItem[],
		todosLoading: false,
		todosError: '',
		calendarEntries: [] as CalendarEntry[],
		calendarLoading: false,
		calendarError: '',
		adminOverview: null as AdminOverview | null,
		adminAccounts: [] as AdminAccount[],
		adminSubsystems: [] as unknown[],
		adminMovingItems: [] as unknown[],
	};
}

function businessError(data: unknown): string | null {
	if (data && typeof data === 'object' && 'message' in data) {
		const message = (data as { message?: unknown }).message;
		if (typeof message === 'string' && /not found|invalid|failed|error|no episodes/i.test(message)) {
			return message;
		}
	}
	return null;
}

interface StoreState extends ReturnType<typeof createContentState> {
	// Auth
	authReady: boolean;
	authToken: string;
	user: Account | null;
	authLoading: boolean;
	authError: string;
	seasonPickerOverlay: SeasonPickerLayout | null;
	onboardingSkipUntil: number;
	registerEnabled: boolean | null;
	registerEnabledError: string;

	initAuth: () => Promise<void>;
	login: (username: string, password: string) => Promise<ActionResult>;
	register: (username: string, password: string, registrationToken: string) => Promise<ActionResult>;
	logout: () => Promise<void>;
	fetchAuthInfo: (overrideToken?: string) => Promise<Account | null>;
	setUserSettings: (settings: unknown) => void;
	toggleDeveloperMode: () => void;
	applyRemoteSettings: (settings: unknown) => void;
	checkRegisterEnabled: () => Promise<boolean | null>;
	onboardingStepOne: (email: string) => Promise<ActionResult>;
	onboardingStepTwo: (email: string, verificationCode: string) => Promise<ActionResult>;
	skipOnboarding: () => Promise<void>;

	// Series
	fetchSeries: (force?: boolean) => Promise<void>;
	applySeriesReload: (series: FrontendSeries[]) => void;

	// Global health / socket / updates
	fetchHealth: () => Promise<void>;
	setSocketStatus: (status: StoreState['socketStatus'], error?: string) => void;
	markUpdateAvailable: () => void;
	dismissUpdateNotice: () => void;
	setGlobalNotice: (message: string) => void;
	openSearch: () => void;
	closeSearch: () => void;
	triggerReload: () => void;
	applyWatchListUpdate: (history: WatchHistory[]) => void;
	applyFranchisesUpdate: (franchises: FranchiseDataExtended[]) => void;
	appendRecommendations: (items: unknown) => void;
	fetchSeriesUpdates: (seriesUUID: string) => Promise<void>;
	clearSeriesUpdates: () => void;
	loadRelated: (seriesUUID: string, count?: number) => Promise<void>;
	updateSeriesInfo: (seriesUUID: string, input: SeriesEditInput) => Promise<ActionResult>;

	// Staff data
	fetchJobs: () => Promise<void>;
	runJob: (jobPath: string) => Promise<ActionResult>;
	deleteJob: (jobUUID: string) => Promise<ActionResult>;
	upsertJob: (job: JobRecord) => void;
	fetchTodos: () => Promise<void>;
	saveTodos: (todos: TodoItem[]) => Promise<ActionResult>;
	applyTodosUpdate: (todos: TodoItem[]) => void;
	fetchCalendar: () => Promise<void>;
	setAdminOverview: (overview: AdminOverview) => void;
	setAdminAccounts: (accounts: AdminAccount[]) => void;
	setAdminSubsystems: (subsystems: unknown[]) => void;
	setAdminMovingItems: (items: unknown[]) => void;

	// Overview / seasons / selection
	loadWatchOverview: (seriesUUID: string, options?: WatchOverviewOptions) => Promise<boolean>;
	ensureSeasonLoaded: (seriesUUID: string, seasonUUID: string) => Promise<DetailedSeason | null>;
	selectEntity: (entityUUID: string | null, language?: string | null) => void;
	setLanguage: (language: string) => void;

	// History / progress
	loadWatchHistory: (seriesUUID: string) => Promise<void>;
	loadSeasonProgress: (seriesUUID: string) => Promise<void>;
	updateWatchTime: (watchableUUID: string, time: number) => Promise<void>;
	markSeasonWatched: (seasonUUID: string, watched: boolean) => Promise<ActionResult>;
	markMovieWatched: (movieUUID: string, watched: boolean) => Promise<ActionResult>;
	fetchAllHistory: () => Promise<void>;

	// Playlists
	fetchPlaylists: (force?: boolean) => Promise<void>;
	createPlaylist: (name: string, description?: string) => Promise<ActionResult>;
	updatePlaylist: (uuid: string, name: string, description?: string) => Promise<ActionResult>;
	deletePlaylist: (uuid: string) => Promise<ActionResult>;
	addToPlaylist: (playlistUUID: string, seriesUUID: string) => Promise<ActionResult>;
	removeFromPlaylist: (playlistUUID: string, seriesUUID: string) => Promise<ActionResult>;

	// Franchises
	fetchFranchises: (force?: boolean) => Promise<void>;
	loadFranchise: (slug: string) => Promise<FranchiseDataExtended | null>;

	// Recommendations
	fetchRecommendations: (force?: boolean) => Promise<void>;
}

export function userRequiresOnboarding(user: Account | null, skipUntil: number): boolean {
	if (!user) return false;
	const email = (user.email || '').toLowerCase();
	return email.endsWith('@nil.com') && Date.now() > skipUntil;
}

const useStore = create<StoreState>()((set, get) => ({
	...createContentState(),

	// ─────────────────────────────────────────────────────────────────────
	// Auth
	// ─────────────────────────────────────────────────────────────────────
	authReady: false,
	authToken: '',
	user: null,
	authLoading: false,
	authError: '',
	onboardingSkipUntil: 0,
	registerEnabled: null,
	registerEnabledError: '',

	seasonPickerOverlay: null,

	initAuth: async () => {
		if (get().authReady) return;
		try {
			const entries = await AsyncStorage.multiGet([TOKEN_KEY, ONBOARDING_SKIP_KEY]);
			const token = entries[0]?.[1] || '';
			const skipUntil = Number(entries[1]?.[1] || '0') || 0;
			set({ onboardingSkipUntil: skipUntil });

			if (token) {
				set({ authToken: token });
				const user = await get().fetchAuthInfo(token);
				if (!user && get().authToken === token) set({ authToken: '', user: null });
			}
		} catch (error) {
			console.warn('Failed to restore session', error);
		} finally {
			set({ authReady: true });
		}
	},

	fetchAuthInfo: async (overrideToken?: string) => {
		const token = overrideToken ?? get().authToken;
		if (!token) return null;
		const previousSettings = get().user?.settings;
		try {
			const user = await apiRequest<Account>('/auth/info', { token });
			if (get().authToken !== token) return null;
			if (!user || !user.UUID) return null;
			const overlay = get().user?.UUID === user.UUID
				? get().seasonPickerOverlay : await loadSeasonPickerOverlay(user.UUID);
			if (get().authToken !== token) return null;
			const currentSettings = get().user?.settings;
			const normalizedUser: Account = {
				...user,
				settings: getPendingSettings() ?? (currentSettings && previousSettings !== currentSettings
					? currentSettings : mergeSettingsWithOverlay(user.settings, overlay)),
			};
			const previousRole = get().user?.role ?? 0;
			set({
				user: normalizedUser,
				seasonPickerOverlay: overlay,
				...(previousRole >= Role.Admin && user.role < Role.Admin
					? { calendarEntries: [], calendarLoading: false, calendarError: '' } : {}),
				...(previousRole >= Role.Mod && user.role < Role.Mod ? {
					adminAccounts: [], adminMovingItems: [], adminOverview: null, adminSubsystems: [],
					jobs: [], jobsLoading: false, jobsError: '',
				} : {}),
			});
			return normalizedUser;
		} catch (error) {
			if (error instanceof Error && 'status' in error) {
				const status = (error as { status?: number }).status;
				if ((status === 401 || status === 403) && get().authToken === token) {
					clearSessionRequests();
					set({ ...createContentState(), authToken: '', user: null, seasonPickerOverlay: null, onboardingSkipUntil: 0 });
					await AsyncStorage.multiRemove([TOKEN_KEY, ONBOARDING_SKIP_KEY]).catch(() => undefined);
				}
			}
			return null;
		}
	},

	setUserSettings: (settings) => {
		const explicit = explicitSeasonPickerLayout(settings);
		const account = get().user?.UUID;
		if (explicit && account) {
			set({ seasonPickerOverlay: explicit });
			void saveSeasonPickerOverlay(account, explicit);
		}
		const overlay = explicit ?? get().seasonPickerOverlay;
		set((state) =>
			state.user
				? {
						user: {
							...state.user,
							settings: mergeSettingsWithOverlay(settings, overlay),
						},
					}
				: {},
		);
	},

	toggleDeveloperMode: () => {
		const { user, setUserSettings } = get();
		if (!user || user.role < Role.Mod) return;
		const { settings } = user;
		const next = {
			...settings,
			developerMode: { ...settings.developerMode, value: !settings.developerMode.value },
		};
		setUserSettings(next);
		queueSettingsUpdate(next, false);
	},

	applyRemoteSettings: (settings) => {
		get().setUserSettings(settings);
	},

	login: async (username, password) => {
		set({ authLoading: true, authError: '' });
		try {
			const data = await apiRequest<{ token?: string }>('/auth/login', {
				method: 'POST',
				body: { username: username.trim(), password },
			});
			if (!data?.token) throw new Error('The server did not return a login token.');
			await AsyncStorage.setItem(TOKEN_KEY, data.token);
			set({ authToken: data.token });
			const user = await get().fetchAuthInfo(data.token);
			if (!user) {
				await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined);
				set({ authToken: '', user: null });
				throw new Error('Could not load your account information.');
			}
			set({ authLoading: false, authError: '' });
			return { ok: true };
		} catch (error) {
			const message = getErrorMessage(error, 'Login failed.');
			set({ authLoading: false, authError: message });
			return { ok: false, error: message };
		}
	},

	register: async (username, password, registrationToken) => {
		set({ authLoading: true, authError: '' });
		try {
			const data = await apiRequest<{ token?: string }>('/auth/register', {
				method: 'POST',
				body: {
					username: username.trim(),
					password,
					token: registrationToken.trim(),
				},
			});
			if (!data?.token) throw new Error('The server did not return a registration token.');
			await AsyncStorage.setItem(TOKEN_KEY, data.token);
			set({ authToken: data.token });
			const user = await get().fetchAuthInfo(data.token);
			if (!user) {
				await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined);
				set({ authToken: '', user: null });
				throw new Error('Account was created, but account information could not be loaded.');
			}
			set({ authLoading: false, authError: '' });
			return { ok: true };
		} catch (error) {
			const message = getErrorMessage(error, 'Registration failed.');
			set({ authLoading: false, authError: message });
			return { ok: false, error: message };
		}
	},

	logout: async () => {
		const token = get().authToken;
		set({ authLoading: true });
		try {
			if (token) await apiRequest('/auth/logout', { token });
		} catch {
			// Local logout still succeeds if the server is unreachable.
		}
		await AsyncStorage.multiRemove([TOKEN_KEY, ONBOARDING_SKIP_KEY]).catch(() => undefined);
		clearSessionRequests();
		set({
			...createContentState(),
			authReady: true,
			authToken: '',
			user: null,
			authLoading: false,
			authError: '',
			onboardingSkipUntil: 0,
			seasonPickerOverlay: null,
			registerEnabled: null,
			registerEnabledError: '',
		});
	},

	checkRegisterEnabled: async () => {
		set({ registerEnabledError: '' });
		try {
			const data = await apiRequest<{ enabled?: boolean }>('/auth/registerEnabled');
			const enabled = Boolean(data?.enabled);
			set({ registerEnabled: enabled, registerEnabledError: '' });
			return enabled;
		} catch (error) {
			set({
				registerEnabledError: getErrorMessage(
					error,
					'Could not check registration availability.',
				),
			});
			return null;
		}
	},

	onboardingStepOne: async (email) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			await apiRequest('/auth/onboarding/stepOne', {
				method: 'POST',
				body: { email: email.trim() },
				token,
			});
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not start email verification.') };
		}
	},

	onboardingStepTwo: async (email, verificationCode) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			await apiRequest('/auth/onboarding/stepTwo', {
				method: 'POST',
				body: { email: email.trim(), verificationCode: verificationCode.trim() },
				token,
			});
			if (get().authToken !== token) return { ok: true };
			const fresh = await get().fetchAuthInfo();
			if (get().authToken !== token) return { ok: true };
			const current = get().user;
			const trimmedEmail = email.trim();
			if (!fresh && current) {
				// Keep the user moving even if reloading /auth/info failed transiently.
				set({
					user: {
						...current,
						email: trimmedEmail,
						status: current.status === 'trial' ? 'active' : current.status,
					},
				});
			} else if (fresh && fresh.email.toLowerCase().endsWith('@nil.com')) {
				// Some server caches may still return the unverified placeholder once.
				set({
					user: {
						...fresh,
						email: trimmedEmail,
						status: fresh.status === 'trial' ? 'active' : fresh.status,
					},
				});
			}
			await AsyncStorage.removeItem(ONBOARDING_SKIP_KEY).catch(() => undefined);
			set({ onboardingSkipUntil: 0 });
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Verification failed.') };
		}
	},

	skipOnboarding: async () => {
		const until = Date.now() + 24 * 60 * 60 * 1000;
		set({ onboardingSkipUntil: until });
		await AsyncStorage.setItem(ONBOARDING_SKIP_KEY, String(until)).catch(() => undefined);
	},

	// ─────────────────────────────────────────────────────────────────────
	// Series index
	// ─────────────────────────────────────────────────────────────────────
	fetchSeries: async (force = false) => {
		const state = get();
		const token = state.authToken;
		if (!token) return;
		if (!force && state.series.length > 0 && Date.now() - state.lastSeriesFetched < SERIES_TTL_MS) {
			return;
		}
		if (seriesPromise) return seriesPromise;

		seriesPromise = (async () => {
			set({ seriesLoading: true, seriesError: '' });
			try {
				const data = await apiRequest<FrontendSeries[]>('/index', { token });
				if (get().authToken !== token) return;
				const list = Array.isArray(data) ? data : [];
				const map: Record<string, FrontendSeries> = {};
				for (const series of list) map[series.UUID] = series;
				set({
					series: list,
					seriesByUUID: map,
					lastSeriesFetched: Date.now(),
					seriesLoading: false,
					seriesError: '',
				});
			} catch (error) {
				if (get().authToken !== token) return;
				set({
					seriesLoading: false,
					seriesError: getErrorMessage(error, 'Could not load the series index.'),
				});
			} finally {
				if (get().authToken === token) seriesPromise = null;
			}
		})();

		return seriesPromise;
	},

	applySeriesReload: (incoming) => {
		const list = Array.isArray(incoming) ? incoming : [];
		const map: Record<string, FrontendSeries> = {};
		for (const series of list) map[series.UUID] = series;
		set({
			series: list,
			seriesByUUID: map,
			lastSeriesFetched: Date.now(),
			seriesLoading: false,
			seriesError: '',
		});
	},

	// ─────────────────────────────────────────────────────────────────────
	// Global health / socket / updates
	// ─────────────────────────────────────────────────────────────────────
	fetchHealth: async () => {
		try {
			const data = await apiRequest<HealthResponse>('/health', {
				token: get().authToken || undefined,
				timeoutMs: 10000,
			});
			const rawMotd = data?.motd;
			const motd: Motd = {
				show: Boolean(rawMotd?.show),
				type:
					rawMotd?.type === 'warning' || rawMotd?.type === 'error'
						? rawMotd.type
						: 'info',
				message: typeof rawMotd?.message === 'string' ? rawMotd.message : '',
			};
			set({
				health: data,
				healthReachable: true,
				motd,
				serverVersion: typeof data?.version === 'string' ? data.version : '',
			});
		} catch {
			set({
				healthReachable: false,
				motd: {
					show: true,
					type: 'error',
					message: 'Failed to reach server.',
				},
			});
		}
	},

	setSocketStatus: (socketStatus, socketError = '') => {
		const socket = socketStatus === 'idle' ? null : getActiveSocket();
		set({
			socketStatus,
			socketError,
			// CineFinn's handshake ID survives reconnects; Socket.IO assigns a new ID per connection.
			socketUUID: socket ? getSocketUniqueID() : '',
			socketID: socketStatus === 'connected' ? socket?.id ?? '' : '',
		});
	},

	markUpdateAvailable: () => set({ updateAvailable: true }),
	dismissUpdateNotice: () => set({ updateAvailable: false }),
	setGlobalNotice: (globalNotice) => set({ globalNotice }),
	openSearch: () => set({ searchModalOpen: true }),
	closeSearch: () => set({ searchModalOpen: false }),
	triggerReload: () => {
		set((state) => ({
			reloadNonce: state.reloadNonce + 1,
			updateAvailable: false,
			globalNotice: 'App data refreshed from the server.',
		}));
		const state = get();
		void state.fetchSeries(true);
		void state.fetchRecommendations(true);
		void state.fetchPlaylists(true);
		void state.fetchFranchises(true);
		void state.fetchHealth();
		void state.fetchAuthInfo();
	},

	applyWatchListUpdate: (history) => {
		const list = Array.isArray(history) ? history : [];
		const state = get();
		const activeSeries = state.activeSeriesUUID;
		const nextWatchHistory = activeSeries
			? list.filter((entry) => entry.series_UUID === activeSeries)
			: list;
		// A live snapshot supersedes an older, still in-flight history request.
		if (nextWatchHistory.length) historyRequestCounter += 1;
		const merged = new Map(nextWatchHistory.map((entry) => [entry.watchable_UUID, entry]));
		for (const local of state.watchHistory) {
			if (pendingRestTimes.has(local.watchable_UUID)) {
				const serverEntry = merged.get(local.watchable_UUID);
				if (!serverEntry || serverEntry.watchTime < local.watchTime) {
					merged.set(local.watchable_UUID, local);
				}
			}
		}
		const mergedAll = new Map(state.allHistory.map((entry) => [entry.watchable_UUID, entry]));
		for (const entry of list) {
			const existing = mergedAll.get(entry.watchable_UUID);
			mergedAll.set(
				entry.watchable_UUID,
				existing
					? { ...existing, ...entry, runtime: existing.runtime, season_IDX: existing.season_IDX, episode_IDX: existing.episode_IDX, movie_IDX: existing.movie_IDX }
					: (entry as WatchHistoryWithDetails),
			);
		}
		set({
			// A second device may be watching a different series on this account.
			...(nextWatchHistory.length ? {
				watchHistory: Array.from(merged.values()),
				watchHistoryLoading: false,
				watchHistoryError: '',
			} : {}),
			allHistory: list.length > 0 ? Array.from(mergedAll.values()) : state.allHistory,
		});
	},

	applyFranchisesUpdate: (franchises) => {
		set({
			franchises: Array.isArray(franchises) ? franchises : [],
			franchisesLoading: false,
			franchisesError: '',
			franchisesLoaded: true,
		});
	},

	appendRecommendations: (items) => {
		if (!Array.isArray(items) || items.length === 0) return;
		const incoming = items.filter(
			(item): item is CarouselResponseItem =>
				Boolean(item) &&
				typeof item === 'object' &&
				(item as CarouselResponseItem).type !== undefined,
		);
		if (incoming.length === 0) return;
		set((state) => {
			const byId = new Map(state.recommendations.map((item) => [item.id, item]));
			for (const item of incoming) byId.set(item.id, item);
			return {
				recommendations: Array.from(byId.values())
					.filter(
						(item) =>
							item && (item.type === 'entity' || item.type === 'series') && Array.isArray(item.items),
					)
					.sort((a, b) => a.order - b.order),
				recommendationsLoaded: true,
			};
		});
	},

	fetchSeriesUpdates: async (seriesUUID) => {
		if (!seriesUUID) return;
		set({ seriesUpdatesLoading: true, seriesUpdatesError: '', seriesUpdates: [] });
		try {
			const data = await apiRequest<ParsedUpdateEntry[]>(
				`/index/${encodeURIComponent(seriesUUID)}/checkForUpdates`,
				{ token: get().authToken, timeoutMs: 120000 },
			);
			if (get().activeSeriesUUID !== seriesUUID) return;
			set({
				seriesUpdates: Array.isArray(data) ? data.filter((item) => !item.parsed?.movie) : [],
				seriesUpdatesLoading: false,
				seriesUpdatesError: '',
			});
		} catch (error) {
			if (get().activeSeriesUUID !== seriesUUID) return;
			set({
				seriesUpdatesLoading: false,
				seriesUpdates: [],
				seriesUpdatesError: getErrorMessage(error, 'Could not check for missing episodes.'),
			});
		}
	},

	clearSeriesUpdates: () => {
		set({ seriesUpdates: [], seriesUpdatesError: '', seriesUpdatesLoading: false });
	},

	loadRelated: async (seriesUUID, count = 5) => {
		if (!seriesUUID) return;
		set({ relatedSeriesLoading: true });
		try {
			const data = await apiRequest<string[]>(
				`/index/${encodeURIComponent(seriesUUID)}/related`,
				{ token: get().authToken, query: { count } },
			);
			if (get().activeSeriesUUID !== seriesUUID) return;
			set({
				relatedSeriesUUIDs: Array.isArray(data)
					? data.filter((uuid): uuid is string => typeof uuid === 'string')
					: [],
				relatedSeriesLoading: false,
			});
		} catch {
			if (get().activeSeriesUUID === seriesUUID) {
				set({ relatedSeriesUUIDs: [], relatedSeriesLoading: false });
			}
		}
	},

	updateSeriesInfo: async (seriesUUID, input) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			await apiRequest(`/index/${encodeURIComponent(seriesUUID)}`, {
				method: 'PATCH',
				body: input,
				token,
			});
			const state = get();
			const current = state.detailedSerie?.UUID === seriesUUID ? state.detailedSerie : null;
			if (current) {
				const updated = {
					...current,
					...(input.title !== undefined ? { title: input.title } : {}),
					...(input.tags !== undefined ? { tags: input.tags } : {}),
					...(input.refs !== undefined ? { refs: input.refs } : {}),
					infos: { ...current.infos, ...(input.infos ?? {}) },
				};
				const frontend = seriesFromOverview(updated);
				set((s) => ({
					detailedSerie: updated,
					seriesByUUID: { ...s.seriesByUUID, [seriesUUID]: frontend },
					series: s.series.some((item) => item.UUID === seriesUUID)
						? s.series.map((item) => (item.UUID === seriesUUID ? frontend : item))
						: [...s.series, frontend],
				}));
			}
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not update this series.') };
		}
	},

	// ─────────────────────────────────────────────────────────────────────
	// Staff data
	// ─────────────────────────────────────────────────────────────────────
	fetchJobs: async () => {
		const token = get().authToken;
		const permitted = () => get().authToken === token && (get().user?.role ?? 0) >= Role.Mod;
		if (!token || !permitted()) return;
		set({ jobsLoading: true, jobsError: '' });
		try {
			const data = await apiRequest<JobRecord[]>('/managment/jobs/info', { token });
			if (!permitted()) return;
			set({
				jobs: Array.isArray(data) ? data : [],
				jobsLoading: false,
				jobsError: '',
			});
		} catch (error) {
			if (!permitted()) return;
			set({
				jobsLoading: false,
				jobsError: getErrorMessage(error, 'Could not load jobs.'),
			});
		}
	},

	upsertJob: (job) => {
		if (!job?.UUID || (get().user?.role ?? 0) < Role.Mod) return;
		set((state) => {
			const exists = state.jobs.some((item) => item.UUID === job.UUID);
			return {
				jobs: exists
					? state.jobs.map((item) => (item.UUID === job.UUID ? { ...item, ...job } : item))
					: [...state.jobs, job],
			};
		});
	},

	runJob: async (jobPath) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			await apiRequest(`/managment/job/${jobPath}`, { token, timeoutMs: 120000 });
			if (get().authToken !== token) return { ok: false, error: 'Session changed.' };
			await get().fetchJobs();
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not start this job.') };
		}
	},

	deleteJob: async (jobUUID) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			await apiRequest(`/managment/jobs/delete/${encodeURIComponent(jobUUID)}`, {
				method: 'DELETE',
				token,
			});
			if (get().authToken !== token) return { ok: false, error: 'Session changed.' };
			set((state) => ({
				jobs: state.jobs.filter((job) => job.UUID !== jobUUID),
			}));
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not delete this job.') };
		}
	},

	fetchTodos: async () => {
		const token = get().authToken;
		if (!token) return;
		set({ todosLoading: true, todosError: '' });
		try {
			const data = await apiRequest<TodoItem[]>('/todo', { token });
			if (get().authToken !== token) return;
			set({
				todos: Array.isArray(data) ? data : [],
				todosLoading: false,
				todosError: '',
			});
		} catch (error) {
			if (get().authToken !== token) return;
			set({
				todosLoading: false,
				todosError: getErrorMessage(error, 'Could not load the todo list.'),
			});
		}
	},

	saveTodos: async (todos) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			const data = await apiRequest<TodoItem[]>('/todo', {
				method: 'POST',
				body: todos,
				token,
				timeoutMs: 120000,
			});
			if (get().authToken !== token) return { ok: false, error: 'Session changed.' };
			if (Array.isArray(data)) {
				set({ todos: data, todosError: '' });
			}
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not save the todo list.') };
		}
	},

	applyTodosUpdate: (todos) => {
		set({ todos: Array.isArray(todos) ? todos : [], todosLoading: false, todosError: '' });
	},

	fetchCalendar: async () => {
		const token = get().authToken;
		const permitted = () => get().authToken === token && (get().user?.role ?? 0) >= Role.Admin;
		if (!token || !permitted()) return;
		set({ calendarLoading: true, calendarError: '' });
		try {
			const data = await apiRequest<CalendarEntry[]>('/calendar', {
				token,
				timeoutMs: 60000,
			});
			if (!permitted()) return;
			set({
				calendarEntries: Array.isArray(data) ? data : [],
				calendarLoading: false,
				calendarError: '',
			});
		} catch (error) {
			if (!permitted()) return;
			set({
				calendarLoading: false,
				calendarEntries: [],
				calendarError: getErrorMessage(error, 'Could not load the calendar.'),
			});
		}
	},

	setAdminOverview: (adminOverview) => set({ adminOverview }),
	setAdminAccounts: (adminAccounts) =>
		set({ adminAccounts: Array.isArray(adminAccounts) ? adminAccounts : [] }),
	setAdminSubsystems: (adminSubsystems) =>
		set({ adminSubsystems: Array.isArray(adminSubsystems) ? adminSubsystems : [] }),
	setAdminMovingItems: (adminMovingItems) =>
		set({ adminMovingItems: Array.isArray(adminMovingItems) ? adminMovingItems : [] }),

	// ─────────────────────────────────────────────────────────────────────
	// Watch overview (v2 lazy loading)
	// ─────────────────────────────────────────────────────────────────────
	loadWatchOverview: async (seriesUUID, options = {}) => {
		const requestId = ++overviewRequestCounter;
		const previous = get();
		const seriesChanged = previous.activeSeriesUUID !== seriesUUID;

		set({
			activeSeriesUUID: seriesUUID,
			watchOverviewLoading: true,
			watchOverviewError: '',
			...(seriesChanged
				? {
						detailedSerie: null,
						detailedSeasons: [],
						detailedMovies: [],
						selectedEntity: null,
						selectedWatchableEntity: null,
						seasonLoading: {},
						seasonErrors: {},
						watchHistory: [],
						seasonProgress: {},
					}
				: {}),
		});

		const token = get().authToken;
		try {
			const data = await apiRequest<DetailedSeriesOverview>(`/index/${seriesUUID}/watch`, {
				query: {
					episode: options.episodeUUID || undefined,
					season: options.seasonUUID || undefined,
				},
				token,
			});
			if (get().authToken !== token) return false;
			if (requestId !== overviewRequestCounter) return false;
			if (!data || data.UUID !== seriesUUID) throw new Error('Series not found.');

			const seasons = (Array.isArray(data.seasons) ? [...data.seasons] : []).sort(
				(a, b) => a.season_IDX - b.season_IDX,
			);
			const detailedSeasons = (Array.isArray(data.detailedSeasons) ? data.detailedSeasons : [])
				.map((season) => ({
					...season,
					episodes: (Array.isArray(season.episodes) ? [...season.episodes] : []).sort(
						(a, b) => a.episode_IDX - b.episode_IDX,
					),
				}))
				.sort((a, b) => a.season_IDX - b.season_IDX);
			const movies = (Array.isArray(data.movies) ? [...data.movies] : []).sort(
				(a, b) => a.movie_IDX - b.movie_IDX,
			);

			const frontend = seriesFromOverview({ ...data, seasons, movies });
			const current = get();
			const seriesList = current.series.some((item) => item.UUID === seriesUUID)
				? current.series.map((item) => (item.UUID === seriesUUID ? frontend : item))
				: [...current.series, frontend];

			set({
				detailedSerie: { ...data, seasons, detailedSeasons, movies },
				detailedSeasons,
				detailedMovies: movies,
				seriesByUUID: { ...current.seriesByUUID, [seriesUUID]: frontend },
				series: seriesList,
				watchOverviewLoading: false,
				watchOverviewError: '',
			});
			return true;
		} catch (error) {
			if (get().authToken !== token || requestId !== overviewRequestCounter) return false;
			set({
				watchOverviewLoading: false,
				watchOverviewError: getErrorMessage(error, 'Could not load this title.'),
			});
			return false;
		}
	},

	ensureSeasonLoaded: (seriesUUID, seasonUUID) => {
		const state = get();
		if (state.activeSeriesUUID !== seriesUUID) return Promise.resolve(null);

		const existing = state.detailedSeasons.find((season) => season.UUID === seasonUUID);
		if (existing) return Promise.resolve(existing);

		const key = `${seriesUUID}:${seasonUUID}`;
		const pending = seasonRequests.get(key);
		if (pending) return pending;
		const token = get().authToken;

		set((current) => ({
			seasonLoading: { ...current.seasonLoading, [seasonUUID]: true },
			seasonErrors: { ...current.seasonErrors, [seasonUUID]: '' },
		}));

		let request!: Promise<DetailedSeason | null>;
		request = (async (): Promise<DetailedSeason | null> => {
			try {
				const data = await apiRequest<DetailedSeason>(
					`/index/${seriesUUID}/seasons/${seasonUUID}`,
					{ token },
				);
				if (get().authToken !== token || get().activeSeriesUUID !== seriesUUID) return null;
				if (data?.UUID !== seasonUUID || !Array.isArray(data.episodes)) {
					throw new Error('The server did not return the requested season.');
				}
				const season: DetailedSeason = {
					...data,
					episodes: [...data.episodes].sort(
						(a, b) => a.episode_IDX - b.episode_IDX,
					),
				};
				set((current) => ({
					detailedSeasons: [
						...current.detailedSeasons.filter((item) => item.UUID !== season.UUID),
						season,
					].sort((a, b) => a.season_IDX - b.season_IDX),
					seasonLoading: { ...current.seasonLoading, [seasonUUID]: false },
					seasonErrors: { ...current.seasonErrors, [seasonUUID]: '' },
				}));
				return season;
			} catch (error) {
				if (get().authToken === token && get().activeSeriesUUID === seriesUUID) {
					set((current) => ({
						seasonLoading: { ...current.seasonLoading, [seasonUUID]: false },
						seasonErrors: {
							...current.seasonErrors,
							[seasonUUID]: getErrorMessage(error, 'Could not load this season.'),
						},
					}));
				}
				return null;
			} finally {
				if (seasonRequests.get(key) === request) seasonRequests.delete(key);
			}
		})();

		seasonRequests.set(key, request);
		return request;
	},

	selectEntity: (entityUUID, language) => {
		const state = get();
		let entity: DetailedEpisode | DetailedMovie | null = null;

		if (entityUUID) {
			if (entityUUID.startsWith('MO-')) {
				entity = state.detailedMovies.find((movie) => movie.UUID === entityUUID) ?? null;
			} else {
				for (const season of state.detailedSeasons) {
					const episode = season.episodes.find((item) => item.UUID === entityUUID);
					if (episode) {
						entity = episode;
						break;
					}
				}
			}
		}

		if (!entity) {
			set({ selectedEntity: null, selectedWatchableEntity: null });
			return;
		}

		const watchable = chooseWatchableEntity(entity, {
			previousLanguage: state.selectedWatchableEntity?.lang ?? null,
			requestedLanguage: language ?? null,
			preferredLanguage: state.user?.settings?.preferredLanguage?.value ?? null,
		});

		set({ selectedEntity: entity, selectedWatchableEntity: watchable });
	},

	setLanguage: (language) => {
		const state = get();
		const entity = state.selectedEntity;
		if (!entity) return;
		const watchable = entity.watchableEntitys.find((item) => item.lang === language);
		if (watchable) set({ selectedWatchableEntity: watchable });
	},

	// ─────────────────────────────────────────────────────────────────────
	// Watch history / progress
	// ─────────────────────────────────────────────────────────────────────
	loadWatchHistory: async (seriesUUID) => {
		const token = get().authToken;
		const request = ++historyRequestCounter;
		const current = () => request === historyRequestCounter && get().authToken === token &&
			get().activeSeriesUUID === seriesUUID;
		set({ watchHistoryLoading: true, watchHistoryError: '' });
		try {
			const data = await apiRequest<WatchHistory[]>(`/watch/info/${seriesUUID}`, {
				token,
			});
			if (!current()) return;
			set({
				watchHistory: Array.isArray(data) ? data : [],
				watchHistoryLoading: false,
				watchHistoryError: '',
			});
		} catch (error) {
			if (!current()) return;
			set({
				watchHistoryLoading: false,
				watchHistoryError: getErrorMessage(error, 'Could not load watch progress.'),
			});
		}
	},

	loadSeasonProgress: async (seriesUUID) => {
		const token = get().authToken;
		set({ seasonProgressLoading: true });
		try {
			const data = await apiRequest<SeasonProgress[]>(`/watch/seriesProgress/${seriesUUID}`, {
				token,
			});
			if (get().authToken !== token || get().activeSeriesUUID !== seriesUUID) return;
			const map: Record<string, SeasonProgress> = {};
			for (const progress of Array.isArray(data) ? data : []) {
				map[progress.season_UUID] = progress;
			}
			set({ seasonProgress: map, seasonProgressLoading: false });
		} catch {
			if (get().authToken === token && get().activeSeriesUUID === seriesUUID) {
				set({ seasonProgressLoading: false });
			}
		}
	},

	updateWatchTime: async (watchableUUID, rawTime) => {
		const state = get();
		const token = state.authToken;
		if (!token || !watchableUUID || !Number.isFinite(rawTime)) return;
		const time = Math.min(1_000_000, Math.floor(rawTime));
		if (time <= 0) return;

		const existingIndex = state.watchHistory.findIndex((item) => item.watchable_UUID === watchableUUID);
		const existing = existingIndex >= 0 ? state.watchHistory[existingIndex] : undefined;
		if (existing && existing.watchTime >= time) return;

		const updated: WatchHistory = existing
			? { ...existing, watchTime: time, updated_at: Date.now() }
			: {
					UUID: `local-${watchableUUID}`,
					account_UUID: state.user?.UUID ?? '',
					series_UUID: state.activeSeriesUUID ?? '',
					watchable_UUID: watchableUUID,
					watchTime: time,
					updated_at: Date.now(),
				};

		set({
			watchHistory:
				existingIndex >= 0
					? state.watchHistory.map((item, index) => (index === existingIndex ? updated : item))
					: [...state.watchHistory, updated],
		});

		pendingRestTimes.set(watchableUUID, time);
		const existingTimer = restFallbackTimers.get(watchableUUID);
		if (existingTimer) clearTimeout(existingTimer);

		if (emitSocketEvent('updateTime', { watchableUUID, time })) {
			// The server debounces socket updates for ~2s. If the socket drops before
			// that window closes, fall back to the REST endpoint with the latest time.
			const timer = setTimeout(async () => {
				restFallbackTimers.delete(watchableUUID);
				const pendingTime = pendingRestTimes.get(watchableUUID);
				pendingRestTimes.delete(watchableUUID);
				if (!pendingTime || isSocketConnected() || get().authToken !== token) return;
				try {
					await apiRequest(
						`/watch/updateTime/${encodeURIComponent(watchableUUID)}/${pendingTime}`,
						{ method: 'POST', token },
					);
				} catch {
					// Keep the optimistic value; the next history fetch reconciles it.
				}
			}, 2400);
			restFallbackTimers.set(watchableUUID, timer);
			return;
		}

		pendingRestTimes.delete(watchableUUID);
		try {
			await apiRequest(`/watch/updateTime/${encodeURIComponent(watchableUUID)}/${time}`, {
				method: 'POST',
				token,
			});
		} catch {
			// Keep the optimistic value; the next history fetch reconciles it.
		}
	},

	markSeasonWatched: async (seasonUUID, watched) => {
		const token = get().authToken;
		const seriesUUID = get().activeSeriesUUID;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			const data = await apiRequest<unknown>(
				`/watch/markSeason/${encodeURIComponent(seasonUUID)}/${watched ? 'true' : 'false'}`,
				{ method: 'POST', token },
			);
			if (get().authToken !== token) return { ok: true };
			const error = businessError(data);
			if (error) return { ok: false, error };
			if (seriesUUID && get().activeSeriesUUID === seriesUUID) {
				await Promise.all([
					get().loadWatchHistory(seriesUUID),
					get().loadSeasonProgress(seriesUUID),
				]);
			}
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not update this season.') };
		}
	},

	markMovieWatched: async (movieUUID, watched) => {
		const token = get().authToken;
		const seriesUUID = get().activeSeriesUUID;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			const data = await apiRequest<unknown>(
				`/watch/markMovie/${encodeURIComponent(movieUUID)}/${watched ? 'true' : 'false'}`,
				{ method: 'POST', token },
			);
			if (get().authToken !== token) return { ok: true };
			const error = businessError(data);
			if (error) return { ok: false, error };
			if (seriesUUID && get().activeSeriesUUID === seriesUUID) {
				await get().loadWatchHistory(seriesUUID);
			}
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not update this movie.') };
		}
	},

	fetchAllHistory: async () => {
		const token = get().authToken;
		if (!token) return;
		set({ allHistoryLoading: true, allHistoryError: '' });
		try {
			const data = await apiRequest<WatchHistoryWithDetails[]>('/watch/history', {
				token,
			});
			if (get().authToken !== token) return;
			set({
				allHistory: Array.isArray(data) ? data : [],
				allHistoryLoading: false,
				allHistoryError: '',
			});
		} catch (error) {
			if (get().authToken !== token) return;
			set({
				allHistoryLoading: false,
				allHistoryError: getErrorMessage(error, 'Could not load watch history.'),
			});
		}
	},

	// ─────────────────────────────────────────────────────────────────────
	// Playlists
	// ─────────────────────────────────────────────────────────────────────
	fetchPlaylists: async (force = false) => {
		const state = get();
		const token = state.authToken;
		if (!token) return;
		if (!force && state.playlistsLoaded) return;
		if (playlistsPromise) return playlistsPromise;

		playlistsPromise = (async () => {
			set({ playlistsLoading: true, playlistsError: '' });
			try {
				const data = await apiRequest<FrontendPlaylist[]>('/playlists', { token });
				if (get().authToken !== token) return;
				set({
					playlists: Array.isArray(data) ? data : [],
					playlistsLoading: false,
					playlistsError: '',
					playlistsLoaded: true,
				});
			} catch (error) {
				if (get().authToken !== token) return;
				set({
					playlistsLoading: false,
					playlistsError: getErrorMessage(error, 'Could not load playlists.'),
				});
			} finally {
				if (get().authToken === token) playlistsPromise = null;
			}
		})();

		return playlistsPromise;
	},

	createPlaylist: async (name, description) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			const data = await apiRequest<{ playlistUUID?: string; message?: string }>('/playlists', {
				method: 'POST',
				body: { name: name.trim(), description: description?.trim() || undefined },
				token,
			});
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			if (!data?.playlistUUID) {
				return { ok: false, error: data?.message || 'The playlist was not created.' };
			}
			await get().fetchPlaylists(true);
			return { ok: true, playlistUUID: data.playlistUUID };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not create playlist.') };
		}
	},

	updatePlaylist: async (uuid, name, description) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			const data = await apiRequest<{ message?: string }>(`/playlists/${encodeURIComponent(uuid)}`, {
				method: 'PUT',
				body: { name: name.trim(), description: description?.trim() || undefined },
				token,
			});
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			const error = businessError(data);
			if (error) return { ok: false, error };
			set((state) => ({
				playlists: state.playlists.map((playlist) =>
					playlist.UUID === uuid
						? { ...playlist, name: name.trim(), description: description?.trim() || '' }
						: playlist,
				),
			}));
			await get().fetchPlaylists(true);
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not update playlist.') };
		}
	},

	deletePlaylist: async (uuid) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		try {
			const data = await apiRequest<{ message?: string }>(`/playlists/${encodeURIComponent(uuid)}`, {
				method: 'DELETE',
				token,
			});
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			const error = businessError(data);
			if (error) return { ok: false, error };
			set((state) => ({
				playlists: state.playlists.filter((playlist) => playlist.UUID !== uuid),
			}));
			await get().fetchPlaylists(true);
			return { ok: true };
		} catch (error) {
			return { ok: false, error: getErrorMessage(error, 'Could not delete playlist.') };
		}
	},

	addToPlaylist: async (playlistUUID, seriesUUID) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		const before = get().playlists.find((playlist) => playlist.UUID === playlistUUID);
		if (before?.items.includes(seriesUUID)) return { ok: true };

		set((state) => ({
			playlists: state.playlists.map((playlist) =>
				playlist.UUID === playlistUUID
					? { ...playlist, items: [...playlist.items, seriesUUID] }
					: playlist,
			),
		}));
		try {
			const data = await apiRequest<{ message?: string }>(
				`/playlists/${encodeURIComponent(playlistUUID)}/${encodeURIComponent(seriesUUID)}`,
				{ method: 'PUT', token },
			);
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			const error = businessError(data);
			if (error) {
				set((state) => ({
					playlists: state.playlists.map((playlist) =>
						playlist.UUID === playlistUUID
							? { ...playlist, items: playlist.items.filter((item) => item !== seriesUUID) }
							: playlist,
					),
				}));
				return { ok: false, error };
			}
			await get().fetchPlaylists(true);
			return { ok: true };
		} catch (error) {
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			set((state) => ({
				playlists: state.playlists.map((playlist) =>
					playlist.UUID === playlistUUID
						? { ...playlist, items: playlist.items.filter((item) => item !== seriesUUID) }
						: playlist,
				),
			}));
			return { ok: false, error: getErrorMessage(error, 'Could not add to playlist.') };
		}
	},

	removeFromPlaylist: async (playlistUUID, seriesUUID) => {
		const token = get().authToken;
		if (!token) return { ok: false, error: 'You are not signed in.' };
		const before = get().playlists.find((playlist) => playlist.UUID === playlistUUID);
		if (before && !before.items.includes(seriesUUID)) return { ok: true };

		set((state) => ({
			playlists: state.playlists.map((playlist) =>
				playlist.UUID === playlistUUID
					? { ...playlist, items: playlist.items.filter((item) => item !== seriesUUID) }
					: playlist,
			),
		}));
		try {
			const data = await apiRequest<{ message?: string }>(
				`/playlists/${encodeURIComponent(playlistUUID)}/${encodeURIComponent(seriesUUID)}`,
				{ method: 'DELETE', token },
			);
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			const error = businessError(data);
			if (error) {
				set((state) => ({
					playlists: state.playlists.map((playlist) =>
						playlist.UUID === playlistUUID
							? { ...playlist, items: [...playlist.items, seriesUUID] }
							: playlist,
					),
				}));
				return { ok: false, error };
			}
			await get().fetchPlaylists(true);
			return { ok: true };
		} catch (error) {
			if (get().authToken !== token) {
				return { ok: false, error: 'Your session has changed. Please sign in again.' };
			}
			set((state) => ({
				playlists: state.playlists.map((playlist) =>
					playlist.UUID === playlistUUID
						? { ...playlist, items: [...playlist.items, seriesUUID] }
						: playlist,
				),
			}));
			return { ok: false, error: getErrorMessage(error, 'Could not remove from playlist.') };
		}
	},

	// ─────────────────────────────────────────────────────────────────────
	// Franchises
	// ─────────────────────────────────────────────────────────────────────
	fetchFranchises: async (force = false) => {
		const state = get();
		const token = state.authToken;
		if (!token) return;
		if (!force && state.franchisesLoaded) return;
		if (franchisesPromise) return franchisesPromise;

		franchisesPromise = (async () => {
			set({ franchisesLoading: true, franchisesError: '' });
			try {
				const data = await apiRequest<FranchiseDataExtended[]>('/franchise', {
					token,
				});
				if (get().authToken !== token) return;
				set({
					franchises: Array.isArray(data) ? data : [],
					franchisesLoading: false,
					franchisesError: '',
					franchisesLoaded: true,
				});
			} catch (error) {
				if (get().authToken !== token) return;
				set({
					franchisesLoading: false,
					franchisesError: getErrorMessage(error, 'Could not load franchises.'),
				});
			} finally {
				if (get().authToken === token) franchisesPromise = null;
			}
		})();

		return franchisesPromise;
	},

	loadFranchise: async (slug) => {
		const token = get().authToken;
		if (!token) return null;
		const lower = slug.trim().toLowerCase();
		let found = get().franchises.find((item) => item.id.toLowerCase() === lower);
		if (found) return found;

		if (!get().franchisesLoaded) await get().fetchFranchises();
		if (get().authToken !== token) return null;
		found = get().franchises.find((item) => item.id.toLowerCase() === lower);
		if (found) return found;

		const data = await apiRequest<FranchiseDataExtended>(
			`/franchise/${encodeURIComponent(lower)}`,
			{ token },
		);
		if (get().authToken !== token) return null;
		if (!data || !data.id) return null;
		set((state) => ({
			franchises: state.franchises.some((item) => item.id === data.id)
				? state.franchises.map((item) => (item.id === data.id ? data : item))
				: [...state.franchises, data],
		}));
		return data;
	},

	// ─────────────────────────────────────────────────────────────────────
	// Recommendations
	// ─────────────────────────────────────────────────────────────────────
	fetchRecommendations: async (force = false) => {
		const state = get();
		const token = state.authToken;
		if (!token) return;
		if (!force && state.recommendationsLoaded) return;
		if (recommendationsPromise) return recommendationsPromise;

		recommendationsPromise = (async () => {
			const socketID = isSocketConnected() ? getSocketUniqueID() : undefined;
			const previous = new Set(get().recommendations);
			set({ recommendationsLoading: true, recommendationsError: '' });
			try {
				const data = await apiRequest<CarouselResponseItem[]>('/recommendations', {
					token,
					socketID,
					timeoutMs: 60000,
				});
				if (get().authToken !== token) return;
				const list = (Array.isArray(data) ? data : [])
					.filter(
						(item) =>
							item &&
							(item.type === 'entity' || item.type === 'series') &&
							Array.isArray(item.items),
					)
					.sort((a, b) => a.order - b.order);
				// A streamed row may arrive before the HTTP response.
				const rows = new Map(list.map((row) => [row.id, row]));
				for (const row of get().recommendations) {
					if (!previous.has(row)) rows.set(row.id, row);
				}
				set({
					recommendations: [...rows.values()].sort((a, b) => a.order - b.order),
					recommendationsLoading: false,
					recommendationsError: '',
					recommendationsLoaded: true,
				});
			} catch (error) {
				if (get().authToken !== token) return;
				set({
					recommendationsLoading: false,
					recommendationsError: getErrorMessage(error, 'Could not load recommendations.'),
				});
			} finally {
				if (get().authToken === token) recommendationsPromise = null;
			}
		})();

		return recommendationsPromise;
	},
}));

export default useStore;
