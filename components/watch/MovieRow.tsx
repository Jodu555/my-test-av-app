import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { formatRuntime } from '@/lib/format';
import { entityRuntime, isWatchedPercent, languageShort } from '@/lib/media';
import type { DetailedMovie } from '@/types';

interface MovieRowProps {
	movie: DetailedMovie;
	progress: number;
	current: boolean;
	marking: boolean;
	actionsDisabled: boolean;
	onPress: () => void;
	onToggleWatched: () => void;
}

export function MovieRow({
	movie,
	progress,
	current,
	marking,
	actionsDisabled,
	onPress,
	onToggleWatched,
}: MovieRowProps) {
	const clamped = Math.max(0, Math.min(100, progress));
	const watched = isWatchedPercent(clamped);
	const languages =
		Array.from(new Set(movie.watchableEntitys.map((entity) => languageShort(entity.lang)))).join(
			' · ',
		) || 'No sources';

	return (
		<View style={[styles.card, current && styles.cardCurrent]}>
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={`${movie.primaryName}${watched ? ', watched' : ''}${
					current ? ', now playing' : ''
				}`}
				onPress={onPress}
				style={({ pressed }) => [styles.main, pressed && styles.mainPressed]}
			>
				<View
					style={[
						styles.iconBox,
						current && styles.iconBoxCurrent,
						watched && !current && styles.iconBoxWatched,
					]}
				>
					<Ionicons
						name={current ? 'play' : watched ? 'checkmark' : 'film-outline'}
						size={current || watched ? 19 : 18}
						color={current ? COLORS.white : watched ? COLORS.success : COLORS.textSecondary}
					/>
				</View>

				<View style={styles.body}>
					<View style={styles.titleRow}>
						<Text style={styles.title} numberOfLines={2}>
							{movie.primaryName}
						</Text>
						{current ? (
							<View style={styles.playingPill}>
								<View style={styles.playingDot} />
								<Text style={styles.playingText}>Playing</Text>
							</View>
						) : null}
					</View>

					<View style={styles.metaRow}>
						<Text style={styles.metaText}>{formatRuntime(entityRuntime(movie))}</Text>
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

			<Pressable
				accessibilityRole="button"
				accessibilityLabel={
					watched
						? `Mark ${movie.primaryName} as unwatched`
						: `Mark ${movie.primaryName} as watched`
				}
				accessibilityState={{ disabled: actionsDisabled || marking, busy: marking }}
				disabled={actionsDisabled || marking}
				hitSlop={6}
				onPress={onToggleWatched}
				style={({ pressed }) => [
					styles.toggleButton,
					watched && styles.toggleButtonWatched,
					(pressed || marking) && styles.togglePressed,
					actionsDisabled && styles.toggleDisabled,
				]}
			>
				{marking ? (
					<ActivityIndicator size="small" color={COLORS.accent} />
				) : (
					<Ionicons
						name={watched ? 'checkmark-circle' : 'ellipse-outline'}
						size={23}
						color={watched ? COLORS.success : COLORS.mutedLight}
					/>
				)}
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 9,
		marginBottom: 10,
	},
	cardCurrent: {
		borderColor: COLORS.accent,
		backgroundColor: COLORS.accentSubtle,
	},
	main: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 11,
		minWidth: 0,
		padding: 2,
	},
	mainPressed: {
		opacity: 0.78,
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
		flexWrap: 'wrap',
		gap: 6,
	},
	title: {
		flexShrink: 1,
		color: COLORS.text,
		fontSize: 14.5,
		fontWeight: '700',
		lineHeight: 19,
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
	toggleButton: {
		width: 38,
		height: 38,
		borderRadius: 11,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	toggleButtonWatched: {
		backgroundColor: COLORS.successSoft,
		borderColor: 'rgba(34, 197, 94, 0.35)',
	},
	togglePressed: {
		opacity: 0.7,
	},
	toggleDisabled: {
		opacity: 0.45,
	},
});
