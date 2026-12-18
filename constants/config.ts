import Constants from 'expo-constants';

type ExtraConfig = {
	apiUrl?: string;
};

const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

/**
 * The v2 CineFinn API base URL.
 *
 * Override with EXPO_PUBLIC_API_URL (recommended for local development, e.g.
 * `EXPO_PUBLIC_API_URL=http://192.168.1.10:3000`) or with
 * `expo.extra.apiUrl` in app.json.
 */
export const API_URL = (
	process.env.EXPO_PUBLIC_API_URL ||
	extra.apiUrl ||
	'https://v2.cinema-api.jodu555.de'
).replace(/\/+$/, '');
