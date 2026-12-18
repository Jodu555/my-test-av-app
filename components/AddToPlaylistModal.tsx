import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Modal,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import useStore from '@/hooks/useStore';

interface AddToPlaylistModalProps {
	visible: boolean;
	seriesUUID: string | null;
	seriesTitle?: string;
	onClose: () => void;
}

export function AddToPlaylistModal({
	visible,
	seriesUUID,
	seriesTitle,
	onClose,
}: AddToPlaylistModalProps) {
	const insets = useSafeAreaInsets();
	const playlists = useStore((state) => state.playlists);
	const playlistsLoading = useStore((state) => state.playlistsLoading);
	const playlistsError = useStore((state) => state.playlistsError);
	const playlistsLoaded = useStore((state) => state.playlistsLoaded);
	const fetchPlaylists = useStore((state) => state.fetchPlaylists);
	const createPlaylist = useStore((state) => state.createPlaylist);
	const addToPlaylist = useStore((state) => state.addToPlaylist);
	const removeFromPlaylist = useStore((state) => state.removeFromPlaylist);

	const [error, setError] = useState('');
	const [busyUUID, setBusyUUID] = useState<string | null>(null);
	const [showCreate, setShowCreate] = useState(false);
	const [creating, setCreating] = useState(false);
	const [name, setName] = useState('');
	const [description, setDescription] = useState('');
	const [nameError, setNameError] = useState<string | undefined>();
	const [descriptionError, setDescriptionError] = useState<string | undefined>();

	useEffect(() => {
		if (!visible) return;
		setError('');
		setBusyUUID(null);
		setShowCreate(false);
		setCreating(false);
		setName('');
		setDescription('');
		setNameError(undefined);
		setDescriptionError(undefined);
		if (seriesUUID) fetchPlaylists(true);
	}, [visible, seriesUUID, fetchPlaylists]);

	const handleToggle = async (playlistUUID: string, isAdded: boolean) => {
		if (!seriesUUID || busyUUID) return;
		setError('');
		setBusyUUID(playlistUUID);
		const result = isAdded
			? await removeFromPlaylist(playlistUUID, seriesUUID)
			: await addToPlaylist(playlistUUID, seriesUUID);
		if (!result.ok) setError(result.error || 'Could not update playlist.');
		setBusyUUID(null);
	};

	const handleCreate = async () => {
		if (!seriesUUID || creating) return;
		const trimmedName = name.trim();
		const trimmedDescription = description.trim();
		let valid = true;
		if (trimmedName.length < 3 || trimmedName.length > 64) {
			setNameError('Name must be between 3 and 64 characters.');
			valid = false;
		} else {
			setNameError(undefined);
		}
		if (trimmedDescription.length > 256) {
			setDescriptionError('Description must be 256 characters or fewer.');
			valid = false;
		} else {
			setDescriptionError(undefined);
		}
		if (!valid) return;

		setError('');
		setCreating(true);
		const created = await createPlaylist(trimmedName, trimmedDescription);
		if (!created.ok || !created.playlistUUID) {
			setError(created.error || 'Could not create playlist.');
			setCreating(false);
			return;
		}
		const added = await addToPlaylist(created.playlistUUID, seriesUUID);
		setCreating(false);
		setShowCreate(false);
		setName('');
		setDescription('');
		setNameError(undefined);
		setDescriptionError(undefined);
		if (!added.ok) {
			setError(added.error || 'Playlist created, but the title could not be added.');
			return;
		}
	};

	const busy = creating || busyUUID != null;

	return (
		<Modal
			visible={visible}
			transparent
			animationType="slide"
			statusBarTranslucent
			onRequestClose={() => {
				if (!busy) onClose();
			}}
		>
			<KeyboardAvoidingView
				style={styles.flex}
				behavior={Platform.OS === 'ios' ? 'padding' : undefined}
			>
				<View style={styles.overlay}>
					<Pressable
						style={StyleSheet.absoluteFill}
						accessibilityLabel="Close add to playlist"
						onPress={() => {
							if (!busy) onClose();
						}}
					/>
					<View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) + 12 }]}>
						<View style={styles.handle} />
						<View style={styles.header}>
							<View style={styles.headerText}>
								<Text style={styles.title}>Add to playlist</Text>
								{seriesTitle ? (
									<Text style={styles.subtitle} numberOfLines={2}>
										{seriesTitle}
									</Text>
								) : null}
							</View>
							<IconButton
								name="close"
								variant="ghost"
								accessibilityLabel="Close"
								disabled={busy}
								onPress={onClose}
							/>
						</View>

						{error ? (
							<View style={styles.errorBanner}>
								<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
								<Text style={styles.errorText}>{error}</Text>
							</View>
						) : null}

						{showCreate ? (
							<View style={styles.createBox}>
								<Text style={styles.createTitle}>New playlist</Text>
								<TextField
									label="Playlist name"
									value={name}
									onChangeText={(value) => {
										setName(value);
										if (nameError) setNameError(undefined);
									}}
									placeholder="e.g. Weekend binges"
									maxLength={80}
									error={nameError}
									editable={!creating}
								/>
								<TextField
									label="Description (optional)"
									value={description}
									onChangeText={(value) => {
										setDescription(value);
										if (descriptionError) setDescriptionError(undefined);
									}}
									placeholder="What is this playlist about?"
									maxLength={300}
									error={descriptionError}
									editable={!creating}
								/>
								<View style={styles.createActions}>
									<Button
										title="Cancel"
										variant="outline"
										size="sm"
										disabled={creating}
										onPress={() => {
											setShowCreate(false);
											setName('');
											setDescription('');
											setNameError(undefined);
											setDescriptionError(undefined);
											setError('');
										}}
										style={styles.flexButton}
									/>
									<Button
										title="Create & add"
										variant="primary"
										size="sm"
										loading={creating}
										onPress={handleCreate}
										style={styles.flexButton}
									/>
								</View>
							</View>
						) : (
							<>
								<ScrollView
									style={styles.list}
									contentContainerStyle={styles.listContent}
									showsVerticalScrollIndicator={false}
									keyboardShouldPersistTaps="handled"
								>
									{playlistsLoading && !playlistsLoaded ? (
										<View style={styles.loadingRow}>
											<ActivityIndicator color={COLORS.accent} />
											<Text style={styles.mutedText}>Loading playlists…</Text>
										</View>
									) : playlistsError && playlists.length === 0 ? (
										<View style={styles.loadingRow}>
											<Text style={styles.errorInline}>{playlistsError}</Text>
											<Button
												title="Retry"
												variant="secondary"
												size="sm"
												onPress={() => fetchPlaylists(true)}
											/>
										</View>
									) : playlists.length === 0 ? (
										<View style={styles.emptyBox}>
											<Ionicons name="list-outline" size={26} color={COLORS.muted} />
											<Text style={styles.emptyTitle}>No playlists yet</Text>
											<Text style={styles.mutedText}>
												Create a playlist and this title will be added right away.
											</Text>
										</View>
									) : (
										playlists.map((playlist) => {
											const added = !!seriesUUID && playlist.items.includes(seriesUUID);
											const rowBusy = busyUUID === playlist.UUID;
											return (
												<View key={playlist.UUID} style={[styles.row, added && styles.rowAdded]}>
													<View style={[styles.rowIcon, added && styles.rowIconAdded]}>
														<Ionicons
															name={added ? 'checkmark' : 'list'}
															size={17}
															color={added ? COLORS.success : COLORS.mutedLight}
														/>
													</View>
													<View style={styles.rowText}>
														<Text style={styles.rowTitle} numberOfLines={1}>
															{playlist.name}
														</Text>
														<Text style={styles.rowMeta} numberOfLines={1}>
															{playlist.items.length}{' '}
															{playlist.items.length === 1 ? 'title' : 'titles'}
														</Text>
													</View>
													<Pressable
														accessibilityRole="button"
														accessibilityLabel={added ? 'Remove from playlist' : 'Add to playlist'}
														disabled={busy}
														onPress={() => handleToggle(playlist.UUID, added)}
														style={({ pressed }) => [
															styles.toggleButton,
															added && styles.toggleButtonAdded,
															pressed && { opacity: 0.75 },
															busy && !rowBusy && { opacity: 0.45 },
														]}
													>
														{rowBusy ? (
															<ActivityIndicator
																size="small"
																color={added ? COLORS.accentLight : COLORS.white}
															/>
														) : (
															<>
																<Ionicons
																	name={added ? 'checkmark-circle' : 'add'}
																	size={16}
																	color={added ? COLORS.success : COLORS.white}
																/>
																<Text
																	style={[
																		styles.toggleText,
																		added && styles.toggleTextAdded,
																	]}
																>
																	{added ? 'Added' : 'Add'}
																</Text>
															</>
														)}
													</Pressable>
												</View>
											);
										})
									)}
								</ScrollView>

								<Button
									title="Create new playlist"
									icon="add"
									variant="outline"
									fullWidth
									disabled={busy}
									onPress={() => {
										setError('');
										setShowCreate(true);
									}}
								/>
							</>
						)}
					</View>
				</View>
			</KeyboardAvoidingView>
		</Modal>
	);
}

const styles = StyleSheet.create({
	flex: {
		flex: 1,
	},
	overlay: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		justifyContent: 'flex-end',
	},
	sheet: {
		backgroundColor: COLORS.surface,
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
		borderWidth: 1,
		borderBottomWidth: 0,
		borderColor: COLORS.border,
		paddingHorizontal: 18,
		paddingTop: 10,
		maxHeight: '86%',
	},
	handle: {
		alignSelf: 'center',
		width: 42,
		height: 4,
		borderRadius: 2,
		backgroundColor: COLORS.borderStrong,
		marginBottom: 12,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		marginBottom: 14,
	},
	headerText: {
		flex: 1,
		paddingRight: 8,
	},
	title: {
		color: COLORS.text,
		fontSize: 20,
		fontWeight: '800',
	},
	subtitle: {
		color: COLORS.mutedLight,
		fontSize: 13,
		lineHeight: 18,
		marginTop: 3,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.dangerSoft,
		borderRadius: RADIUS.sm,
		paddingHorizontal: 10,
		paddingVertical: 8,
		marginBottom: 12,
	},
	errorText: {
		color: '#ff8a93',
		fontSize: 12.5,
		flex: 1,
		lineHeight: 17,
	},
	list: {
		maxHeight: 360,
	},
	listContent: {
		paddingBottom: 12,
	},
	loadingRow: {
		alignItems: 'center',
		paddingVertical: 26,
		gap: 10,
	},
	emptyBox: {
		alignItems: 'center',
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.lg,
		padding: 22,
		gap: 6,
	},
	emptyTitle: {
		color: COLORS.text,
		fontSize: 15,
		fontWeight: '700',
	},
	mutedText: {
		color: COLORS.muted,
		fontSize: 12.5,
		lineHeight: 18,
		textAlign: 'center',
	},
	errorInline: {
		color: '#ff8a93',
		fontSize: 13,
		textAlign: 'center',
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 11,
		marginBottom: 9,
		gap: 11,
	},
	rowAdded: {
		borderColor: 'rgba(34, 197, 94, 0.35)',
	},
	rowIcon: {
		width: 36,
		height: 36,
		borderRadius: 10,
		backgroundColor: COLORS.surfaceRaised,
		alignItems: 'center',
		justifyContent: 'center',
	},
	rowIconAdded: {
		backgroundColor: COLORS.successSoft,
	},
	rowText: {
		flex: 1,
	},
	rowTitle: {
		color: COLORS.text,
		fontSize: 14.5,
		fontWeight: '700',
	},
	rowMeta: {
		color: COLORS.muted,
		fontSize: 11.5,
		marginTop: 2,
	},
	toggleButton: {
		minWidth: 76,
		height: 34,
		paddingHorizontal: 10,
		borderRadius: 10,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 5,
		backgroundColor: COLORS.accent,
	},
	toggleButtonAdded: {
		backgroundColor: COLORS.accentSoft,
		borderWidth: 1,
		borderColor: COLORS.accentBorder,
	},
	toggleText: {
		color: COLORS.white,
		fontSize: 12,
		fontWeight: '700',
	},
	toggleTextAdded: {
		color: COLORS.accentLight,
	},
	createBox: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 14,
		marginBottom: 12,
	},
	createTitle: {
		color: COLORS.text,
		fontSize: 15,
		fontWeight: '700',
		marginBottom: 12,
	},
	createActions: {
		flexDirection: 'row',
		gap: 8,
	},
	flexButton: {
		flex: 1,
	},
});
