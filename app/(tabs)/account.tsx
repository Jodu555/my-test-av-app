import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	Pressable,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/components/ConfirmModal';
import { AccountJobs } from '@/components/AccountJobs';
import { STAFF_LINKS } from '@/components/StaffHub';
import { GlobalSearchButton } from '@/components/GlobalSearch';
import { SettingsSheet, type SettingsSaveState } from '@/components/SettingsSheet';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { COLORS, RADIUS } from '@/constants/theme';
import { useSettingsSocket } from '@/hooks/useSettingsSocket';
import useStore from '@/hooks/useStore';
import { formatDateTime } from '@/lib/format';
import { languageLabel } from '@/lib/media';
import { cloneDefaultSettings, normalizeSettings } from '@/lib/settings';
import { Role, type Account, type SettingsObject } from '@/types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface SettingRow {
	key: string;
	label: string;
	value: string;
	icon: IoniconName;
	isOn?: boolean;
}

const SETTING_LABELS: Record<string, string> = {
	preferredLanguage: 'Preferred language',
	showVideoTitleContainer: 'Show video title bar',
	showLatestWatchButton: 'Show “Jump to latest” button',
	developerMode: 'Developer mode',
	autoSkip: 'Auto-play next episode',
	skipSegments: 'Skip segments',
	enableBetaFeatures: 'Beta features',
	volume: 'Player volume',
	seasonPicker: 'Season picker layout',
};

const SETTING_ICONS: Record<string, IoniconName> = {
	preferredLanguage: 'language-outline',
	showVideoTitleContainer: 'text-outline',
	showLatestWatchButton: 'play-forward-outline',
	developerMode: 'code-slash-outline',
	autoSkip: 'play-skip-forward-outline',
	skipSegments: 'cut-outline',
	enableBetaFeatures: 'flask-outline',
	volume: 'volume-high-outline',
	seasonPicker: 'grid-outline',
};

const SEASON_PICKER_LABELS: Record<string, string> = {
	dropdown: 'Dropdown menu',
	pills: 'Pills rail',
	timeline: 'Timeline',
	cards: 'Cards grid',
};

function humanizeKey(key: string): string {
	return key
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/^./, (char) => char.toUpperCase());
}

function roleLabel(role: Role | number): string {
	if (role === Role.Admin) return 'Administrator';
	if (role === Role.Mod) return 'Moderator';
	return 'Member';
}

function getStatusMeta(status: Account['status'] | undefined): {
	label: string;
	color: string;
	background: string;
	icon: IoniconName;
} {
	switch (status) {
		case 'active':
			return {
				label: 'Active',
				color: '#4ade80',
				background: COLORS.successSoft,
				icon: 'checkmark-circle-outline',
			};
		case 'trial':
			return {
				label: 'Trial',
				color: '#fbbf24',
				background: COLORS.warningSoft,
				icon: 'hourglass-outline',
			};
		case 'suspended':
			return {
				label: 'Suspended',
				color: '#ff6b76',
				background: COLORS.accentSoft,
				icon: 'pause-circle-outline',
			};
		case 'deleted':
			return {
				label: 'Deleted',
				color: COLORS.mutedLight,
				background: 'rgba(255,255,255,0.08)',
				icon: 'trash-outline',
			};
		default:
			return {
				label: 'Unknown',
				color: COLORS.mutedLight,
				background: 'rgba(255,255,255,0.08)',
				icon: 'help-circle-outline',
			};
	}
}

function formatSettingValue(key: string, raw: unknown): string {
	if (!raw || typeof raw !== 'object' || !('value' in raw)) return '—';
	const value = (raw as { value?: unknown }).value;

	if (key === 'preferredLanguage') {
		return typeof value === 'string' && value ? languageLabel(value) : '—';
	}
	if (key === 'seasonPicker') {
		const layout = String(value ?? '');
		return SEASON_PICKER_LABELS[layout] ?? (layout ? humanizeKey(layout) : '—');
	}
	if (typeof value === 'boolean') return value ? 'On' : 'Off';
	if (key === 'volume' && typeof value === 'number') {
		if (!Number.isFinite(value)) return '—';
		return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
	}
	if (typeof value === 'number') {
		return Number.isInteger(value) ? String(value) : value.toFixed(1);
	}
	if (typeof value === 'string' && value.trim()) return value;
	return '—';
}

function buildSettingRows(settings: SettingsObject): SettingRow[] {
	return Object.entries(settings)
		.filter(([key]) => key !== 'volume')
		.map(([key, raw]) => {
			const record = raw as { value?: unknown } | undefined;
			const isBoolean = typeof record?.value === 'boolean';
			return {
				key,
				label: SETTING_LABELS[key] ?? humanizeKey(key),
				value: formatSettingValue(key, raw),
				icon: SETTING_ICONS[key] ?? 'options-outline',
				isOn: isBoolean ? Boolean(record?.value) : undefined,
			};
		});
}

export default function AccountScreen() {
	const router = useRouter();

	const user = useStore((state) => state.user);
	const authToken = useStore((state) => state.authToken);
	const setUserSettings = useStore((state) => state.setUserSettings);
	const playlists = useStore((state) => state.playlists);
	const playlistsLoaded = useStore((state) => state.playlistsLoaded);
	const fetchPlaylists = useStore((state) => state.fetchPlaylists);
	const franchises = useStore((state) => state.franchises);
	const franchisesLoaded = useStore((state) => state.franchisesLoaded);
	const fetchFranchises = useStore((state) => state.fetchFranchises);
	const fetchAuthInfo = useStore((state) => state.fetchAuthInfo);
	const fetchJobs = useStore((state) => state.fetchJobs);
	const canManageJobs = (user?.role ?? 0) >= Role.Mod;
	const logout = useStore((state) => state.logout);

	const [refreshing, setRefreshing] = useState(false);
	const [logoutOpen, setLogoutOpen] = useState(false);
	const [loggingOut, setLoggingOut] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [saveState, setSaveState] = useState<SettingsSaveState>('idle');
	const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const handleRemoteSettings = useCallback(() => setSaveState('saved'), []);

	const {
		status: settingsStatus,
		error: settingsError,
		emitSettings,
		emitResetSettings,
		reconnect: reconnectSettings,
	} = useSettingsSocket({
		token: authToken,
		onSettingsUpdate: handleRemoteSettings,
	});

	useEffect(() => {
		setSaveState('idle');
	}, [authToken]);

	useEffect(() => {
		if (settingsStatus === 'connected' && saveState === 'queued') {
			setSaveState('saved');
		}
	}, [settingsStatus, saveState]);

	useEffect(
		() => () => {
			if (saveTimerRef.current) {
				clearTimeout(saveTimerRef.current);
				saveTimerRef.current = null;
			}
		},
		[],
	);

	useEffect(() => {
		fetchPlaylists();
		fetchFranchises();
		if (canManageJobs) void fetchJobs();
	}, [fetchPlaylists, fetchFranchises, fetchJobs, canManageJobs]);

	const markSavedSoon = useCallback(() => {
		if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
		saveTimerRef.current = setTimeout(() => {
			saveTimerRef.current = null;
			setSaveState('saved');
		}, 350);
	}, []);

	const handleSettingsChange = useCallback(
		(next: SettingsObject) => {
			const normalized = normalizeSettings(next);
			setUserSettings(normalized);
			if (saveTimerRef.current) {
				clearTimeout(saveTimerRef.current);
				saveTimerRef.current = null;
			}
			setSaveState('saving');
			if (!emitSettings(normalized)) {
				setSaveState('queued');
				return;
			}
			markSavedSoon();
		},
		[emitSettings, markSavedSoon, setUserSettings],
	);

	const handleSettingsReset = useCallback(() => {
		const defaults = cloneDefaultSettings();
		setUserSettings(defaults);
		if (saveTimerRef.current) {
			clearTimeout(saveTimerRef.current);
			saveTimerRef.current = null;
		}
		setSaveState('saving');
		if (!emitResetSettings(defaults)) {
			setSaveState('queued');
			return;
		}
		markSavedSoon();
	}, [emitResetSettings, markSavedSoon, setUserSettings]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await Promise.all([
			fetchPlaylists(true),
			fetchFranchises(true),
			fetchAuthInfo(),
			canManageJobs && fetchJobs(),
		]);
		setRefreshing(false);
	}, [fetchPlaylists, fetchFranchises, fetchAuthInfo, fetchJobs, canManageJobs]);

	const handleLogout = async () => {
		if (loggingOut) return;
		setLoggingOut(true);
		await logout();
		setLoggingOut(false);
		setLogoutOpen(false);
	};

	const normalizedSettings = useMemo(() => normalizeSettings(user?.settings), [user?.settings]);
	const settingRows = useMemo(() => buildSettingRows(normalizedSettings), [normalizedSettings]);

	if (!user) {
		return <View style={styles.root} />;
	}

	const settingsConnectionMeta =
		settingsStatus === 'connected'
			? {
					text:
						saveState === 'saving' || saveState === 'queued'
							? 'Saving changes…'
							: 'Live sync connected',
					color: '#4ade80',
					dot: COLORS.success,
				}
			: settingsStatus === 'connecting'
				? {
						text: 'Connecting to live sync…',
						color: '#fbbf24',
						dot: COLORS.warning,
					}
				: {
						text:
							saveState === 'queued' || saveState === 'saving'
								? 'Offline — changes queued to sync'
								: 'Offline — changes sync when connected',
						color: '#fbbf24',
						dot: COLORS.warning,
					};

	const status = getStatusMeta(user.status);
	const initial = user.username?.trim().charAt(0).toUpperCase() || '?';
	const emailVerified =
		Boolean(user.email) && !user.email.toLowerCase().endsWith('@nil.com') && user.status !== 'trial';

	const playlistSubtitle = playlistsLoaded
		? `${playlists.length} ${playlists.length === 1 ? 'collection' : 'collections'}`
		: 'Collections and saved titles';
	const franchiseSubtitle = franchisesLoaded
		? `${franchises.length} ${franchises.length === 1 ? 'collection' : 'collections'} to explore`
		: 'Curated worlds to explore';

	const quickLinks: {
		key: string;
		icon: IoniconName;
		iconColor: string;
		iconBackground: string;
		title: string;
		subtitle: string;
		onPress: () => void;
	}[] = [
		{
			key: 'history',
			icon: 'time-outline',
			iconColor: COLORS.info,
			iconBackground: COLORS.infoSoft,
			title: 'Watch history',
			subtitle: 'Continue watching and review progress',
			onPress: () => router.push('/history'),
		},
		{
			key: 'playlists',
			icon: 'list-outline',
			iconColor: COLORS.accent,
			iconBackground: COLORS.accentSoft,
			title: 'Playlists',
			subtitle: playlistSubtitle,
			onPress: () => router.push('/playlists'),
		},
		{
			key: 'franchises',
			icon: 'albums-outline',
			iconColor: '#c084fc',
			iconBackground: 'rgba(192, 132, 252, 0.14)',
			title: 'Franchises',
			subtitle: franchiseSubtitle,
			onPress: () => router.push('/franchises'),
		},
		...STAFF_LINKS.filter((link) => user.role >= link.minRole).map((link) => ({
			...link, iconColor: link.color, iconBackground: link.background,
			onPress: () => router.push(link.route as never),
		})),
	];

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['top']}>
				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.scrollContent}
					showsVerticalScrollIndicator={false}
					refreshControl={
						<RefreshControl
							refreshing={refreshing}
							onRefresh={handleRefresh}
							tintColor={COLORS.accent}
							colors={[COLORS.accent]}
							progressBackgroundColor={COLORS.surface}
						/>
					}
				>
					<View style={styles.header}>
						<View style={styles.headerRow}>
							<View style={styles.headerText}>
								<Text style={styles.headerTitle}>Account</Text>
								<Text style={styles.headerSubtitle}>
									Your profile, activity and preferences
								</Text>
							</View>
							<GlobalSearchButton />
							<IconButton
								name="settings-outline"
								variant="surface"
								containerSize={42}
								size={21}
								accessibilityLabel="Edit settings"
								onPress={() => setSettingsOpen(true)}
							/>
						</View>
					</View>

					<View style={styles.profileCard}>
						<View style={styles.profileGlow} pointerEvents="none" />
						<View style={styles.avatar}>
							<Text style={styles.avatarText}>{initial}</Text>
						</View>
						<View style={styles.profileInfo}>
							<Text style={styles.username} numberOfLines={1}>
								{user.username}
							</Text>
							<View style={styles.emailRow}>
								<Ionicons
									name="mail-outline"
									size={14}
									color={COLORS.mutedLight}
								/>
								<Text style={styles.emailText} numberOfLines={1}>
									{user.email || 'No email address'}
								</Text>
								{emailVerified ? (
									<Ionicons
										name="checkmark-circle"
										size={15}
										color={COLORS.success}
									/>
								) : null}
							</View>
							<View style={styles.badgeRow}>
								<View
									style={[
										styles.statusBadge,
										{ backgroundColor: status.background },
									]}
								>
									<Ionicons name={status.icon} size={13} color={status.color} />
									<Text style={[styles.statusText, { color: status.color }]}>
										{status.label}
									</Text>
								</View>
								<View style={styles.roleBadge}>
									<Ionicons
										name="shield-outline"
										size={13}
										color={COLORS.textSecondary}
									/>
									<Text style={styles.roleText}>{roleLabel(user.role)}</Text>
								</View>
							</View>
						</View>
					</View>

					{user.status === 'trial' ? (
						<View style={styles.trialBanner}>
							<Ionicons
								name="hourglass-outline"
								size={18}
								color="#fbbf24"
							/>
							<Text style={styles.trialBannerText}>
								Your account is in trial mode. Verify your email from the
								onboarding screen to activate all features.
							</Text>
						</View>
					) : null}

					<View style={styles.section}>
						<View style={styles.sectionHeader}>
							<View style={styles.sectionIcon}>
								<Ionicons
									name="pulse-outline"
									size={15}
									color={COLORS.accent}
								/>
							</View>
							<Text style={styles.sectionTitle}>Account activity</Text>
						</View>
						<View style={styles.card}>
							<View style={styles.activityRow}>
								<View style={styles.activityIcon}>
									<Ionicons
										name="log-in-outline"
										size={17}
										color={COLORS.textSecondary}
									/>
								</View>
								<Text style={styles.activityLabel}>Last login</Text>
								<Text style={styles.activityValue}>
									{formatDateTime(user.activityDetails?.lastLogin)}
								</Text>
							</View>
							<View style={styles.divider} />
							<View style={styles.activityRow}>
								<View style={styles.activityIcon}>
									<Ionicons
										name="wifi-outline"
										size={17}
										color={COLORS.textSecondary}
									/>
								</View>
								<Text style={styles.activityLabel}>Last active</Text>
								<Text style={styles.activityValue}>
									{formatDateTime(user.activityDetails?.lastHandshake)}
								</Text>
							</View>
							<View style={styles.divider} />
							<View style={styles.activityRow}>
								<View style={styles.activityIcon}>
									<Ionicons
										name="shield-checkmark-outline"
										size={17}
										color={COLORS.textSecondary}
									/>
								</View>
								<Text style={styles.activityLabel}>Account role</Text>
								<Text style={styles.activityValue}>{roleLabel(user.role)}</Text>
							</View>
						</View>
					</View>

					<View style={styles.section}>
						<View style={styles.sectionHeader}>
							<View style={styles.sectionIcon}>
								<Ionicons
									name="bookmarks-outline"
									size={15}
									color={COLORS.accent}
								/>
							</View>
							<Text style={styles.sectionTitle}>Library & tools</Text>
						</View>
						<View style={styles.card}>
							{quickLinks.map((link, index) => (
								<View key={link.key}>
									<Pressable
										accessibilityRole="button"
										accessibilityLabel={link.title}
										onPress={link.onPress}
										style={({ pressed }) => [
											styles.linkRow,
											pressed && styles.rowPressed,
										]}
									>
										<View
											style={[
												styles.linkIcon,
												{ backgroundColor: link.iconBackground },
											]}
										>
											<Ionicons
												name={link.icon}
												size={19}
												color={link.iconColor}
											/>
										</View>
										<View style={styles.linkText}>
											<Text style={styles.linkTitle}>{link.title}</Text>
											<Text style={styles.linkSubtitle} numberOfLines={1}>
												{link.subtitle}
											</Text>
										</View>
										<Ionicons
											name="chevron-forward"
											size={18}
											color={COLORS.muted}
										/>
									</Pressable>
									{index < quickLinks.length - 1 ? (
										<View style={styles.dividerInset} />
									) : null}
								</View>
							))}
						</View>
					</View>

					<View style={styles.section}>
						<View style={styles.preferencesHeader}>
							<View style={[styles.sectionHeader, styles.preferencesSectionHeader]}>
								<View style={styles.sectionIcon}>
									<Ionicons
										name="options-outline"
										size={15}
										color={COLORS.accent}
									/>
								</View>
								<Text style={styles.sectionTitle}>Preferences</Text>
							</View>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Edit preferences"
								hitSlop={8}
								onPress={() => setSettingsOpen(true)}
								style={({ pressed }) => [
									styles.editLink,
									pressed && styles.editLinkPressed,
								]}
							>
								<Ionicons name="create-outline" size={14} color="#ff8a93" />
								<Text style={styles.editLinkText}>Edit</Text>
							</Pressable>
						</View>

						<Pressable
							accessibilityRole="button"
							accessibilityLabel="Open settings sheet"
							onPress={() => setSettingsOpen(true)}
							style={({ pressed }) => [
								styles.preferencesBanner,
								pressed && styles.preferencesBannerPressed,
							]}
						>
							<LinearGradient
								pointerEvents="none"
								colors={[
									'rgba(229, 9, 26, 0.28)',
									'rgba(229, 9, 26, 0.06)',
									'rgba(17, 17, 26, 0)',
								]}
								start={{ x: 0, y: 0 }}
								end={{ x: 1, y: 1 }}
								style={StyleSheet.absoluteFill}
							/>
							<View style={styles.preferencesBannerIcon}>
								<Ionicons name="options-outline" size={19} color="#ff8a93" />
							</View>
							<View style={styles.preferencesBannerBody}>
								<Text style={styles.preferencesBannerTitle}>
									Edit your preferences
								</Text>
								<Text style={styles.preferencesBannerText}>
									Language, playback toggles and season picker in one
									mobile sheet.
								</Text>
								<View style={styles.preferencesLiveRow}>
									<View
										style={[
											styles.preferencesLiveDot,
											{ backgroundColor: settingsConnectionMeta.dot },
										]}
									/>
									<Text
										style={[
											styles.preferencesLiveText,
											{ color: settingsConnectionMeta.color },
										]}
										numberOfLines={1}
									>
										{settingsConnectionMeta.text}
									</Text>
								</View>
							</View>
							<Ionicons
								name="chevron-forward"
								size={18}
								color={COLORS.mutedLight}
							/>
						</Pressable>

						<View style={styles.card}>
							{settingRows.length === 0 ? (
								<Text style={styles.emptySettings}>
									No preferences are available for this account.
								</Text>
							) : (
								settingRows.map((row, index) => (
									<View key={row.key}>
										<Pressable
											accessibilityRole="button"
											accessibilityLabel={`${row.label}: ${row.value}. Edit settings`}
											onPress={() => setSettingsOpen(true)}
											style={({ pressed }) => [
												styles.settingRow,
												pressed && styles.settingRowPressed,
											]}
										>
											<View style={styles.settingIcon}>
												<Ionicons
													name={row.icon}
													size={16}
													color={COLORS.mutedLight}
												/>
											</View>
											<Text style={styles.settingLabel}>{row.label}</Text>
											{typeof row.isOn === 'boolean' ? (
												<View
													style={[
														styles.togglePill,
														row.isOn
															? styles.togglePillOn
															: styles.togglePillOff,
													]}
												>
													<View
														style={[
															styles.toggleDot,
															{
																backgroundColor: row.isOn
																	? COLORS.success
																	: COLORS.muted,
															},
														]}
													/>
													<Text
														style={[
															styles.toggleText,
															row.isOn && styles.toggleTextOn,
														]}
													>
														{row.value}
													</Text>
												</View>
											) : (
												<Text style={styles.settingValue} numberOfLines={2}>
													{row.value}
												</Text>
											)}
										</Pressable>
										{index < settingRows.length - 1 ? (
											<View style={styles.dividerInset} />
										) : null}
									</View>
								))
							)}
						</View>
					</View>

					{canManageJobs || user.settings.developerMode.value ? (
						<View style={styles.section}><AccountJobs /></View>
					) : null}
					<View style={styles.signOutSection}>
						<Button
							title="Sign out"
							icon="log-out-outline"
							variant="danger"
							size="lg"
							fullWidth
							onPress={() => setLogoutOpen(true)}
						/>
						<Text style={styles.signOutHint}>
							You will need your credentials to sign back in on this device.
						</Text>
					</View>
				</ScrollView>
			</SafeAreaView>

			<ConfirmModal
				visible={logoutOpen}
				title="Sign out?"
				message="You will be signed out on this device. Your watch progress stays saved to your account."
				confirmLabel="Sign out"
				cancelLabel="Stay signed in"
				destructive
				icon="log-out-outline"
				loading={loggingOut}
				onCancel={() => {
					if (!loggingOut) setLogoutOpen(false);
				}}
				onConfirm={handleLogout}
			/>

			<SettingsSheet
				visible={settingsOpen}
				settings={normalizedSettings}
				connectionStatus={settingsStatus}
				connectionError={settingsError}
				saveState={saveState}
				onChange={handleSettingsChange}
				onReset={handleSettingsReset}
				onRetryConnection={reconnectSettings}
				onClose={() => setSettingsOpen(false)}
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
	scrollContent: {
		paddingBottom: 40,
	},
	header: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 4,
	},
	headerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
	},
	headerText: {
		flex: 1,
		minWidth: 0,
	},
	headerTitle: {
		color: COLORS.text,
		fontSize: 28,
		fontWeight: '800',
		letterSpacing: -0.4,
	},
	headerSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		marginTop: 4,
	},
	profileCard: {
		flexDirection: 'row',
		alignItems: 'center',
		marginHorizontal: 16,
		marginTop: 18,
		padding: 16,
		borderRadius: 20,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	profileGlow: {
		position: 'absolute',
		top: -48,
		right: -32,
		width: 150,
		height: 150,
		borderRadius: 75,
		backgroundColor: 'rgba(229, 9, 26, 0.13)',
	},
	avatar: {
		width: 68,
		height: 68,
		borderRadius: 34,
		backgroundColor: COLORS.accent,
		alignItems: 'center',
		justifyContent: 'center',
		borderWidth: 2,
		borderColor: 'rgba(255,255,255,0.18)',
	},
	avatarText: {
		color: COLORS.white,
		fontSize: 28,
		fontWeight: '800',
	},
	profileInfo: {
		flex: 1,
		marginLeft: 14,
	},
	username: {
		color: COLORS.text,
		fontSize: 21,
		fontWeight: '800',
		letterSpacing: -0.2,
	},
	emailRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		marginTop: 4,
	},
	emailText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		flexShrink: 1,
	},
	badgeRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 6,
		marginTop: 10,
	},
	statusBadge: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 9,
		paddingVertical: 5,
	},
	statusText: {
		fontSize: 11,
		fontWeight: '700',
	},
	roleBadge: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 9,
		paddingVertical: 5,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	roleText: {
		color: COLORS.textSecondary,
		fontSize: 11,
		fontWeight: '600',
	},
	trialBanner: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		gap: 9,
		marginHorizontal: 16,
		marginTop: 12,
		padding: 12,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.warningSoft,
		borderWidth: 1,
		borderColor: 'rgba(245, 158, 11, 0.28)',
	},
	trialBannerText: {
		flex: 1,
		color: '#fcd58c',
		fontSize: 12.5,
		lineHeight: 18,
	},
	section: {
		marginTop: 22,
		paddingHorizontal: 16,
	},
	sectionHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginBottom: 10,
	},
	sectionIcon: {
		width: 26,
		height: 26,
		borderRadius: 8,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	sectionTitle: {
		color: COLORS.text,
		fontSize: 15,
		fontWeight: '700',
	},
	card: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	activityRow: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 13,
		paddingVertical: 12,
		gap: 10,
	},
	activityIcon: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	activityLabel: {
		flex: 1,
		color: COLORS.textSecondary,
		fontSize: 13.5,
		fontWeight: '600',
	},
	activityValue: {
		color: COLORS.mutedLight,
		fontSize: 12,
		maxWidth: '52%',
		textAlign: 'right',
	},
	divider: {
		height: StyleSheet.hairlineWidth,
		backgroundColor: COLORS.border,
		marginHorizontal: 13,
	},
	dividerInset: {
		height: StyleSheet.hairlineWidth,
		backgroundColor: COLORS.border,
		marginLeft: 59,
		marginRight: 13,
	},
	linkRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 11,
		paddingHorizontal: 13,
		paddingVertical: 12,
	},
	rowPressed: {
		backgroundColor: COLORS.surfaceAlt,
	},
	linkIcon: {
		width: 38,
		height: 38,
		borderRadius: 11,
		alignItems: 'center',
		justifyContent: 'center',
	},
	linkText: {
		flex: 1,
	},
	linkTitle: {
		color: COLORS.text,
		fontSize: 14.5,
		fontWeight: '700',
	},
	linkSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 12,
		marginTop: 2,
	},
	preferencesHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginBottom: 10,
	},
	preferencesSectionHeader: {
		marginBottom: 0,
	},
	editLink: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		paddingHorizontal: 9,
		paddingVertical: 5,
		borderRadius: RADIUS.pill,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	editLinkText: {
		color: '#ff8a93',
		fontSize: 11.5,
		fontWeight: '700',
	},
	editLinkPressed: {
		opacity: 0.72,
	},
	preferencesBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 11,
		marginBottom: 10,
		padding: 13,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: 'rgba(229, 9, 26, 0.24)',
		overflow: 'hidden',
	},
	preferencesBannerPressed: {
		opacity: 0.82,
	},
	preferencesBannerIcon: {
		width: 38,
		height: 38,
		borderRadius: 12,
		backgroundColor: 'rgba(229, 9, 26, 0.2)',
		borderWidth: 1,
		borderColor: 'rgba(229, 9, 26, 0.28)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	preferencesBannerBody: {
		flex: 1,
		minWidth: 0,
	},
	preferencesBannerTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '800',
	},
	preferencesBannerText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		lineHeight: 16,
		marginTop: 2,
	},
	preferencesLiveRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		marginTop: 7,
	},
	preferencesLiveDot: {
		width: 7,
		height: 7,
		borderRadius: 3.5,
	},
	preferencesLiveText: {
		flex: 1,
		fontSize: 11,
		fontWeight: '700',
	},
	emptySettings: {
		color: COLORS.mutedLight,
		fontSize: 13,
		padding: 16,
		textAlign: 'center',
	},
	settingRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 13,
		paddingVertical: 11,
	},
	settingRowPressed: {
		backgroundColor: COLORS.surfaceAlt,
	},
	settingIcon: {
		width: 30,
		height: 30,
		borderRadius: 9,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	settingLabel: {
		flex: 1,
		color: COLORS.textSecondary,
		fontSize: 13.5,
		fontWeight: '600',
	},
	settingValue: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		fontWeight: '600',
		maxWidth: '46%',
		textAlign: 'right',
	},
	togglePill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	togglePillOn: {
		backgroundColor: COLORS.successSoft,
	},
	togglePillOff: {
		backgroundColor: COLORS.surfaceAlt,
	},
	toggleDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
	},
	toggleText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		fontWeight: '700',
	},
	toggleTextOn: {
		color: '#4ade80',
	},
	signOutSection: {
		marginTop: 26,
		paddingHorizontal: 16,
	},
	signOutHint: {
		color: COLORS.muted,
		fontSize: 11.5,
		textAlign: 'center',
		marginTop: 10,
		lineHeight: 16,
	},
});
