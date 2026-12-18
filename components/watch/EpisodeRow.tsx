import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { formatRuntime } from '@/lib/format';
import { entityRuntime, isWatchedPercent, languageShort } from '@/lib/media';
import type { DetailedEpisode } from '@/types';

interface EpisodeRowProps {
	episode: DetailedEpisode;
	progress: number;
	current: boolean;
	onPress: () => void;
}

export function EpisodeRow({ episode, progress, current, onPress }: EpisodeRowProps) {
	const clamped = Math.max(0, Math.min(100, progress));
	const watched = isWatchedPercent(clamped);
	const languages =
		Array.from(new Set(episode.watchableEntitys.map((entity) => languageShort(entity.lang)))).join(
			' · ',
		) || 'No sources';

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={`Episode ${episode.episode_IDX}${watched ? ', watched' : ''}${
				current ? ', now playing' : ''
			}`}
			onPress={onPress}
			style={({ pressed }) => [
				styles.card,
				current && styles.cardCurrent,
				pressed && !current && styles.cardPressed,
			]}
		>
			<View
				style={[
					styles.iconBox,
					current && styles.iconBoxCurrent,
					watched && !current && styles.iconBoxWatched,
				]}
			>
				<Ionicons
					name={current ? 'play' : watched ? 'checkmark' : 'play'}
					size={current || watched ? 19 : 17}
					color={current ? COLORS.white : watched ? COLORS.success : COLORS.textSecondary}
				/>
			</View>

			<View style={styles.body}>
				<View style={styles.titleRow}>
					<Text style={styles.title} numberOfLines={1}>
						Episode {episode.episode_IDX}
					</Text>
					{current ? (
						<View style={styles.playingPill}>
							<View style={styles.playingDot} />
							<Text style={styles.playingText}>Playing</Text>
						</View>
					) : watched ? (
						<Ionicons name="checkmark-circle" size={16} color={COLORS.success} />
					) : null}
				</View>

				<View style={styles.metaRow}>
					<Text style={styles.metaText}>{formatRuntime(entityRuntime(episode))}</Text>
					<Text style={styles.metaDot}>•</Text>
					<Text style={styles.metaText} numberOfLines={1}>
						{languages}
					</Text>
					{clamped > 0 && !watched ? (
						<Text style={styles.percentText}>{Math.round(clamped)}%</Text>
					) : null}
				</View>

				<View style={styles.progressTrack}>
					<View
						style={[
							styles.progressFill,
							watched && styles.progressFillWatched,
							{ width: `${clamped <= 0 ? 0 : Math.max(3, clamped)}%` as `${number}%` },
						]}
					/>
				</View>
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 11,
		marginBottom: 10,
	},
	cardCurrent: {
		borderColor: COLORS.accent,
		backgroundColor: COLORS.accentSubtle,
	},
	cardPressed: {
		backgroundColor: COLORS.surfaceAlt,
		opacity: 0.86,
	},
	iconBox: {
		width: 46,
		height: 46,
		borderRadius: 13,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	iconBoxCurrent: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	iconBoxWatched: {
		backgroundColor: COLORS.successSoft,
		borderColor: 'rgba(34, 197, 94, 0.36)',
	},
	body: {
		flex: 1,
		minWidth: 0,
	},
	titleRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
	},
	title: {
		flexShrink: 1,
		color: COLORS.text,
		fontSize: 14.5,
		fontWeight: '700',
	},
	playingPill: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		borderRadius: RADIUS.pill,
		backgroundColor: COLORS.accentSoft,
		borderWidth: 1,
		borderColor: COLORS.accentBorder,
		paddingHorizontal: 7,
		paddingVertical: 2,
	},
	playingDot: {
		width: 5,
		height: 5,
		borderRadius: 3,
		backgroundColor: COLORS.accent,
	},
	playingText: {
		color: COLORS.accentLight,
		fontSize: 9.5,
		fontWeight: '800',
		textTransform: 'uppercase',
		letterSpacing: 0.4,
	},
	metaRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		marginTop: 4,
	},
	metaText: {
		flexShrink: 1,
		color: COLORS.mutedLight,
		fontSize: 11.5,
	},
	metaDot: {
		color: COLORS.muted,
		fontSize: 10,
	},
	percentText: {
		marginLeft: 'auto',
		color: COLORS.accentLight,
		fontSize: 11,
		fontWeight: '700',
	},
	progressTrack: {
		height: 3,
		borderRadius: 2,
		backgroundColor: COLORS.surfaceRaised,
		overflow: 'hidden',
		marginTop: 8,
	},
	progressFill: {
		height: '100%',
		borderRadius: 2,
		backgroundColor: COLORS.accent,
	},
	progressFillWatched: {
		backgroundColor: COLORS.success,
	},
});
