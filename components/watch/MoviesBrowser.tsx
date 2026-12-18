import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { MovieRow } from '@/components/watch/MovieRow';
import { COLORS, RADIUS } from '@/constants/theme';
import { isWatchedPercent } from '@/lib/media';
import type { DetailedMovie } from '@/types';

interface MoviesBrowserProps {
	movies: DetailedMovie[];
	progressByMovie: Record<string, number>;
	currentEntityUUID?: string;
	onSelectMovie: (movieUUID: string) => void;
	markingMovieUUID: string | null;
	markingAll: 'watched' | 'unwatched' | null;
	onToggleMovie: (movieUUID: string, watched: boolean) => void;
	onMarkAll: (watched: boolean) => void;
	actionsDisabled: boolean;
}

export function MoviesBrowser({
	movies,
	progressByMovie,
	currentEntityUUID,
	onSelectMovie,
	markingMovieUUID,
	markingAll,
	onToggleMovie,
	onMarkAll,
	actionsDisabled,
}: MoviesBrowserProps) {
	const watchedCount = movies.filter((movie) =>
		isWatchedPercent(progressByMovie[movie.UUID] ?? 0),
	).length;
	const busy = actionsDisabled || markingAll !== null || markingMovieUUID !== null;
	const meta =
		movies.length === 0
			? 'No movies'
			: `${movies.length} ${movies.length === 1 ? 'movie' : 'movies'} in this series${
					watchedCount > 0 ? ` · ${watchedCount} watched` : ''
				}`;

	if (movies.length === 0) {
		return (
			<View style={styles.emptyCard}>
				<Ionicons name="film-outline" size={25} color={COLORS.muted} />
				<Text style={styles.emptyTitle}>No movies available</Text>
				<Text style={styles.emptyText}>
					This series does not have any movies yet.
				</Text>
			</View>
		);
	}

	return (
		<View>
			<View style={styles.toolbar}>
				<View style={styles.heading}>
					<Text style={styles.headingTitle}>Movies</Text>
					<Text style={styles.headingMeta} numberOfLines={1}>
						{meta}
					</Text>
				</View>
				<View style={styles.actions}>
					{markingAll ? (
						<ActivityIndicator size="small" color={COLORS.accent} />
					) : null}
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Mark all movies as watched"
						accessibilityState={{ disabled: busy, busy: markingAll === 'watched' }}
						disabled={busy}
						onPress={() => onMarkAll(true)}
						style={({ pressed }) => [
							styles.markPill,
							styles.markPillWatched,
							(pressed || busy) && styles.markPillDim,
						]}
					>
						<Ionicons name="checkmark-done-outline" size={14} color="#4ade80" />
						<Text style={styles.markTextWatched}>All watched</Text>
					</Pressable>
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Mark all movies as unwatched"
						accessibilityState={{ disabled: busy, busy: markingAll === 'unwatched' }}
						disabled={busy}
						onPress={() => onMarkAll(false)}
						style={({ pressed }) => [
							styles.markPill,
							(pressed || busy) && styles.markPillDim,
						]}
					>
						<Ionicons name="close" size={13} color={COLORS.mutedLight} />
						<Text style={styles.markText}>All unwatched</Text>
					</Pressable>
				</View>
			</View>

			<View style={styles.list}>
				{movies.map((movie) => {
					const progress = progressByMovie[movie.UUID] ?? 0;
					const watched = isWatchedPercent(progress);
					const marking = markingMovieUUID === movie.UUID;
					const rowDisabled =
						actionsDisabled ||
						markingAll !== null ||
						(markingMovieUUID !== null && markingMovieUUID !== movie.UUID);

					return (
						<MovieRow
							key={movie.UUID}
							movie={movie}
							progress={progress}
							current={currentEntityUUID === movie.UUID}
							marking={marking}
							actionsDisabled={rowDisabled}
							onPress={() => onSelectMovie(movie.UUID)}
							onToggleWatched={() => onToggleMovie(movie.UUID, !watched)}
						/>
					);
				})}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		flexWrap: 'wrap',
		gap: 9,
		marginHorizontal: 16,
		marginTop: 16,
	},
	heading: {
		flexShrink: 1,
		minWidth: 100,
	},
	headingTitle: {
		color: COLORS.text,
		fontSize: 17,
		fontWeight: '800',
		letterSpacing: -0.2,
	},
	headingMeta: {
		color: COLORS.mutedLight,
		fontSize: 12,
		marginTop: 2,
	},
	actions: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
	},
	markPill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		height: 32,
		paddingHorizontal: 9,
		borderRadius: 9,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	markPillWatched: {
		borderColor: 'rgba(34, 197, 94, 0.34)',
		backgroundColor: COLORS.successSoft,
	},
	markPillDim: {
		opacity: 0.5,
	},
	markText: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		fontWeight: '700',
	},
	markTextWatched: {
		color: '#4ade80',
		fontSize: 11.5,
		fontWeight: '700',
	},
	list: {
		paddingHorizontal: 16,
		marginTop: 12,
	},
	emptyCard: {
		alignItems: 'center',
		gap: 6,
		marginHorizontal: 16,
		marginTop: 16,
		paddingHorizontal: 20,
		paddingVertical: 26,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	emptyTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '700',
	},
	emptyText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		textAlign: 'center',
	},
});
