import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Langs, SeasonPickerLayout, SettingsObject } from '@/types';

export const LANGUAGE_OPTIONS: readonly Langs[] = [
	'GerDub',
	'GerSub',
	'EngDub',
	'EngSub',
	'JapDub',
	'EngSubK',
	'GerSubK',
	'GerSubC',
	'EngSubC',
];

export const SEASON_PICKER_LAYOUTS: readonly SeasonPickerLayout[] = [
	'dropdown',
	'pills',
	'timeline',
	'cards',
];

export const SEASON_PICKER_STORAGE_KEY = 'cinefinn.seasonPicker.overlay';

/**
 * Mirrors `defaultSettings` from
 * `CineFinn/apps/CineFinnServer/src/utils/settings.ts`.
 *
 * The server has a `resetSettings` event in its shared type map, but the v2
 * server implementation does not register a handler for it. Resetting therefore
 * writes these defaults through `updateSettings` (while still emitting
 * `resetSettings` for forward compatibility).
 */
export const DEFAULT_SETTINGS: SettingsObject = {
	preferredLanguage: {
		title: 'Preferred language',
		type: 'select',
		value: 'GerDub',
		options: [...LANGUAGE_OPTIONS],
	},
	showVideoTitleContainer: {
		title: 'Show video title container',
		type: 'checkbox',
		value: true,
	},
	showLatestWatchButton: {
		title: 'Show latest watch button',
		type: 'checkbox',
		value: true,
	},
	developerMode: {
		title: 'Show developer info',
		type: 'checkbox',
		value: false,
	},
	autoSkip: {
		title: 'Auto-skip to next episode',
		type: 'checkbox',
		value: true,
	},
	skipSegments: {
		title: 'Skip segments',
		type: 'checkbox',
		value: false,
	},
	enableBetaFeatures: {
		title: 'Enable beta features',
		type: 'checkbox',
		value: false,
	},
	volume: {
		type: 'hide',
		value: 1,
	},
	seasonPicker: {
		type: 'hide',
		value: 'timeline',
		options: SEASON_PICKER_LAYOUTS,
	},
};

type BooleanSettingKey =
	| 'showVideoTitleContainer'
	| 'showLatestWatchButton'
	| 'developerMode'
	| 'autoSkip'
	| 'skipSegments'
	| 'enableBetaFeatures';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readEntry(raw: Record<string, unknown>, key: string): Record<string, unknown> {
	return isRecord(raw[key]) ? (raw[key] as Record<string, unknown>) : {};
}

function readTitle(raw: Record<string, unknown>, key: keyof SettingsObject): string | undefined {
	const entry = isRecord(raw[key]) ? (raw[key] as { title?: unknown }) : undefined;
	return typeof entry?.title === 'string' && entry.title.trim().length > 0
		? entry.title
		: undefined;
}

function readBoolean(
	raw: Record<string, unknown>,
	key: BooleanSettingKey,
	fallback: boolean,
): boolean {
	const value = readEntry(raw, key).value;
	return typeof value === 'boolean' ? value : fallback;
}

/**
 * Normalizes partial, stale, or untrusted settings payloads (including
 * `settingsUpdate` socket broadcasts, which forward the raw sender payload)
 * into a complete `SettingsObject`.
 */
export function normalizeSettings(input?: unknown): SettingsObject {
	const raw = isRecord(input) ? input : {};
	const defaults = DEFAULT_SETTINGS;

	const preferred = readEntry(raw, 'preferredLanguage');
	const rawLanguageOptions = Array.isArray(preferred.options)
		? preferred.options.filter(
				(option): option is string =>
					typeof option === 'string' && option.trim().length > 0,
			)
		: [];
	const languageOptions =
		rawLanguageOptions.length > 0 ? Array.from(new Set(rawLanguageOptions)) : [...LANGUAGE_OPTIONS];
	const rawLanguage = typeof preferred.value === 'string' ? preferred.value : '';
	const preferredLanguage = languageOptions.includes(rawLanguage)
		? rawLanguage
		: languageOptions.includes(defaults.preferredLanguage.value)
			? defaults.preferredLanguage.value
			: (languageOptions[0] ?? defaults.preferredLanguage.value);

	const seasonPicker = readEntry(raw, 'seasonPicker');
	const rawSeasonOptions = Array.isArray(seasonPicker.options)
		? seasonPicker.options.filter(
				(option): option is SeasonPickerLayout =>
					typeof option === 'string' &&
					(SEASON_PICKER_LAYOUTS as readonly string[]).includes(option),
			)
		: [];
	const combinedSeasonOptions = Array.from(
		new Set<SeasonPickerLayout>([...SEASON_PICKER_LAYOUTS, ...rawSeasonOptions]),
	);
	const seasonOptions = SEASON_PICKER_LAYOUTS.filter((option) =>
		combinedSeasonOptions.includes(option),
	);
	const rawLayout = typeof seasonPicker.value === 'string' ? seasonPicker.value : '';
	const seasonLayout = isSeasonPickerLayout(rawLayout)
		? rawLayout
		: defaults.seasonPicker.value;

	const rawVolume = readEntry(raw, 'volume').value;
	const volume =
		typeof rawVolume === 'number' && Number.isFinite(rawVolume)
			? Math.max(0, Math.min(1, rawVolume))
			: defaults.volume.value;

	return {
		preferredLanguage: {
			...defaults.preferredLanguage,
			...(readTitle(raw, 'preferredLanguage')
				? { title: readTitle(raw, 'preferredLanguage')! }
				: {}),
			type: 'select',
			value: preferredLanguage,
			options: languageOptions,
		},
		showVideoTitleContainer: {
			...defaults.showVideoTitleContainer,
			...(readTitle(raw, 'showVideoTitleContainer')
				? { title: readTitle(raw, 'showVideoTitleContainer')! }
				: {}),
			type: 'checkbox',
			value: readBoolean(raw, 'showVideoTitleContainer', defaults.showVideoTitleContainer.value),
		},
		showLatestWatchButton: {
			...defaults.showLatestWatchButton,
			...(readTitle(raw, 'showLatestWatchButton')
				? { title: readTitle(raw, 'showLatestWatchButton')! }
				: {}),
			type: 'checkbox',
			value: readBoolean(raw, 'showLatestWatchButton', defaults.showLatestWatchButton.value),
		},
		developerMode: {
			...defaults.developerMode,
			...(readTitle(raw, 'developerMode')
				? { title: readTitle(raw, 'developerMode')! }
				: {}),
			type: 'checkbox',
			value: readBoolean(raw, 'developerMode', defaults.developerMode.value),
		},
		autoSkip: {
			...defaults.autoSkip,
			...(readTitle(raw, 'autoSkip') ? { title: readTitle(raw, 'autoSkip')! } : {}),
			type: 'checkbox',
			value: readBoolean(raw, 'autoSkip', defaults.autoSkip.value),
		},
		skipSegments: {
			...defaults.skipSegments,
			...(readTitle(raw, 'skipSegments') ? { title: readTitle(raw, 'skipSegments')! } : {}),
			type: 'checkbox',
			value: readBoolean(raw, 'skipSegments', defaults.skipSegments.value),
		},
		enableBetaFeatures: {
			...defaults.enableBetaFeatures,
			...(readTitle(raw, 'enableBetaFeatures')
				? { title: readTitle(raw, 'enableBetaFeatures')! }
				: {}),
			type: 'checkbox',
			value: readBoolean(raw, 'enableBetaFeatures', defaults.enableBetaFeatures.value),
		},
		volume: {
			type: 'hide',
			value: volume,
		},
		seasonPicker: {
			type: 'hide',
			value: seasonLayout,
			options: seasonOptions,
		},
	};
}

/**
 * Returns the season picker layout if the incoming payload explicitly carries
 * one. The v2 server strips unknown settings keys, so this distinguishes a real
 * remote preference from a payload that simply omitted the key.
 */
export function explicitSeasonPickerLayout(input: unknown): SeasonPickerLayout | null {
	if (!isRecord(input)) return null;
	const picker = input.seasonPicker;
	if (!isRecord(picker)) return null;
	const value = picker.value;
	return isSeasonPickerLayout(value) ? value : null;
}

/**
 * The server-side settings model may omit newer keys such as `seasonPicker`.
 * Keep a local overlay so the selected layout survives `/auth/info` refreshes
 * and remote settings broadcasts that do not mention the picker.
 */
export function mergeSettingsWithOverlay(
	input: unknown,
	overlay: SeasonPickerLayout | null,
): SettingsObject {
	const normalized = normalizeSettings(input);
	const explicit = explicitSeasonPickerLayout(input);
	const layout = explicit ?? overlay;
	if (!layout || !SEASON_PICKER_LAYOUTS.includes(layout)) return normalized;
	return {
		...normalized,
		seasonPicker: {
			...normalized.seasonPicker,
			value: layout,
			options: [...SEASON_PICKER_LAYOUTS],
		},
	};
}

export async function loadSeasonPickerOverlay(account: string): Promise<SeasonPickerLayout | null> {
	try {
		const value = await AsyncStorage.getItem(`${SEASON_PICKER_STORAGE_KEY}:${account}`);
		return isSeasonPickerLayout(value) ? value : null;
	} catch {
		return null;
	}
}

export async function saveSeasonPickerOverlay(account: string, layout: SeasonPickerLayout): Promise<void> {
	try {
		await AsyncStorage.setItem(`${SEASON_PICKER_STORAGE_KEY}:${account}`, layout);
	} catch {
		// The in-memory overlay still applies for this session.
	}
}

export function cloneDefaultSettings(): SettingsObject {
	return normalizeSettings(DEFAULT_SETTINGS);
}

export function isSeasonPickerLayout(value: unknown): value is SeasonPickerLayout {
	return (
		typeof value === 'string' &&
		(SEASON_PICKER_LAYOUTS as readonly string[]).includes(value)
	);
}
