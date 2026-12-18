import { apiRequest, buildUrl } from '@/lib/api';
import { languageShort } from '@/lib/media';
import type { Series, SeriesInfos, TodoItem } from '@/types';

interface ScrapeData {
	informations?: Omit<SeriesInfos, 'image'> & { image?: string };
	seasons?: { langs?: string[] }[][];
}

export function todoMetadata(item: TodoItem) {
	const infos: SeriesInfos = {};
	const languages = new Map<string, number>();
	let total = 0;
	let cover = '';
	for (const source of ['aniworld', 'sto']) {
		const scrape = item.scrapingInfo?.[source];
		if (scrape?.state !== 'success') continue;
		const data = scrape.data as ScrapeData | undefined;
		const fields = data?.informations;
		if (fields) {
			for (const key of ['infos', 'startDate', 'endDate', 'description', 'imageURL'] as const) {
				if (typeof fields[key] === 'string') infos[key] = fields[key];
			}
			if (!cover && typeof fields.image === 'string' && /^https?:\/\//i.test(fields.image)) {
				cover = fields.image;
			}
		}
		if (!Array.isArray(data?.seasons)) continue;
		const episodes = data.seasons.flat();
		total = Math.max(total, episodes.length);
		for (const episode of episodes) {
			if (!Array.isArray(episode?.langs)) continue;
			for (const lang of new Set(episode.langs)) {
				languages.set(lang, (languages.get(lang) ?? 0) + 1);
			}
		}
	}
	const coverage = [...languages].map(([key, count]) =>
		`${languageShort(key)} ${Math.min(100, Math.round(100 * count / total))}%`);
	return { infos, cover, coverage, total };
}

export function todoCoverUrl(cover: string) {
	return buildUrl('/image/rewrite', { url: cover });
}

export async function createSeriesFromTodo(item: TodoItem, token: string) {
	const { infos, cover } = todoMetadata(item);
	const series = await apiRequest<Series>('/index', {
		method: 'POST', token,
		body: { title: item.name.trim(), tags: item.categorie ? [item.categorie] : [], refs: item.refs, infos },
	});
	if (!series?.UUID) throw new Error('No series ID returned. Check the library before retrying.');
	if (cover) {
		try {
			await apiRequest(`/index/${encodeURIComponent(series.UUID)}/cover`, {
				method: 'POST', token, body: { imageUrl: cover },
			});
		} catch {
			return `Created ${series.title} (${series.UUID}). The cover could not be imported.`;
		}
	}
	return `Created ${series.title} (${series.UUID}).`;
}
