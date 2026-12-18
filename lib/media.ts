import { API_URL } from '@/constants/config';
import { buildUrl } from '@/lib/api';
import type {
	DetailedEpisode,
	DetailedMovie,
	FrontendSeries,
	Langs,
	SeriesInfos,
	WatchableEntity,
} from '@/types';

export const LANGUAGE_PREFERENCE: Langs[] = ['GerDub', 'EngDub', 'GerSub', 'EngSub'];

export const LANGUAGE_LABELS: Record<Langs, string> = {
	GerDub: 'German Dub',
	GerSub: 'German Sub',
	EngDub: 'English Dub',
	EngSub: 'English Sub',
	JapDub: 'Japanese Dub',
	EngSubK: 'English Sub (K)',
	EngSubC: 'English Sub (C)',
	GerSubK: 'German Sub (K)',
	GerSubC: 'German Sub (C)',
};

export const LANGUAGE_SHORT: Record<Langs, string> = {
	GerDub: 'DE Dub',
	GerSub: 'DE Sub',
	EngDub: 'EN Dub',
	EngSub: 'EN Sub',
	JapDub: 'JP Dub',
	EngSubK: 'EN Sub K',
	EngSubC: 'EN Sub C',
	GerSubK: 'DE Sub K',
	GerSubC: 'DE Sub C',
};

export function languageLabel(lang: string): string {
	return LANGUAGE_LABELS[lang as Langs] ?? lang;
}

export function languageShort(lang: string): string {
	return LANGUAGE_SHORT[lang as Langs] ?? lang;
}

export function withAuthToken(url: string, token?: string | null): string {
	if (!token) return url;
	const separator = url.includes('?') ? '&' : '?';
	return `${url}${separator}auth-token=${encodeURIComponent(token)}`;
}

export function placeholderCover(seed: string): string {
	return `https://picsum.photos/seed/${encodeURIComponent(seed || 'cinefinn')}/400/600`;
}

export function seriesCoverUrl(
	series: { UUID: string; infos?: SeriesInfos },
	token?: string | null,
): string {
	if (series.infos?.image) {
		return withAuthToken(`${API_URL}/images/${series.UUID}/cover.jpg`, token);
	}
	if (series.infos?.imageURL) {
		return series.infos.imageURL;
	}
	return placeholderCover(series.UUID);
}

export function previewImageUrl(
	seriesUUID: string,
	watchableUUID: string,
	watchableEntityUUID: string,
	imageFile: string,
	token?: string | null,
): string {
	if (!imageFile || imageFile === 'null.jpg') return '';
	return withAuthToken(
		`${API_URL}/images/${seriesUUID}/previewImages/${watchableUUID}/${watchableEntityUUID}/${imageFile}`,
		token,
	);
}

/**
 * Default preview frame served for a watchable item (used by `/watch/history`
 * entries, which only carry the series and watchable UUIDs).
 */
export function defaultPreviewImageUrl(
	seriesUUID: string,
	watchableUUID: string,
	token?: string | null,
): string {
	return withAuthToken(
		`${API_URL}/images/${seriesUUID}/previewImages/${watchableUUID}/default.jpg`,
		token,
	);
}

export function moviePosterUrl(
	poster: string | undefined,
	fallbackSeries: { UUID: string; infos?: SeriesInfos } | undefined,
	token?: string | null,
): string {
	if (poster && poster.trim().length > 0) return poster;
	if (fallbackSeries) return seriesCoverUrl(fallbackSeries, token);
	return placeholderCover('movie');
}

export function buildVideoUrl(
	watchableEntity: Pick<WatchableEntity, 'UUID' | 'subID'>,
	token?: string | null,
): string {
	return buildUrl(`/video/${watchableEntity.UUID}`, {
		'auth-token': token ?? undefined,
		subsystem: watchableEntity.subID || undefined,
	});
}

/**
 * Average runtime in seconds. Mirrors the Nuxt client: entries with runtime
 * -1 (unknown) are excluded. Falls back when no runtime is known.
 */
export function averageRuntime(entities: WatchableEntity[] | undefined, fallback = 300): number {
	if (!entities || entities.length === 0) return fallback;
	const known = entities
		.filter((entity) => typeof entity.runtime === 'number' && entity.runtime > 0)
		.map((entity) => entity.runtime);
	if (known.length === 0) return fallback;
	return known.reduce((sum, runtime) => sum + runtime, 0) / known.length;
}

export function entityRuntime(entity: DetailedEpisode | DetailedMovie): number {
	return averageRuntime(entity.watchableEntitys, 300);
}

/**
 * Progress percentage for an entity based on its watchTime and
 * watchableEntitys runtimes. Matches the server's > 90% watched threshold.
 */
export function watchProgressPercent(
	watchTime: number | undefined | null,
	entities: WatchableEntity[] | undefined,
): number {
	if (!watchTime || watchTime <= 0) return 0;
	const known = (entities ?? [])
		.filter((entity) => typeof entity.runtime === 'number' && entity.runtime > 0)
		.map((entity) => entity.runtime);
	if (known.length === 0) {
		return watchTime >= 500 ? 95 : 0;
	}
	const average = known.reduce((sum, runtime) => sum + runtime, 0) / known.length;
	if (average <= 0) return 0;
	return Math.max(0, Math.min(100, (watchTime / average) * 100));
}

export function isWatchedPercent(percent: number): boolean {
	return percent > 90;
}

export function chooseWatchableEntity(
	entity: DetailedEpisode | DetailedMovie | null | undefined,
	options: {
		previousLanguage?: string | null;
		requestedLanguage?: string | null;
		preferredLanguage?: string | null;
	} = {},
): WatchableEntity | null {
	if (!entity || !entity.watchableEntitys || entity.watchableEntitys.length === 0) {
		return null;
	}
	const entities = entity.watchableEntitys;

	if (options.requestedLanguage) {
		const requested = entities.find((we) => we.lang === options.requestedLanguage);
		if (requested) return requested;
	}

	if (options.previousLanguage) {
		const previous = entities.find((we) => we.lang === options.previousLanguage);
		if (previous) return previous;
	}

	if (options.preferredLanguage) {
		const preferred = entities.find((we) => we.lang === options.preferredLanguage);
		if (preferred) return preferred;
	}

	for (const preferred of LANGUAGE_PREFERENCE) {
		const match = entities.find((we) => we.lang === preferred);
		if (match) return match;
	}

	return entities[0] ?? null;
}

export function seriesFromOverview(overview: {
	UUID: string;
	title: string;
	tags: string[];
	infos: SeriesInfos;
	refs: Record<string, string>;
	created_at: number;
	updated_at: number;
	seasons: FrontendSeries['seasons'];
	movies: Array<{ UUID: string; primaryName: string; serie_UUID: string; movie_IDX: number }>;
}): FrontendSeries {
	return {
		UUID: overview.UUID,
		title: overview.title,
		tags: overview.tags,
		infos: overview.infos,
		refs: overview.refs,
		created_at: overview.created_at,
		updated_at: overview.updated_at,
		seasons: overview.seasons,
		movies: overview.movies.map((movie) => ({
			UUID: movie.UUID,
			primaryName: movie.primaryName,
			serie_UUID: movie.serie_UUID,
			movie_IDX: movie.movie_IDX,
		})),
	};
}
