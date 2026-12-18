/**
 * Client-side copies of the CineFinn Server v2 models.
 * Source of truth: CineFinn/packages/Types/src/models/*.
 */

export interface Timestamped {
	created_at: number;
	updated_at: number;
}

export type Langs =
	| 'GerDub'
	| 'GerSub'
	| 'EngDub'
	| 'EngSub'
	| 'JapDub'
	| 'EngSubK'
	| 'GerSubK'
	| 'GerSubC'
	| 'EngSubC';

export type SeriesRefs = Record<'aniworld' | 'zoro' | 'sto' | string, string>;

export interface SeriesInfos {
	image?: boolean;
	imageURL?: string;
	infos?: string;
	title?: string;
	startDate?: string;
	endDate?: string;
	description?: string;
	disabled?: boolean;
}

export interface Series {
	UUID: string;
	tags: string[];
	title: string;
	infos: SeriesInfos;
	refs: SeriesRefs;
}

export interface Season {
	UUID: string;
	serie_UUID: string;
	season_IDX: number;
	episodes: number;
}

export interface Episode {
	UUID: string;
	serie_UUID: string;
	season_UUID: string;
	season_IDX: number;
	episode_IDX: number;
}

export interface Movie {
	UUID: string;
	primaryName: string;
	serie_UUID: string;
	movie_IDX: number;
}

/** ExtendedVideo compares these offsets to playback time in seconds. */
export interface VideoSegment {
	type: 'intro' | 'outro';
	startms: number;
	endms: number;
}

export interface WatchableEntity {
	UUID: string;
	serie_UUID: string;
	watchable_UUID: string;
	lang: Langs;
	subID: string;
	/** Stripped from index responses. */
	filePath?: string;
	runtime: number;
	/** Optional: v2 does not currently populate chapter metadata. */
	segments?: VideoSegment[];
}

export interface DetailedEpisode extends Episode {
	watchableEntitys: WatchableEntity[];
}

export interface DetailedMovie extends Movie {
	watchableEntitys: WatchableEntity[];
}

export interface DetailedSeason extends Omit<Season & Timestamped, 'episodes'> {
	episodes: DetailedEpisode[];
}

export interface FrontendSeries extends Series, Timestamped {
	seasons: Season[];
	movies: Movie[];
}

export interface DetailedSeries extends Series, Timestamped {
	seasons: DetailedSeason[];
	movies: DetailedMovie[];
}

/**
 * Lazy watch-page payload returned by GET /index/:UUID/watch.
 * `seasons` holds metadata for every season while `detailedSeasons` only
 * contains the eagerly loaded seasons (first two + requested ones).
 */
export interface DetailedSeriesOverview extends Series, Timestamped {
	seasons: Season[];
	detailedSeasons: DetailedSeason[];
	movies: DetailedMovie[];
}

export interface WatchHistory {
	UUID: string;
	account_UUID: string;
	series_UUID: string;
	watchable_UUID: string;
	watchTime: number;
	created_at?: number;
	updated_at?: number;
}

export interface WatchHistoryWithDetails extends WatchHistory {
	runtime: number;
	season_IDX: number;
	episode_IDX: number;
	movie_IDX: number;
}

export interface SeasonProgress {
	season_UUID: string;
	season_IDX: number;
	watchedEpisodes: number;
	totalEpisodes: number;
	percent: number;
}

export enum Role {
	User = 1,
	Mod = 2,
	Admin = 3,
}

export type SeasonPickerLayout = 'dropdown' | 'pills' | 'timeline' | 'cards';

export interface SettingsObject {
	preferredLanguage: {
		title: string;
		value: string;
		type: 'select';
		options: string[];
	};
	showVideoTitleContainer: {
		title: string;
		type: 'checkbox';
		value: boolean;
	};
	showLatestWatchButton: {
		title: string;
		type: 'checkbox';
		value: boolean;
	};
	developerMode: {
		title: string;
		type: 'checkbox';
		value: boolean;
	};
	autoSkip: {
		title: string;
		type: 'checkbox';
		value: boolean;
	};
	skipSegments: {
		title: string;
		type: 'checkbox';
		value: boolean;
	};
	enableBetaFeatures: {
		title: string;
		type: 'checkbox';
		value: boolean;
	};
	volume: {
		type: 'hide';
		value: number;
	};
	seasonPicker: {
		type: 'hide';
		value: SeasonPickerLayout;
		options: readonly SeasonPickerLayout[];
	};
}

export interface Account {
	UUID: string;
	username: string;
	password?: string;
	email: string;
	role: Role | number;
	settings: SettingsObject;
	emailVerifyCode: string;
	activityDetails: {
		lastHandshake: string;
		lastLogin: string;
	};
	status: 'active' | 'suspended' | 'deleted' | 'trial';
}

export interface PlaylistSettings {
	sendEmailOnUpdate: boolean;
}

export interface Playlist {
	UUID: string;
	account_UUID: string;
	name: string;
	description: string;
	items: string[];
	settings: PlaylistSettings;
}

export type FrontendPlaylist = Playlist & Timestamped;

export interface FranchiseContentMovie {
	type: 'movie';
	id: string;
	poster: string;
	year: number;
	description: string;
}

export interface FranchiseContentSeries {
	type: 'series';
	id: string;
}

export interface FranchiseContentMovieExtended extends FranchiseContentMovie {
	item: Movie & Timestamped;
	watchableEntities: (WatchableEntity & Timestamped)[];
}

export type FranchiseContent = FranchiseContentMovie | FranchiseContentSeries;
export type FranchiseContentExtended = FranchiseContentMovieExtended | FranchiseContentSeries;

export interface SubFranchise {
	id: string;
	name: string;
	description: string;
	logo: string;
	content: FranchiseContent[];
}

export interface SubFranchiseExtended extends Omit<SubFranchise, 'content'> {
	content: FranchiseContentExtended[];
}

export interface FranchiseData {
	id: string;
	name: string;
	description: string;
	backgroundImage: string;
	logo: string;
	subFranchises: SubFranchise[];
	mainContent: FranchiseContent[];
}

export interface FranchiseDataExtended
	extends Omit<FranchiseData, 'mainContent' | 'subFranchises'> {
	mainContent: FranchiseContentExtended[];
	subFranchises: SubFranchiseExtended[];
	totalContent: number;
}

export interface AdditionalCarouselMeta {
	showNewRibbon?: boolean;
	showWatchableCount?: boolean;
	wrapAround?: boolean;
	autoplay?: number;
	randomize?: boolean;
	stream?: boolean;
}

export interface CarouselMeta {
	order: number;
	id: string;
	title: string;
	icon: string[];
	description: string;
	userspecific: boolean;
	returnItemsCount: number;
	additionalMeta?: AdditionalCarouselMeta;
}

export interface AdditionalEntityData {
	imageFile: string;
	season: number;
	episode: number;
}

export interface CarouselEntityItem {
	watchTime: number;
	entity: WatchableEntity & Timestamped & { additional: AdditionalEntityData };
}

export interface CarouselSeriesItem {
	UUID: string;
	episodeCount: number;
}

export type CarouselResponseItem = CarouselMeta &
	(
		| { type: 'entity'; items: CarouselEntityItem[] }
		| { type: 'series'; items: CarouselSeriesItem[] }
	);

export type MotdType = 'info' | 'warning' | 'error';

export interface Motd {
	show: boolean;
	type: MotdType;
	message: string;
}

export interface HealthResponse {
	status: 'ok' | 'error' | string;
	version?: string;
	motd?: Partial<Motd>;
}

export type JobType =
	| 'crawl'
	| 'generatePreviewImages'
	| 'checkForUpdates-smart'
	| 'checkForUpdates-old'
	| string;

export interface JobRecord extends Timestamped {
	UUID: string;
	type: JobType;
	failed_at?: number;
	finished_at?: number;
	logs?: string[];
	data?: unknown;
	result?: unknown;
	progress?: number;
	state?: string;
	status?: string;
	message?: string;
	output?: unknown;
}

export interface JobRegistryEntry {
	type: JobType;
	name?: string;
	description?: string;
	minimumRole: Role | number;
	running?: boolean;
}

export interface ParsedUpdateEntry {
	outPath?: string;
	file?: string;
	parsed?: {
		movie?: boolean;
		title?: string;
		language?: string;
		season?: number | string;
		episode?: number | string;
		season_IDX?: number | string;
		episode_IDX?: number | string;
	};
}

export interface SeriesEditInput {
	title?: string;
	tags?: string[];
	refs?: Record<string, string>;
	infos?: Partial<SeriesInfos>;
}

export interface CalendarEntry {
	type: 'aniworld' | 'sto' | string;
	ts: number | string;
	date: string;
	title: string;
	slug: string;
	href: string;
	season: string | null;
	episode: string | null;
	filmID: string | null;
	serieID: string;
}

export interface TodoScrapeInfo {
	key?: string;
	message?: string;
	state?: 'loading' | 'success' | 'error' | string;
	scrapedAt?: number;
	data?: unknown;
}

export interface TodoItem {
	ID: string;
	sortOrder: number;
	name: string;
	creator?: string;
	categorie?: string;
	refs: Record<string, string>;
	scrapingInfo?: Record<string, TodoScrapeInfo | undefined>;
}

export interface AdminOverview {
	[key: string]: unknown;
}

export interface AdminAccount extends Timestamped {
	UUID: string;
	username: string;
	email?: string;
	role: Role | number;
	status?: string;
}

export interface CacheInfo {
	name: string;
	keys?: number;
	size?: number;
	[key: string]: unknown;
}
