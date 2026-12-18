import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { GlobalSearchButton } from '@/components/GlobalSearch';
import { useCallback, useEffect, useState } from 'react';
import {
	FlatList,
	Pressable,
	RefreshControl,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/theme';
import { PlaylistFormModal } from '@/components/PlaylistFormModal';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import useStore from '@/hooks/useStore';
import { formatDate } from '@/lib/format';
import { seriesCoverUrl } from '@/lib/media';
import type { FrontendPlaylist } from '@/types';

export default function PlaylistsScreen() {
	const router = useRouter();
	const playlists = useStore((state) => state.playlists);
	const playlistsLoading = useStore((state) => state.playlistsLoading);
	const playlistsError = useStore((state) => state.playlistsError);
	const playlistsLoaded = useStore((state) => state.playlistsLoaded);
	const fetchPlaylists = useStore((state) => state.fetchPlaylists);
	const createPlaylist = useStore((state) => state.createPlaylist);
	const seriesByUUID = useStore((state) => state.seriesByUUID);
	const authToken = useStore((state) => state.authToken);
	const fetchSeries = useStore((state) => state.fetchSeries);

	const [refreshing, setRefreshing] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);
	const [creating, setCreating] = useState(false);
	const [createError, setCreateError] = useState('');

	useEffect(() => {
		fetchPlaylists();
		fetchSeries();
	}, [fetchPlaylists, fetchSeries]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await Promise.all([fetchPlaylists(true), fetchSeries()]);
		setRefreshing(false);
	}, [fetchPlaylists, fetchSeries]);

	const handleCreate = async (name: string, description: string) => {
		if (creating) return;
		setCreating(true);
		setCreateError('');
		const result = await createPlaylist(name, description);
		setCreating(false);
		if (!result.ok) {
			setCreateError(result.error || 'Could not create playlist.');
			return;
		}
		setCreateOpen(false);
		if (result.playlistUUID) {
			router.push({
				pathname: '/playlist/[uuid]',
				params: { uuid: result.playlistUUID },
			});
		}
	};

	const closeCreateModal = () => {
		if (creating) return;
		setCreateOpen(false);
		setCreateError('');
	};

	const renderItem = ({ item }: { item: FrontendPlaylist }) => {
		const resolvedSeries = item.items
			.map((uuid) => seriesByUUID[uuid])
			.filter(Boolean)
			.slice(0, 3);
		const count = item.items.length;

		return (
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={`Open playlist ${item.name}`}
				onPress={() =>
					router.push({ pathname: '/playlist/[uuid]', params: { uuid: item.UUID } })
				}
				style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
			>
				{resolvedSeries.length > 0 ? (
					<View style={styles.thumbStack}>
						{resolvedSeries.map((series, index) => (
							<Image
								key={series.UUID}
								source={{ uri: seriesCoverUrl(series, authToken) }}
								style={[
									styles.thumb,
									{ left: index * 7, top: index * 6, zIndex: index },
								]}
								contentFit="cover"
								transition={150}
							/>
						))}
					</View>
				) : (
					<View style={styles.iconBox}>
						<Ionicons name="list" size={25} color={COLORS.accent} />
					</View>
				)}

				<View style={styles.cardBody}>
					<Text style={styles.cardTitle} numberOfLines={1}>
						{item.name}
					</Text>
					{item.description ? (
						<Text style={styles.cardDescription} numberOfLines={2}>
							{item.description}
						</Text>
					) : null}
					<View style={styles.metaRow}>
						<View style={styles.metaChip}>
							<Ionicons name="film-outline" size={12} color={COLORS.mutedLight} />
							<Text style={styles.metaText}>
								{count} {count === 1 ? 'title' : 'titles'}
							</Text>
						</View>
						<Text style={styles.metaDate}>Created {formatDate(item.created_at)}</Text>
					</View>
				</View>

				<Ionicons name="chevron-forward" size={19} color={COLORS.muted} />
			</Pressable>
		);
	};

	const initialLoading =
		playlists.length === 0 && !playlistsError && (!playlistsLoaded || playlistsLoading);
	const initialError =
		playlists.length === 0 && !playlistsLoading && !playlistsLoaded && !!playlistsError;

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['top']}>
				<View style={styles.header}>
					<View style={styles.headerRow}>
						<View style={styles.headerText}>
							<Text style={styles.title}>Playlists</Text>
							<Text style={styles.subtitle}>
								{playlists.length > 0
									? `${playlists.length} ${playlists.length === 1 ? 'collection' : 'collections'} ready to watch`
									: 'Group your favorites into collections'}
							</Text>
						</View>
						<GlobalSearchButton />
						<IconButton
							name="add"
							variant="accent"
							containerSize={44}
							size={24}
							accessibilityLabel="Create playlist"
							onPress={() => {
								setCreateError('');
								setCreateOpen(true);
							}}
						/>
					</View>
				</View>

				{initialLoading ? (
					<LoadingView message="Loading playlists…" />
				) : initialError ? (
					<ErrorView
						title="Could not load playlists"
						message={playlistsError}
						onRetry={() => fetchPlaylists(true)}
					/>
				) : (
					<FlatList
						data={playlists}
						keyExtractor={(item) => item.UUID}
						renderItem={renderItem}
						showsVerticalScrollIndicator={false}
						contentContainerStyle={[
							styles.listContent,
							playlists.length === 0 && styles.emptyContent,
						]}
						refreshControl={
							<RefreshControl
								refreshing={refreshing}
								onRefresh={handleRefresh}
								tintColor={COLORS.accent}
								colors={[COLORS.accent]}
								progressBackgroundColor={COLORS.surface}
							/>
						}
						ListHeaderComponent={
							playlistsError && playlists.length > 0 ? (
								<View style={styles.inlineError}>
									<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
									<Text style={styles.inlineErrorText}>{playlistsError}</Text>
									<Button
										title="Retry"
										variant="secondary"
										size="sm"
										onPress={() => fetchPlaylists(true)}
									/>
								</View>
							) : null
						}
						ListEmptyComponent={
							<EmptyState
								icon="list-outline"
								title="No playlists yet"
								description="Create a playlist to keep series you want to watch together. You can add titles from Home, Browse and franchise pages."
								actionLabel="Create playlist"
								actionIcon="add"
								onAction={() => {
									setCreateError('');
									setCreateOpen(true);
								}}
							/>
						}
					/>
				)}
			</SafeAreaView>

			<PlaylistFormModal
				visible={createOpen}
				title="New playlist"
				subtitle="Give your collection a name. You can add titles right after."
				submitLabel="Create playlist"
				loading={creating}
				error={createError}
				onClose={closeCreateModal}
				onSubmit={handleCreate}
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
	header: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 8,
	},
	headerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	headerText: {
		flex: 1,
		paddingRight: 12,
	},
	title: {
		color: COLORS.text,
		fontSize: 28,
		fontWeight: '800',
		letterSpacing: -0.4,
	},
	subtitle: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		marginTop: 4,
	},
	listContent: {
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 36,
	},
	emptyContent: {
		flexGrow: 1,
	},
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: COLORS.surface,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 13,
		marginBottom: 12,
		gap: 12,
	},
	cardPressed: {
		opacity: 0.78,
	},
	thumbStack: {
		width: 66,
		height: 88,
	},
	thumb: {
		position: 'absolute',
		width: 46,
		height: 68,
		borderRadius: 9,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.borderStrong,
	},
	iconBox: {
		width: 64,
		height: 80,
		borderRadius: 14,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	cardBody: {
		flex: 1,
	},
	cardTitle: {
		color: COLORS.text,
		fontSize: 16.5,
		fontWeight: '800',
	},
	cardDescription: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 17,
		marginTop: 3,
	},
	metaRow: {
		flexDirection: 'row',
		alignItems: 'center',
		flexWrap: 'wrap',
		gap: 8,
		marginTop: 8,
	},
	metaChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: 999,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	metaText: {
		color: COLORS.textSecondary,
		fontSize: 11.5,
		fontWeight: '600',
	},
	metaDate: {
		color: COLORS.muted,
		fontSize: 11.5,
	},
	inlineError: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.accentSoft,
		borderRadius: 12,
		padding: 10,
		marginBottom: 12,
	},
	inlineErrorText: {
		color: '#ff8a93',
		fontSize: 12.5,
		flex: 1,
		lineHeight: 17,
	},
});
