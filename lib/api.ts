import { API_URL } from '@/constants/config';

export class ApiError extends Error {
	status: number;
	data: unknown;

	constructor(message: string, status: number, data?: unknown) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.data = data;
	}
}

export type QueryValue = string | number | boolean | undefined | null;

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
	const base = path.startsWith('http')
		? path
		: `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;

	if (!query) return base;

	const parts = Object.entries(query)
		.filter(([, value]) => value !== undefined && value !== null && value !== '')
		.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);

	return parts.length > 0 ? `${base}?${parts.join('&')}` : base;
}

function findMessage(value: unknown, depth = 0): string | undefined {
	if (depth > 4 || value == null) return undefined;
	if (typeof value === 'string') {
		const trimmed = value.trim();
		return trimmed.length > 0 ? trimmed : undefined;
	}
	if (typeof value === 'number' || typeof value === 'boolean') return undefined;
	if (Array.isArray(value)) {
		for (const item of value) {
			const message = findMessage(item, depth + 1);
			if (message) return message;
		}
		return undefined;
	}
	if (typeof value === 'object') {
		const record = value as Record<string, unknown>;
		for (const key of ['message', 'error', 'errors', 'issues', 'detail', 'title']) {
			if (record[key] !== undefined) {
				const message = findMessage(record[key], depth + 1);
				if (message) return message;
			}
		}
	}
	return undefined;
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
	if (error instanceof ApiError) return error.message || fallback;
	if (error instanceof Error) return error.message || fallback;
	if (typeof error === 'string' && error.trim().length > 0) return error;
	const message = findMessage(error);
	return message || fallback;
}

export interface RequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	body?: unknown;
	token?: string | null;
	socketID?: string;
	query?: Record<string, QueryValue>;
	timeoutMs?: number;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
	const {
		method = 'GET',
		body,
		token,
		query,
		timeoutMs = 30000,
	} = options;

	const headers: Record<string, string> = {
		Accept: 'application/json',
	};
	if (body !== undefined) {
		headers['Content-Type'] = 'application/json';
	}
	if (token) {
		headers['auth-token'] = token;
	}
	if (options.socketID) headers.socketID = options.socketID;

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	let response: Response;
	try {
		response = await fetch(buildUrl(path, query), {
			method,
			headers,
			body: body !== undefined ? JSON.stringify(body) : undefined,
			signal: controller.signal,
		});
	} catch (error) {
		if (error instanceof Error && error.name === 'AbortError') {
			throw new Error('The request timed out. Please check your connection and try again.');
		}
		throw error;
	} finally {
		clearTimeout(timer);
	}

	const text = await response.text();
	let data: unknown;
	if (text.length > 0) {
		try {
			data = JSON.parse(text);
		} catch {
			data = text;
		}
	}

	if (!response.ok) {
		const message =
			findMessage(data) ||
			(typeof data === 'string' && data.trim().length > 0 ? data.trim() : '') ||
			`Request failed (${response.status})`;
		throw new ApiError(message, response.status, data);
	}

	return data as T;
}
