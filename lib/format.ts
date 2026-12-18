export function pad2(value: number): string {
	return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

/** Formats a time in seconds as 12:34 or 1:02:03. */
export function formatDuration(seconds: number | undefined | null): string {
	if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '0:00';
	const total = Math.floor(seconds);
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const secs = total % 60;
	if (hours > 0) {
		return `${hours}:${pad2(minutes)}:${pad2(secs)}`;
	}
	return `${minutes}:${pad2(secs)}`;
}

/** Formats a runtime in seconds as e.g. "24m" or "2h 5m". */
export function formatRuntime(seconds: number | undefined | null): string {
	if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '—';
	const totalMinutes = Math.round(seconds / 60);
	if (totalMinutes < 60) return `${totalMinutes}m`;
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

function timestampToDate(timestamp: number): Date | null {
	if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
	// Support both seconds and milliseconds timestamps.
	const ms = timestamp < 10_000_000_000 ? timestamp * 1000 : timestamp;
	const date = new Date(ms);
	return Number.isNaN(date.getTime()) ? null : date;
}

export function parseDateValue(value: number | string | undefined | null): Date | null {
	if (value == null) return null;
	if (typeof value === 'number') return timestampToDate(value);

	const trimmed = value.trim();
	if (!trimmed) return null;
	const numeric = Number(trimmed);
	if (Number.isFinite(numeric)) return timestampToDate(numeric);

	// Server activity details store `new Date().toLocaleString('de')`, e.g.
	// "17.12.2026, 12:34:56", which Hermes/JSC cannot parse reliably.
	const localized = trimmed.match(
		/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,\s*|\s+)(\d{1,2}):(\d{2})(?::(\d{2}))?$/,
	);
	if (localized) {
		const day = Number(localized[1]);
		const month = Number(localized[2]);
		const year = Number(localized[3]);
		const hour = Number(localized[4]);
		const minute = Number(localized[5]);
		const second = Number(localized[6] ?? '0');
		const date = new Date(year, month - 1, day, hour, minute, second);
		if (
			date.getFullYear() !== year ||
			date.getMonth() !== month - 1 ||
			date.getDate() !== day ||
			date.getHours() !== hour ||
			date.getMinutes() !== minute ||
			date.getSeconds() !== second
		) {
			return null;
		}
		return date;
	}

	const date = new Date(trimmed);
	return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: number | string | undefined | null): string {
	const date = parseDateValue(value);
	if (!date) return '—';
	return date.toLocaleDateString(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
	});
}

export function formatDateTime(value: number | string | undefined | null): string {
	const date = parseDateValue(value);
	if (!date) return '—';
	return date.toLocaleString(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
	});
}

export function yearFromDate(value: string | undefined | null): string {
	if (!value) return '';
	const match = value.match(/\d{4}/);
	return match ? match[0] : value.slice(0, 4);
}

export function episodeCode(seasonIndex: number, episodeIndex: number): string {
	return `S${pad2(seasonIndex)} E${pad2(episodeIndex)}`;
}

export function formatCount(count: number, singular: string, plural?: string): string {
	return `${count} ${count === 1 ? singular : plural ?? `${singular}s`}`;
}
