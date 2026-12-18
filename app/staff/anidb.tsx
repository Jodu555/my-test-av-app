import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
	ActivityIndicator,
	Modal,
	Pressable,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StackHeader } from '@/components/StackHeader';
import { ConfirmModal } from '@/components/ConfirmModal';
import { API_URL } from '@/constants/config';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Role } from '@/types';

interface RawAnime {
	ID: number;
	name?: string;
	coverImage?: string;
	totalEpisodes?: number;
	lastScraped?: number;
	groups?: {
		name: string;
		state?: string;
		highestEpisodeCount?: string | number;
		languages?: string[];
	}[];
}

interface AnimeGroup {
	name: string;
	state: string;
	highestEpisodeCount: string;
	languages: string[];
}

interface AnimeItem {
	loading: boolean;
	ID: number;
	name: string;
	coverImage: string;
	totalEpisodes: number;
	lastScraped: number;
	groups: AnimeGroup[];
}

const LANGUAGE_KEYS = ['GerSub', 'EngDub', 'GerDub', 'EngSub'];

function transformAnime(raw: RawAnime, token: string): AnimeItem {
	const hasDub: string[] = [];
	const groups: AnimeGroup[] = (raw.groups ?? [])
		.map((group) => {
			const languages = (group.languages ?? [])
				.map((line) => {
					const match = /(audio|subtitle)\s*\|\s*language:\s*(.+)/i.exec(line);
					if (!match) return undefined;
					const type = match[1].toLowerCase();
					const lang = match[2].trim().toLowerCase();
					if (type === 'audio' && lang === 'german') return 'GerDub';
					if (type === 'audio' && lang === 'english') return 'EngDub';
					if (type === 'subtitle' && lang === 'german') return 'GerSub';
					if (type === 'subtitle' && lang === 'english') return 'EngSub';
					return undefined;
				})
				.filter((value) => value !== undefined);
			return {
				name: group.name,
				state: group.state ?? '',
				highestEpisodeCount: String(group.highestEpisodeCount ?? '—'),
				languages: [...new Set(languages)],
			};
		})
		.filter((group) => group.languages.some((lang) => LANGUAGE_KEYS.includes(lang)))
		.filter((group) => {
			if (group.languages.includes('GerDub')) {
				if (hasDub.includes('GerDub')) return false;
				hasDub.push('GerDub');
				return true;
			}
			if (group.languages.includes('EngDub')) {
				if (hasDub.includes('EngDub')) return false;
				hasDub.push('EngDub');
				return true;
			}
			return true;
		});

	let coverImage = raw.coverImage ?? '';
	if (coverImage) {
		try {
			const { pathname } = new URL(coverImage, API_URL);
			coverImage = `${API_URL}${pathname}?auth-token=${encodeURIComponent(token)}`;
		} catch {
			coverImage = '';
		}
	}

	return {
		loading: false,
		ID: raw.ID,
		name: raw.name || `AniDB #${raw.ID}`,
		coverImage,
		totalEpisodes: Number(raw.totalEpisodes) || 0,
		lastScraped: Number(raw.lastScraped) || 0,
		groups,
	};
}

export default function StaffAnidbScreen() {
	const user = useStore((state) => state.user);
	const authToken = useStore((state) => state.authToken);
	const role = typeof user?.role === 'number' ? user.role : Role.User;
	const canManage = role >= Role.Mod;

	const [ids, setIds] = useState<number[]>([]);
	const [animes, setAnimes] = useState<AnimeItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState('');
	const [notice, setNotice] = useState('');
	const [busyID, setBusyID] = useState<number | 'all' | null>(null);
	const [addOpen, setAddOpen] = useState(false);
	const [addValue, setAddValue] = useState('');
	const [addError, setAddError] = useState('');
	const [deleting, setDeleting] = useState<number | null>(null);
	const generation = useRef(0);

	const fetchAnime = async (id: number, token: string): Promise<AnimeItem> => {
		const raw = await apiRequest<RawAnime>(`/anidb/anime/${id}`, { token });
		return transformAnime(raw, token);
	};

	const load = useCallback(async () => {
		const request = ++generation.current;
		const current = () => generation.current === request && useStore.getState().authToken === authToken;
		if (!canManage) {
			setLoading(false);
			return;
		}
		setError('');
		setNotice('');
		try {
			const rawIds = await apiRequest<number[]>('/anidb/list', { token: authToken });
			if (!current()) return;
			const list = Array.isArray(rawIds) ? rawIds.map(Number).filter(Number.isFinite) : [];
			setIds(list);
			setLoading(false);
			setAnimes(
				list.map((id) => ({
					loading: true,
					ID: id,
					name: '',
					coverImage: '',
					totalEpisodes: 0,
					lastScraped: 0,
					groups: [],
				})),
			);
			if (list.length === 0) {
				setNotice('No AniDB entries are currently queued.');
				return;
			}
			// Keep backend load modest while still resolving entries progressively.
			for (const id of list) {
				if (!current()) return;
				try {
					const anime = await fetchAnime(id, authToken);
					if (!current()) return;
					setAnimes((current) =>
						current.map((item) => (item.ID === id ? anime : item)),
					);
				} catch (itemError) {
					if (!current()) return;
					setAnimes((current) =>
						current.map((item) =>
							item.ID === id
								? { ...item, loading: false, name: `AniDB #${id} (failed)` }
								: item,
						),
					);
					setNotice(
						getErrorMessage(itemError, `Could not load AniDB entry ${id}.`),
					);
				}
			}
		} catch (loadError) {
			if (!current()) return;
			setError(getErrorMessage(loadError, 'Could not load the AniDB queue.'));
			setIds([]);
			setAnimes([]);
		} finally {
			if (current()) setLoading(false);
		}
	}, [authToken, canManage]);

	useEffect(() => {
		void load();
		const cancel = () => { generation.current += 1; };
		return cancel;
	}, [load]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await load();
		setRefreshing(false);
	}, [load]);

	const refetchAnime = async (id: number) => {
		if (busyID !== null) return;
		setBusyID(id);
		setError('');
		setNotice('');
		try {
			await apiRequest(`/anidb/refetch/${id}`, { token: authToken });
			await load();
			setNotice(`AniDB entry ${id} was refetched.`);
		} catch (refetchError) {
			setError(getErrorMessage(refetchError, `Could not refetch AniDB entry ${id}.`));
		} finally {
			setBusyID(null);
		}
	};

	const deleteAnime = async (id: number) => {
		if (busyID !== null) return;
		setBusyID(id);
		setError('');
		setNotice('');
		try {
			await apiRequest(`/anidb/anime/${id}/delete`, { token: authToken });
			setIds((current) => current.filter((value) => value !== id));
			setAnimes((current) => current.filter((item) => item.ID !== id));
			setNotice(`AniDB entry ${id} was removed.`);
		} catch (deleteError) {
			setError(getErrorMessage(deleteError, `Could not delete AniDB entry ${id}.`));
		} finally {
			setBusyID(null);
		}
	};

	const refetchAll = async () => {
		if (busyID !== null) return;
		setBusyID('all');
		setError('');
		setNotice('');
		try {
			await apiRequest('/anidb/refetch/', { token: authToken });
			await load();
			setNotice('All queued AniDB entries were refetched.');
		} catch (refetchError) {
			setError(
				getErrorMessage(refetchError, 'Could not refetch the AniDB queue.'),
			);
		} finally {
			setBusyID(null);
		}
	};

	const submitAdd = async () => {
		const trimmed = addValue.trim();
		if (!trimmed || !/^\d+$/.test(trimmed)) {
			setAddError('Enter a numeric AniDB ID.');
			return;
		}
		const id = Number(trimmed);
		if (!Number.isSafeInteger(id) || id < 1) {
			setAddError('Enter a valid positive AniDB ID.');
			return;
		}
		if (ids.includes(id)) {
			setAddError('This AniDB ID is already queued.');
			return;
		}
		setAddError('');
		setAddOpen(false);
		setAddValue('');
		setIds((current) => [...current, id]);
		const pending: AnimeItem = {
			loading: true,
			ID: id,
			name: '',
			coverImage: '',
			totalEpisodes: 0,
			lastScraped: 0,
			groups: [],
		};
		setAnimes((current) => [...current, pending]);
		try {
			const anime = await fetchAnime(id, authToken);
			setAnimes((current) =>
				current.map((item) => (item.ID === id ? anime : item)),
			);
			setNotice(`AniDB entry ${id} was added to the queue.`);
		} catch (addItemError) {
			setAnimes((current) => current.filter((item) => item.ID !== id));
			setIds((current) => current.filter((value) => value !== id));
			setNotice(
				getErrorMessage(addItemError, `Could not load AniDB entry ${id}.`),
			);
		}
	};

	if (!canManage) {
		return (
			<View style={styles.root}>
				<SafeAreaView style={styles.flex} edges={['bottom']}>
					<StackHeader title="AniDB queue" />
					<EmptyState
						icon="lock-closed-outline"
						title="Moderator access required"
						description="The AniDB queue is only available to moderators and administrators."
					/>
				</SafeAreaView>
			</View>
		);
	}

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader
					title="AniDB queue"
					right={
						<Button
							title="Add"
							variant="secondary"
							size="sm"
							icon="add"
							onPress={() => {
								setAddError('');
								setAddOpen(true);
							}}
						/>
					}
				/>
				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.content}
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
					<View style={styles.introRow}>
						<Text style={styles.introText}>
							{animes.length} {animes.length === 1 ? 'entry' : 'entries'} queued
						</Text>
						<Button
							title="Refetch all"
							variant="outline"
							size="sm"
							icon="refresh-outline"
							loading={busyID === 'all'}
							disabled={busyID !== null || animes.length === 0}
							onPress={refetchAll}
						/>
					</View>

					{notice ? (
						<View style={styles.noticeBanner}>
							<Ionicons
								name="information-circle-outline"
								size={17}
								color={COLORS.info}
							/>
							<Text style={styles.noticeText}>{notice}</Text>
						</View>
					) : null}
					{error ? (
						<View style={styles.errorBanner}>
							<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
							<Text style={styles.errorText}>{error}</Text>
						</View>
					) : null}

					{loading ? (
						<LoadingView message="Loading AniDB queue…" />
					) : error && animes.length === 0 ? (
						<ErrorView
							title="Could not load the AniDB queue"
							message={error}
							onRetry={load}
						/>
					) : animes.length === 0 ? (
						<EmptyState
							icon="cloud-download-outline"
							title="No AniDB entries"
							description="Add an AniDB ID to start scraping metadata for an upcoming title."
							actionLabel="Add entry"
							actionIcon="add"
							onAction={() => {
								setAddError('');
								setAddOpen(true);
							}}
						/>
					) : (
						<View style={styles.list}>
							{animes.map((anime) => (
								<View key={anime.ID} style={styles.card}>
									<View style={styles.coverWrap}>
										{anime.coverImage ? (
											<Image
												source={{ uri: anime.coverImage }}
												style={styles.cover}
												contentFit="cover"
												transition={180}
												cachePolicy="disk"
											/>
										) : (
											<Ionicons
												name="image-outline"
												size={24}
												color={COLORS.muted}
											/>
										)}
									</View>
									<View style={styles.cardBody}>
										<View style={styles.cardHeader}>
											<Text style={styles.animeName} numberOfLines={2}>
												{anime.loading ? 'Loading…' : anime.name}
											</Text>
											<Text style={styles.episodeCount}>
												{anime.totalEpisodes} ep
											</Text>
										</View>
										<Text style={styles.animeMeta} numberOfLines={1}>
											ID {anime.ID}
											{anime.lastScraped
												? ` · ${formatDateTime(anime.lastScraped)}`
												: ''}
										</Text>

										{anime.loading ? (
											<View style={styles.loadingRow}>
												<ActivityIndicator size="small" color={COLORS.accent} />
												<Text style={styles.loadingText}>
													Fetching metadata…
												</Text>
											</View>
										) : anime.groups.length === 0 ? (
											<Text style={styles.noLanguages}>No languages found</Text>
										) : (
											<View style={styles.groupList}>
												{anime.groups.map((group) => (
													<View key={group.name} style={styles.groupRow}>
														<Text
															style={styles.groupName}
															numberOfLines={1}
														>
															{group.name}
														</Text>
														<View style={styles.langRow}>
															{group.languages.map((lang) => (
																<View
																	key={lang}
																	style={[
																		styles.langPill,
																		lang.includes('Dub')
																			? styles.langPillDub
																			: styles.langPillSub,
																	]}
																>
																	<Text style={styles.langPillText}>
																		{lang}
																	</Text>
																</View>
															))}
															<Text style={styles.groupCount}>
																{group.highestEpisodeCount}
															</Text>
														</View>
													</View>
												))}
											</View>
										)}

										<View style={styles.cardActions}>
											<Button
												title="Refetch"
												variant="secondary"
												size="sm"
												icon="refresh-outline"
												loading={busyID === anime.ID}
												disabled={busyID !== null}
												onPress={() => refetchAnime(anime.ID)}
											/>
											<Button
												title="Delete"
												variant="danger"
												size="sm"
												icon="trash-outline"
												disabled={busyID !== null}
												onPress={() => setDeleting(anime.ID)}
											/>
										</View>
									</View>
								</View>
							))}
						</View>
					)}
				</ScrollView>
			</SafeAreaView>

			<ConfirmModal visible={deleting !== null} title="Delete AniDB entry?"
				message={`Remove AniDB #${deleting} from the shared queue?`} destructive confirmLabel="Delete"
				onCancel={() => setDeleting(null)} onConfirm={() => {
					if (deleting !== null) void deleteAnime(deleting);
					setDeleting(null);
				}} />
			<Modal
				visible={addOpen}
				transparent
				animationType="fade"
				statusBarTranslucent
				onRequestClose={() => setAddOpen(false)}
			>
				<View style={styles.modalOverlay}>
					<Pressable
						style={StyleSheet.absoluteFill}
						onPress={() => setAddOpen(false)}
					/>
					<View style={styles.modalCard}>
						<View style={styles.modalIcon}>
							<Ionicons name="cloud-download-outline" size={22} color={COLORS.accent} />
						</View>
						<Text style={styles.modalTitle}>Add AniDB entry</Text>
						<Text style={styles.modalText}>
							Enter the numeric AniDB ID of the anime you want to queue for
							scraping.
						</Text>
						<TextInput
							value={addValue}
							onChangeText={(value) => {
								setAddValue(value);
								setAddError('');
							}}
							placeholder="e.g. 12345"
							placeholderTextColor={COLORS.muted}
							keyboardType="number-pad"
							style={styles.modalInput}
							selectionColor={COLORS.accent}
							autoFocus
						/>
						{addError ? <Text style={styles.modalError}>{addError}</Text> : null}
						<View style={styles.modalActions}>
							<Button
								title="Cancel"
								variant="secondary"
								onPress={() => setAddOpen(false)}
								style={styles.modalButton}
							/>
							<Button
								title="Add entry"
								variant="primary"
								onPress={submitAdd}
								style={styles.modalButton}
							/>
						</View>
					</View>
				</View>
			</Modal>
		</View>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: COLORS.bg },
	flex: { flex: 1 },
	content: { padding: 16, paddingBottom: 44 },
	introRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10,
		marginBottom: 12,
	},
	introText: { color: COLORS.mutedLight, fontSize: 12.5, fontWeight: '600' },
	noticeBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 11,
		marginBottom: 10,
	},
	noticeText: { color: COLORS.textSecondary, fontSize: 12.5, flex: 1 },
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: 'rgba(255,107,118,0.3)',
		padding: 11,
		marginBottom: 10,
	},
	errorText: { color: '#ff9aa2', fontSize: 12.5, flex: 1 },
	list: { gap: 12 },
	card: {
		flexDirection: 'row',
		gap: 12,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	coverWrap: {
		width: 84,
		minHeight: 140,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
	},
	cover: { width: '100%', height: '100%' },
	cardBody: { flex: 1, padding: 12, paddingLeft: 0 },
	cardHeader: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		justifyContent: 'space-between',
		gap: 8,
	},
	animeName: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: '800', lineHeight: 18 },
	episodeCount: { color: COLORS.mutedLight, fontSize: 11, fontWeight: '700' },
	animeMeta: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
	loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
	loadingText: { color: COLORS.mutedLight, fontSize: 12 },
	noLanguages: { color: COLORS.muted, fontSize: 12, marginTop: 10 },
	groupList: { gap: 7, marginTop: 10 },
	groupRow: { gap: 4 },
	groupName: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
	langRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
	langPill: { borderRadius: RADIUS.pill, paddingHorizontal: 7, paddingVertical: 2 },
	langPillDub: { backgroundColor: 'rgba(74,222,128,0.14)' },
	langPillSub: { backgroundColor: 'rgba(96,165,250,0.14)' },
	langPillText: { color: COLORS.textSecondary, fontSize: 9.5, fontWeight: '800' },
	groupCount: { color: COLORS.muted, fontSize: 10, marginLeft: 2 },
	cardActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
	modalOverlay: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 22,
	},
	modalCard: {
		width: '100%',
		maxWidth: 420,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 20,
	},
	modalIcon: {
		width: 44,
		height: 44,
		borderRadius: 14,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 12,
	},
	modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
	modalText: { color: COLORS.mutedLight, fontSize: 13, lineHeight: 19, marginTop: 6 },
	modalInput: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: COLORS.border,
		color: COLORS.text,
		fontSize: 15,
		paddingHorizontal: 12,
		paddingVertical: 11,
		marginTop: 14,
	},
	modalError: { color: '#ff9aa2', fontSize: 12, marginTop: 7 },
	modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
	modalButton: { flex: 1 },
});
