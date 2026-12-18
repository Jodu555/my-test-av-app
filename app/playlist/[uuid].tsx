import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { ConfirmModal } from '@/components/ConfirmModal';
import { PlaylistFormModal } from '@/components/PlaylistFormModal';
import { SeriesCard } from '@/components/SeriesCard';
import { StackHeader } from '@/components/StackHeader';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import useStore from '@/hooks/useStore';
import { formatDate } from '@/lib/format';
import type { FrontendSeries } from '@/types';

export default function PlaylistDetailScreen() {
	const router = useRouter();
	const { width } = useWindowDimensions();
	const params = useLocalSearchParams<{ uuid?: string | string[] }>();
	const playlistUUID = Array.isArray(params.uuid) ? params.uuid[0] : params.uuid ?? '';

	const playlists = useStore((state) => state.playlists);
	const playlistsLoaded = useStore((state) => state.playlistsLoaded);
	const playlistsLoading = useStore((state) => state.playlistsLoading);
	const playlistsError = useStore((state) => state.playlistsError);
	const fetchPlaylists = useStore((state) => state.fetchPlaylists);
	const updatePlaylist = useStore((state) => state.updatePlaylist);
	const deletePlaylist = useStore((state) => state.deletePlaylist);
	const removeFromPlaylist = useStore((state) => state.removeFromPlaylist);
	const seriesByUUID = useStore((state) => state.seriesByUUID);
	const seriesLoading = useStore((state) => state.seriesLoading);
	const seriesError = useStore((state) => state.seriesError);
	const fetchSeries = useStore((state) => state.fetchSeries);

	const playlist = playlists.find((item) => item.UUID === playlistUUID);

	const [editOpen, setEditOpen] = useState(false);
	const [editLoading, setEditLoading] = useState(false);
	const [editError, setEditError] = useState('');

	const [deleteOpen, setDeleteOpen] = useState(false);
	const [deleteLoading, setDeleteLoading] = useState(false);
	const [deleteError, setDeleteError] = useState('');

	const [actionError, setActionError] = useState('');

	useEffect(() => {
		fetchPlaylists();
		fetchSeries();
	}, [fetchPlaylists, fetchSeries]);

	const resolvedSeries = useMemo(() => {
		if (!playlist) return [] as FrontendSeries[];
		return playlist.items
			.map((uuid) => seriesByUUID[uuid])
			.filter((series): series is FrontendSeries => Boolean(series));
	}, [playlist, seriesByUUID]);

	const handleEdit = async (name: string, description: string) => {
		if (!playlist || editLoading) return;
		setEditLoading(true);
		setEditError('');
		const result = await updatePlaylist(playlist.UUID, name, description);
		setEditLoading(false);
		if (!result.ok) {
			setEditError(result.error || 'Could not update playlist.');
			return;
		}
		setEditOpen(false);
	};

	const handleDelete = async () => {
		if (!playlist || deleteLoading) return;
		setDeleteLoading(true);
		setDeleteError('');
		const result = await deletePlaylist(playlist.UUID);
		setDeleteLoading(false);
		if (!result.ok) {
			setDeleteError(result.error || 'Could not delete playlist.');
			return;
		}
		setDeleteOpen(false);
		router.dismissTo('/playlists');
	};

	const handleRemove = async (seriesUUID: string) => {
		if (!playlist) return;
		setActionError('');
		const result = await removeFromPlaylist(playlist.UUID, seriesUUID);
		if (!result.ok) setActionError(result.error || 'Could not remove this title.');
	};

	const cardWidth = Math.max(130, Math.floor((width - 32 - 12) / 2));

	const showInitialLoading =
		(!playlistsLoaded && playlistsLoading) || (!playlist && !playlistsLoaded && !playlistsError);
	const showInitialError = !playlistsLoaded && !playlistsLoading && !!playlistsError;

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader
					title="Playlist"
					right={
						playlist ? (
							<>
								<IconButton
									name="create-outline"
									variant="surface"
									containerSize={36}
									size={18}
									accessibilityLabel="Edit playlist"
									onPress={() => {
										setEditError('');
										setEditOpen(true);
									}}
								/>
								<IconButton
									name="trash-outline"
									variant="danger"
									containerSize={36}
									size={18}
									accessibilityLabel="Delete playlist"
									onPress={() => {
										setDeleteError('');
										setDeleteOpen(true);
									}}
								/>
							</>
						) : null
					}
				/>

				{showInitialLoading ? (
					<LoadingView message="Loading playlist…" />
				) : showInitialError ? (
					<ErrorView
						title="Could not load playlist"
						message={playlistsError}
						onRetry={() => fetchPlaylists(true)}
					/>
				) : !playlist ? (
					<EmptyState
						icon="list-outline"
						title="Playlist not found"
						description="This playlist may have been deleted or is not available on your account."
						actionLabel="Back to playlists"
						actionIcon="arrow-back-outline"
						onAction={() => router.dismissTo('/playlists')}
					/>
				) : (
					<ScrollView
						style={styles.flex}
						contentContainerStyle={styles.scroll}
						showsVerticalScrollIndicator={false}
					>
						<View style={styles.hero}>
							<View style={styles.heroIcon}>
								<Ionicons name="list" size={22} color={COLORS.accent} />
							</View>
							<Text style={styles.title}>{playlist.name}</Text>
							{playlist.description ? (
								<Text style={styles.description}>{playlist.description}</Text>
							) : null}
							<View style={styles.metaRow}>
								<View style={styles.metaChip}>
									<Ionicons name="film-outline" size={13} color={COLORS.textSecondary} />
									<Text style={styles.metaText}>
										{playlist.items.length}{' '}
										{playlist.items.length === 1 ? 'title' : 'titles'}
									</Text>
								</View>
								<Text style={styles.metaDate}>
									Created {formatDate(playlist.created_at)}
								</Text>
							</View>
						</View>

						{actionError ? (
							<View style={styles.errorBanner}>
								<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
								<Text style={styles.errorText}>{actionError}</Text>
								<Pressable
									accessibilityRole="button"
									accessibilityLabel="Dismiss error"
									hitSlop={8}
									onPress={() => setActionError('')}
								>
									<Ionicons name="close" size={17} color="#ff8a93" />
								</Pressable>
							</View>
						) : null}

						{playlist.items.length === 0 ? (
							<View style={styles.emptyCard}>
								<View style={styles.emptyIcon}>
									<Ionicons name="add-circle-outline" size={30} color={COLORS.mutedLight} />
								</View>
								<Text style={styles.emptyTitle}>This playlist is empty</Text>
								<Text style={styles.emptyText}>
									Add series from Home, Browse or a franchise page using the + button on
									any poster.
								</Text>
								<Button
									title="Browse titles"
									icon="compass-outline"
									variant="primary"
									onPress={() => router.dismissTo('/browse')}
									style={styles.emptyButton}
								/>
							</View>
						) : resolvedSeries.length === 0 ? (
							seriesLoading ? (
								<LoadingView compact message="Loading titles…" />
							) : (
								<EmptyState
									icon="alert-circle-outline"
									title="Titles unavailable"
									description={
										seriesError ||
										'The series saved in this playlist could not be loaded from the library.'
									}
									actionLabel="Reload library"
									actionIcon="refresh"
									onAction={() => fetchSeries(true)}
								/>
							)
						) : (
							<View style={styles.grid}>
								{resolvedSeries.map((series) => (
									<SeriesCard
										key={series.UUID}
										series={series}
										width={cardWidth}
										onPress={() =>
											router.push({
												pathname: '/watch/[uuid]',
												params: { uuid: series.UUID, playlist: playlist.UUID },
											})
										}
										onRemove={() => handleRemove(series.UUID)}
									/>
								))}
							</View>
						)}
					</ScrollView>
				)}
			</SafeAreaView>

			<PlaylistFormModal
				visible={editOpen}
				title="Edit playlist"
				subtitle="Update the name or description of this collection."
				submitLabel="Save changes"
				initialName={playlist?.name ?? ''}
				initialDescription={playlist?.description ?? ''}
				loading={editLoading}
				error={editError}
				onClose={() => {
					if (!editLoading) {
						setEditOpen(false);
						setEditError('');
					}
				}}
				onSubmit={handleEdit}
			/>

			<ConfirmModal
				visible={deleteOpen}
				title="Delete playlist?"
				message={
					playlist
						? `"${playlist.name}" and its ${playlist.items.length} saved ${
								playlist.items.length === 1 ? 'title' : 'titles'
							} will be removed. Your watch history is not affected.`
						: ''
				}
				confirmLabel="Delete playlist"
				destructive
				icon="trash-outline"
				loading={deleteLoading}
				error={deleteError}
				onCancel={() => {
					if (!deleteLoading) {
						setDeleteOpen(false);
						setDeleteError('');
					}
				}}
				onConfirm={handleDelete}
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
	scroll: {
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 40,
	},
	hero: {
		marginBottom: 22,
	},
	heroIcon: {
		width: 46,
		height: 46,
		borderRadius: 14,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 13,
	},
	title: {
		color: COLORS.text,
		fontSize: 27,
		fontWeight: '800',
		letterSpacing: -0.4,
		lineHeight: 33,
	},
	description: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 21,
		marginTop: 8,
	},
	metaRow: {
		flexDirection: 'row',
		alignItems: 'center',
		flexWrap: 'wrap',
		gap: 10,
		marginTop: 12,
	},
	metaChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		backgroundColor: COLORS.surface,
		borderRadius: 999,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 10,
		paddingVertical: 5,
	},
	metaText: {
		color: COLORS.textSecondary,
		fontSize: 12,
		fontWeight: '600',
	},
	metaDate: {
		color: COLORS.muted,
		fontSize: 12,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.accentSoft,
		borderRadius: RADIUS.sm,
		paddingHorizontal: 11,
		paddingVertical: 9,
		marginBottom: 14,
	},
	errorText: {
		color: '#ff8a93',
		fontSize: 12.5,
		flex: 1,
		lineHeight: 17,
	},
	emptyCard: {
		backgroundColor: COLORS.surface,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		paddingHorizontal: 24,
		paddingVertical: 32,
	},
	emptyIcon: {
		width: 64,
		height: 64,
		borderRadius: 32,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 14,
	},
	emptyTitle: {
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '800',
	},
	emptyText: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		lineHeight: 20,
		textAlign: 'center',
		marginTop: 7,
	},
	emptyButton: {
		marginTop: 18,
		minWidth: 170,
	},
	grid: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 12,
	},
});
