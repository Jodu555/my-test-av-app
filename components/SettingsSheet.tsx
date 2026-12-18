import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	Switch,
	Text,
	View,
	useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SeasonPicker } from '@/components/watch/SeasonPicker';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { COLORS, RADIUS } from '@/constants/theme';
import type { SettingsSocketStatus } from '@/hooks/useSettingsSocket';
import { languageLabel } from '@/lib/media';
import {
	LANGUAGE_OPTIONS,
	SEASON_PICKER_LAYOUTS,
	isSeasonPickerLayout,
} from '@/lib/settings';
import type { Season, SeasonPickerLayout, SettingsObject } from '@/types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type SettingsSaveState = 'idle' | 'saving' | 'saved' | 'queued';

interface SettingsSheetProps {
	visible: boolean;
	settings: SettingsObject;
	connectionStatus: SettingsSocketStatus;
	connectionError?: string;
	saveState: SettingsSaveState;
	onChange: (settings: SettingsObject) => void;
	onReset: () => void;
	onRetryConnection: () => void;
	onClose: () => void;
}

type BooleanSettingKey =
	| 'showVideoTitleContainer'
	| 'showLatestWatchButton'
	| 'developerMode'
	| 'autoSkip'
	| 'skipSegments'
	| 'enableBetaFeatures';

const TOGGLE_ROWS: {
	key: BooleanSettingKey;
	label: string;
	description: string;
	icon: IoniconName;
}[] = [
	{
		key: 'autoSkip',
		label: 'Auto-play next episode',
		description: 'Advance automatically when an episode or movie finishes.',
		icon: 'play-skip-forward-outline',
	},
	{
		key: 'showLatestWatchButton',
		label: 'Latest position button',
		description: 'Show the jump-to-latest control when a title has saved progress.',
		icon: 'time-outline',
	},
	{
		key: 'showVideoTitleContainer',
		label: 'Video title overlay',
		description: 'Show title information in compatible CineFinn players.',
		icon: 'text-outline',
	},
	{
		key: 'skipSegments',
		label: 'Skip segments',
		description: 'Use intro and outro skipping where segment data is available.',
		icon: 'cut-outline',
	},
	{
		key: 'developerMode',
		label: 'Developer info',
		description: 'Reveal account and job diagnostics in CineFinn clients.',
		icon: 'code-slash-outline',
	},
	{
		key: 'enableBetaFeatures',
		label: 'Beta features',
		description: 'Opt in to experimental features across CineFinn clients.',
		icon: 'flask-outline',
	},
];

const SEASON_LAYOUT_META: Record<
	SeasonPickerLayout,
	{ label: string; description: string; icon: IoniconName }
> = {
	dropdown: {
		label: 'Dropdown',
		description: 'Compact dropdown menu',
		icon: 'chevron-down',
	},
	pills: {
		label: 'Pills',
		description: 'Horizontal rail',
		icon: 'reorder-three-outline',
	},
	timeline: {
		label: 'Timeline',
		description: 'Progress stepper',
		icon: 'pulse-outline',
	},
	cards: {
		label: 'Cards',
		description: 'Card grid with progress',
		icon: 'grid-outline',
	},
};

const PREVIEW_SEASONS = [
	{ id: 'preview-1', season_IDX: 1, episodes: 15, progress: 100 },
	{ id: 'preview-2', season_IDX: 2, episodes: 12, progress: 64 },
	{ id: 'preview-3', season_IDX: 3, episodes: 25, progress: 25 },
] as const;

const PREVIEW_ACTIVE_ID = 'preview-2';

function getSyncMeta(
	connectionStatus: SettingsSocketStatus,
	saveState: SettingsSaveState,
): { label: string; color: string; background: string; icon: IoniconName } {
	if (connectionStatus === 'connected') {
		if (saveState === 'saving' || saveState === 'queued') {
			return {
				label: 'Saving…',
				color: '#fbbf24',
				background: COLORS.warningSoft,
				icon: 'sync-outline',
			};
		}
		if (saveState === 'saved') {
			return {
				label: 'Synced',
				color: '#4ade80',
				background: COLORS.successSoft,
				icon: 'checkmark-circle',
			};
		}
		return {
			label: 'Live',
			color: '#4ade80',
			background: COLORS.successSoft,
			icon: 'radio-button-on',
		};
	}

	if (connectionStatus === 'connecting') {
		return {
			label: 'Connecting…',
			color: '#fbbf24',
			background: COLORS.warningSoft,
			icon: 'sync-outline',
		};
	}

	const queued = saveState === 'queued' || saveState === 'saving';
	if (queued) {
		return {
			label: 'Queued offline',
			color: '#fbbf24',
			background: COLORS.warningSoft,
			icon: 'cloud-offline-outline',
		};
	}
	return {
		label: 'Offline',
		color: COLORS.mutedLight,
		background: 'rgba(255,255,255,0.09)',
		icon: 'cloud-offline-outline',
	};
}

const PREVIEW_SEASON_MODELS: Season[] = PREVIEW_SEASONS.map((season) => ({
	UUID: season.id,
	serie_UUID: 'preview-series',
	season_IDX: season.season_IDX,
	episodes: season.episodes,
}));

const PREVIEW_PROGRESS: Record<string, number> = Object.fromEntries(
	PREVIEW_SEASONS.map((season) => [season.id, season.progress]),
);

function SeasonPickerPreview({ layout }: { layout: SeasonPickerLayout }) {
	const [selected, setSelected] = useState<string>(PREVIEW_ACTIVE_ID);

	return (
		<SeasonPicker
			layout={layout}
			seasons={PREVIEW_SEASON_MODELS}
			selectedSeasonUUID={selected}
			onSelectSeason={setSelected}
			progressBySeason={PREVIEW_PROGRESS}
		/>
	);
}

export function SettingsSheet({
	visible,
	settings,
	connectionStatus,
	connectionError,
	saveState,
	onChange,
	onReset,
	onRetryConnection,
	onClose,
}: SettingsSheetProps) {
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const [resetArmed, setResetArmed] = useState(false);
	const [resetDone, setResetDone] = useState(false);

	useEffect(() => {
		if (visible) {
			setResetArmed(false);
			setResetDone(false);
		}
	}, [visible]);

	const languageOptions = useMemo(() => {
		const raw = Array.isArray(settings.preferredLanguage.options)
			? settings.preferredLanguage.options.filter(
					(option): option is string =>
						typeof option === 'string' && option.trim().length > 0,
				)
			: [];
		const unique = Array.from(new Set(raw));
		if (!unique.includes(settings.preferredLanguage.value)) {
			unique.unshift(settings.preferredLanguage.value);
		}
		return unique.length > 0 ? unique : [...LANGUAGE_OPTIONS];
	}, [settings.preferredLanguage.options, settings.preferredLanguage.value]);

	const seasonLayouts = useMemo(() => {
		const raw = Array.isArray(settings.seasonPicker.options)
			? settings.seasonPicker.options.filter(isSeasonPickerLayout)
			: [];
		const unique = Array.from(new Set(raw)) as SeasonPickerLayout[];
		if (unique.length === 0) return [...SEASON_PICKER_LAYOUTS];
		if (!unique.includes(settings.seasonPicker.value)) {
			unique.push(settings.seasonPicker.value);
		}
		return unique;
	}, [settings.seasonPicker.options, settings.seasonPicker.value]);

	const activeSeasonLayout = settings.seasonPicker.value;
	const activeSeasonMeta =
		SEASON_LAYOUT_META[activeSeasonLayout] ?? SEASON_LAYOUT_META.timeline;
	const syncMeta = getSyncMeta(connectionStatus, saveState);

	const updateBoolean = (key: BooleanSettingKey, value: boolean) => {
		if (settings[key].value === value) return;
		setResetDone(false);
		onChange({
			...settings,
			[key]: { ...settings[key], value },
		} as SettingsObject);
	};

	const updateLanguage = (lang: string) => {
		if (settings.preferredLanguage.value === lang) return;
		setResetDone(false);
		onChange({
			...settings,
			preferredLanguage: { ...settings.preferredLanguage, value: lang },
		});
	};

	const updateSeasonLayout = (layout: SeasonPickerLayout) => {
		if (settings.seasonPicker.value === layout) return;
		setResetDone(false);
		onChange({
			...settings,
			seasonPicker: { ...settings.seasonPicker, value: layout },
		});
	};

	const confirmReset = () => {
		setResetArmed(false);
		setResetDone(true);
		onReset();
	};

	const offline = connectionStatus !== 'connected';

	return (
		<Modal
			visible={visible}
			transparent
			animationType="slide"
			statusBarTranslucent
			onRequestClose={onClose}
		>
			<View style={styles.overlay}>
				<Pressable
					style={StyleSheet.absoluteFill}
					accessibilityLabel="Close settings"
					onPress={onClose}
				/>

				<View style={[styles.sheet, { maxHeight: Math.min(height * 0.92, 860) }]}>
					<LinearGradient
						colors={['#371018', '#1c1524', '#11111a']}
						start={{ x: 0, y: 0 }}
						end={{ x: 1, y: 1 }}
						style={styles.header}
					>
						<View pointerEvents="none" style={styles.headerGlow} />
						<View style={styles.grabber} />
						<View style={styles.headerRow}>
							<View style={styles.headerIcon}>
								<Ionicons name="settings-outline" size={22} color={COLORS.white} />
							</View>
							<View style={styles.headerText}>
								<Text style={styles.headerTitle}>Settings</Text>
								<Text style={styles.headerSubtitle}>
									Language, playback &amp; client preferences
								</Text>
							</View>
							<IconButton
								name="close"
								variant="surface"
								containerSize={36}
								size={19}
								accessibilityLabel="Close settings"
								onPress={onClose}
							/>
						</View>
						<View style={styles.headerMetaRow}>
							<View
								style={[
									styles.syncPill,
									{ backgroundColor: syncMeta.background },
								]}
							>
								<Ionicons
									name={syncMeta.icon}
									size={13}
									color={syncMeta.color}
								/>
								<Text style={[styles.syncPillText, { color: syncMeta.color }]}>
									{syncMeta.label}
								</Text>
							</View>
							<Text style={styles.headerMetaHint} numberOfLines={1}>
								Saved to your CineFinn account
							</Text>
						</View>
					</LinearGradient>

					<ScrollView
						style={styles.body}
						contentContainerStyle={styles.bodyContent}
						showsVerticalScrollIndicator={false}
						bounces={false}
					>
						{offline ? (
							<View
								style={[
									styles.connectionBanner,
									connectionStatus === 'connecting' &&
										styles.connectionBannerConnecting,
								]}
							>
								<View style={styles.connectionBannerIcon}>
									<Ionicons
										name={
											connectionStatus === 'connecting'
												? 'sync-outline'
												: 'cloud-offline-outline'
										}
										size={18}
										color={
											connectionStatus === 'connecting'
												? COLORS.info
												: '#fbbf24'
										}
									/>
								</View>
								<View style={styles.connectionBannerBody}>
									<Text style={styles.connectionBannerTitle}>
										{connectionStatus === 'connecting'
											? 'Connecting to live sync'
											: 'Settings sync is offline'}
									</Text>
									<Text style={styles.connectionBannerText}>
										{connectionStatus === 'connecting'
											? 'Changes made now will be sent as soon as the connection is ready.'
											: 'Changes stay on this device and are sent automatically when the connection returns.'}
									</Text>
									{connectionStatus === 'error' && connectionError ? (
										<Text style={styles.connectionBannerError} numberOfLines={2}>
											{connectionError}
										</Text>
									) : null}
								</View>
								{connectionStatus !== 'connecting' ? (
									<Pressable
										accessibilityRole="button"
										accessibilityLabel="Retry settings connection"
										onPress={onRetryConnection}
										style={({ pressed }) => [
											styles.retryButton,
											pressed && styles.pressed,
										]}
									>
										<Text style={styles.retryButtonText}>Retry</Text>
									</Pressable>
								) : null}
							</View>
						) : null}

						{resetDone ? (
							<View style={styles.resetDoneBanner}>
								<Ionicons
									name="checkmark-circle"
									size={16}
									color="#4ade80"
								/>
								<Text style={styles.resetDoneText}>
									All settings were reset to their defaults.
								</Text>
							</View>
						) : null}

						<Text style={styles.sectionLabel}>Language</Text>
						<View style={styles.card}>
							<View style={styles.cardTitleRow}>
								<View style={styles.cardIcon}>
									<Ionicons
										name="language-outline"
										size={18}
										color={COLORS.accent}
									/>
								</View>
								<View style={styles.cardTitleText}>
									<Text style={styles.cardTitle}>Preferred language</Text>
									<Text style={styles.cardDescription}>
										Default audio or subtitle track when a new title starts.
									</Text>
								</View>
							</View>
							<View style={styles.chipWrap}>
								{languageOptions.map((lang) => {
									const active = lang === settings.preferredLanguage.value;
									return (
										<Pressable
											key={lang}
											accessibilityRole="button"
											accessibilityLabel={languageLabel(lang)}
											accessibilityState={{ selected: active }}
											onPress={() => updateLanguage(lang)}
											style={({ pressed }) => [
												styles.chip,
												active && styles.chipActive,
												pressed && styles.pressed,
											]}
										>
											{active ? (
												<Ionicons
													name="checkmark"
													size={13}
													color={COLORS.white}
												/>
											) : null}
											<Text
												style={[
													styles.chipText,
													active && styles.chipTextActive,
												]}
												numberOfLines={1}
											>
												{languageLabel(lang)}
											</Text>
										</Pressable>
									);
								})}
							</View>
						</View>

						<Text style={styles.sectionLabel}>Playback &amp; client</Text>
						<View style={styles.card}>
							{TOGGLE_ROWS.map((row, index) => {
								const value = Boolean(settings[row.key].value);
								return (
									<View key={row.key}>
										<View style={styles.toggleRow}>
											<View
												style={[
													styles.toggleIcon,
													value && styles.toggleIconActive,
												]}
											>
												<Ionicons
													name={row.icon}
													size={17}
													color={
														value ? '#ff8a93' : COLORS.mutedLight
													}
												/>
											</View>
											<View style={styles.toggleText}>
												<Text style={styles.toggleTitle}>
													{row.label}
												</Text>
												<Text style={styles.toggleDescription}>
													{row.description}
												</Text>
											</View>
											<Switch
												accessibilityLabel={row.label}
												value={value}
												onValueChange={(next) =>
													updateBoolean(row.key, next)
												}
												trackColor={{
													false: COLORS.surfaceRaised,
													true: COLORS.accent,
												}}
												thumbColor={value ? COLORS.white : '#9a9abc'}
												ios_backgroundColor={COLORS.surfaceRaised}
											/>
										</View>
										{index < TOGGLE_ROWS.length - 1 ? (
											<View style={styles.divider} />
										) : null}
									</View>
								);
							})}
						</View>

						<Text style={styles.sectionLabel}>Seasons</Text>
						<View style={styles.card}>
							<View style={styles.seasonHeader}>
								<View style={styles.seasonHeaderText}>
									<Text style={styles.cardTitle}>Season picker design</Text>
									<Text style={styles.cardDescription}>
										Choose how seasons are displayed on series pages.
									</Text>
								</View>
								<View style={styles.previewBadge}>
									<Text style={styles.previewBadgeText}>Preview</Text>
								</View>
							</View>

							<View style={styles.layoutGrid}>
								{seasonLayouts.map((layout) => {
									const meta =
										SEASON_LAYOUT_META[layout] ??
										SEASON_LAYOUT_META.timeline;
									const active = layout === activeSeasonLayout;
									return (
										<Pressable
											key={layout}
											accessibilityRole="button"
											accessibilityLabel={`${meta.label}, ${meta.description}`}
											accessibilityState={{ selected: active }}
											onPress={() => updateSeasonLayout(layout)}
											style={({ pressed }) => [
												styles.layoutOption,
												active && styles.layoutOptionActive,
												pressed && styles.pressed,
											]}
										>
											{active ? (
												<Ionicons
													name="checkmark-circle"
													size={14}
													color="#ff8a93"
													style={styles.layoutCheck}
												/>
											) : null}
											<View
												style={[
													styles.layoutIcon,
													active && styles.layoutIconActive,
												]}
											>
												<Ionicons
													name={meta.icon}
													size={18}
													color={
														active ? COLORS.white : COLORS.mutedLight
													}
												/>
											</View>
											<Text
												style={[
													styles.layoutLabel,
													active && styles.layoutLabelActive,
												]}
												numberOfLines={1}
											>
												{meta.label}
											</Text>
										</Pressable>
									);
								})}
							</View>
							<Text style={styles.layoutDescription}>
								{activeSeasonMeta.description}
							</Text>

							<View style={styles.previewBox}>
								<View style={styles.previewHead}>
									<View style={styles.previewHeadLabel}>
										<Ionicons
											name="eye-outline"
											size={12}
											color="rgba(255,255,255,0.52)"
										/>
										<Text style={styles.previewHeadText}>Live preview</Text>
									</View>
									<Text style={styles.previewHeadLayout}>
										{activeSeasonMeta.label}
									</Text>
								</View>
								<View style={styles.previewBody}>
									<SeasonPickerPreview layout={activeSeasonLayout} />
								</View>
							</View>
						</View>
					</ScrollView>

					<View
						style={[
							styles.footer,
							{ paddingBottom: Math.max(insets.bottom, 12) },
						]}
					>
						{resetArmed ? (
							<View style={styles.resetConfirm}>
								<View>
									<Text style={styles.resetConfirmTitle}>
										Reset all settings?
									</Text>
									<Text style={styles.resetConfirmBody}>
										Language, playback toggles and the season picker return
										to their CineFinn defaults.
									</Text>
								</View>
								<View style={styles.resetConfirmActions}>
									<Button
										title="Cancel"
										variant="outline"
										size="md"
										onPress={() => setResetArmed(false)}
										style={styles.footerButton}
									/>
									<Button
										title="Reset"
										variant="danger"
										size="md"
										icon="refresh-outline"
										onPress={confirmReset}
										style={styles.footerButton}
									/>
								</View>
							</View>
						) : (
							<>
								<Button
									title="Done"
									variant="primary"
									size="md"
									fullWidth
									onPress={onClose}
								/>
								<Pressable
									accessibilityRole="button"
									accessibilityLabel="Reset all settings to defaults"
									onPress={() => setResetArmed(true)}
									style={({ pressed }) => [
										styles.resetLink,
										pressed && styles.pressed,
									]}
								>
									<Ionicons
										name="refresh-outline"
										size={15}
										color="#ff8a93"
									/>
									<Text style={styles.resetLinkText}>
										Reset to default settings
									</Text>
								</Pressable>
							</>
						)}
					</View>
				</View>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	overlay: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		justifyContent: 'flex-end',
		alignItems: 'center',
	},
	sheet: {
		width: '100%',
		maxWidth: 620,
		backgroundColor: COLORS.surface,
		borderTopLeftRadius: 26,
		borderTopRightRadius: 26,
		borderWidth: 1,
		borderBottomWidth: 0,
		borderColor: COLORS.borderStrong,
		overflow: 'hidden',
	},
	header: {
		paddingTop: 10,
		paddingHorizontal: 16,
		paddingBottom: 14,
		overflow: 'hidden',
	},
	headerGlow: {
		position: 'absolute',
		top: -72,
		right: -44,
		width: 190,
		height: 190,
		borderRadius: 95,
		backgroundColor: 'rgba(229, 9, 26, 0.22)',
	},
	grabber: {
		width: 38,
		height: 4,
		borderRadius: 2,
		backgroundColor: 'rgba(255,255,255,0.28)',
		alignSelf: 'center',
		marginBottom: 13,
	},
	headerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 11,
	},
	headerIcon: {
		width: 44,
		height: 44,
		borderRadius: 14,
		backgroundColor: 'rgba(229, 9, 26, 0.32)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.14)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	headerText: {
		flex: 1,
		minWidth: 0,
	},
	headerTitle: {
		color: COLORS.white,
		fontSize: 23,
		fontWeight: '800',
		letterSpacing: -0.3,
	},
	headerSubtitle: {
		color: 'rgba(255,255,255,0.62)',
		fontSize: 12,
		marginTop: 2,
	},
	headerMetaRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginTop: 13,
	},
	syncPill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 9,
		paddingVertical: 5,
	},
	syncPillText: {
		fontSize: 11,
		fontWeight: '800',
	},
	headerMetaHint: {
		flex: 1,
		color: 'rgba(255,255,255,0.46)',
		fontSize: 11,
	},
	body: {
		flexShrink: 1,
	},
	bodyContent: {
		paddingHorizontal: 16,
		paddingTop: 4,
		paddingBottom: 20,
	},
	connectionBanner: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		gap: 10,
		marginTop: 12,
		padding: 11,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.warningSoft,
		borderWidth: 1,
		borderColor: 'rgba(245, 158, 11, 0.28)',
	},
	connectionBannerConnecting: {
		backgroundColor: COLORS.infoSoft,
		borderColor: 'rgba(56, 189, 248, 0.26)',
	},
	connectionBannerIcon: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: 'rgba(0,0,0,0.16)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	connectionBannerBody: {
		flex: 1,
		minWidth: 0,
	},
	connectionBannerTitle: {
		color: COLORS.text,
		fontSize: 12.5,
		fontWeight: '700',
	},
	connectionBannerText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		lineHeight: 16,
		marginTop: 2,
	},
	connectionBannerError: {
		color: '#fda4af',
		fontSize: 10.5,
		lineHeight: 14,
		marginTop: 4,
	},
	retryButton: {
		alignSelf: 'center',
		paddingHorizontal: 10,
		paddingVertical: 6,
		borderRadius: 9,
		backgroundColor: 'rgba(255,255,255,0.09)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.12)',
	},
	retryButtonText: {
		color: COLORS.text,
		fontSize: 11.5,
		fontWeight: '700',
	},
	resetDoneBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginTop: 12,
		paddingHorizontal: 11,
		paddingVertical: 10,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.successSoft,
		borderWidth: 1,
		borderColor: 'rgba(34, 197, 94, 0.28)',
	},
	resetDoneText: {
		flex: 1,
		color: '#86efac',
		fontSize: 12,
		fontWeight: '600',
	},
	sectionLabel: {
		color: COLORS.muted,
		fontSize: 10.5,
		fontWeight: '800',
		letterSpacing: 0.8,
		textTransform: 'uppercase',
		marginTop: 18,
		marginBottom: 8,
		marginLeft: 2,
	},
	card: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	cardTitleRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		padding: 13,
		paddingBottom: 11,
	},
	cardIcon: {
		width: 34,
		height: 34,
		borderRadius: 10,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	cardTitleText: {
		flex: 1,
		minWidth: 0,
	},
	cardTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '700',
	},
	cardDescription: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		lineHeight: 16,
		marginTop: 2,
	},
	chipWrap: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
		paddingHorizontal: 13,
		paddingBottom: 13,
	},
	chip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		minHeight: 34,
		paddingHorizontal: 11,
		paddingVertical: 7,
		borderRadius: RADIUS.pill,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	chipActive: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	chipText: {
		color: COLORS.textSecondary,
		fontSize: 12,
		fontWeight: '700',
	},
	chipTextActive: {
		color: COLORS.white,
	},
	toggleRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 13,
		paddingVertical: 12,
	},
	toggleIcon: {
		width: 34,
		height: 34,
		borderRadius: 10,
		backgroundColor: COLORS.surface,
		alignItems: 'center',
		justifyContent: 'center',
	},
	toggleIconActive: {
		backgroundColor: COLORS.accentSoft,
	},
	toggleText: {
		flex: 1,
		minWidth: 0,
	},
	toggleTitle: {
		color: COLORS.text,
		fontSize: 13.5,
		fontWeight: '700',
	},
	toggleDescription: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		lineHeight: 16,
		marginTop: 2,
	},
	divider: {
		height: StyleSheet.hairlineWidth,
		backgroundColor: COLORS.border,
		marginLeft: 57,
		marginRight: 13,
	},
	seasonHeader: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		justifyContent: 'space-between',
		gap: 10,
		padding: 13,
		paddingBottom: 11,
	},
	seasonHeaderText: {
		flex: 1,
		minWidth: 0,
	},
	previewBadge: {
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 4,
		backgroundColor: COLORS.accentSoft,
		borderWidth: 1,
		borderColor: 'rgba(229, 9, 26, 0.42)',
	},
	previewBadgeText: {
		color: '#ff8a93',
		fontSize: 9,
		fontWeight: '800',
		letterSpacing: 0.6,
		textTransform: 'uppercase',
	},
	layoutGrid: {
		flexDirection: 'row',
		gap: 8,
		paddingHorizontal: 13,
	},
	layoutOption: {
		flex: 1,
		minWidth: 0,
		alignItems: 'center',
		paddingVertical: 10,
		paddingHorizontal: 6,
		borderRadius: 12,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	layoutOptionActive: {
		backgroundColor: 'rgba(229, 9, 26, 0.13)',
		borderColor: 'rgba(229, 9, 26, 0.7)',
	},
	layoutCheck: {
		position: 'absolute',
		top: 5,
		right: 5,
	},
	layoutIcon: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 6,
	},
	layoutIconActive: {
		backgroundColor: COLORS.accent,
	},
	layoutLabel: {
		color: COLORS.textSecondary,
		fontSize: 11.5,
		fontWeight: '700',
	},
	layoutLabelActive: {
		color: COLORS.white,
	},
	layoutDescription: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		marginTop: 8,
		paddingHorizontal: 13,
	},
	previewBox: {
		margin: 13,
		marginTop: 11,
		borderRadius: 12,
		backgroundColor: COLORS.bg,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	previewHead: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 8,
		paddingHorizontal: 10,
		paddingVertical: 7,
		backgroundColor: 'rgba(255,255,255,0.03)',
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: COLORS.border,
	},
	previewHeadLabel: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
	},
	previewHeadText: {
		color: 'rgba(255,255,255,0.52)',
		fontSize: 9.5,
		fontWeight: '800',
		letterSpacing: 0.7,
		textTransform: 'uppercase',
	},
	previewHeadLayout: {
		color: 'rgba(255,255,255,0.45)',
		fontSize: 10.5,
		fontWeight: '600',
	},
	previewBody: {
		paddingHorizontal: 12,
		paddingVertical: 13,
		minHeight: 84,
		justifyContent: 'center',
	},
	footer: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: COLORS.border,
		backgroundColor: COLORS.surface,
		paddingHorizontal: 16,
		paddingTop: 12,
	},
	resetLink: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 6,
		paddingVertical: 10,
		marginTop: 2,
	},
	resetLinkText: {
		color: '#ff8a93',
		fontSize: 12.5,
		fontWeight: '700',
	},
	resetConfirm: {
		gap: 10,
	},
	resetConfirmTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '800',
	},
	resetConfirmBody: {
		color: COLORS.mutedLight,
		fontSize: 12,
		lineHeight: 17,
		marginTop: 3,
	},
	resetConfirmActions: {
		flexDirection: 'row',
		gap: 8,
	},
	footerButton: {
		flex: 1,
	},
	pressed: {
		opacity: 0.76,
	},
});
