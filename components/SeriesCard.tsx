import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { yearFromDate } from '@/lib/format';
import { placeholderCover, seriesCoverUrl } from '@/lib/media';
import type { FrontendSeries } from '@/types';

interface SeriesCardProps {
	series: FrontendSeries;
	width?: number;
	onPress?: () => void;
	onAdd?: () => void;
	onRemove?: () => void;
	showNewRibbon?: boolean;
	showEpisodeCount?: boolean;
}

export function SeriesCard({
	series,
	width = 136,
	onPress,
	onAdd,
	onRemove,
	showNewRibbon = false,
	showEpisodeCount = true,
}: SeriesCardProps) {
	const authToken = useStore((state) => state.authToken);
	const [imageFailed, setImageFailed] = useState(false);

	useEffect(() => {
		setImageFailed(false);
	}, [series.UUID]);

	const posterHeight = Math.round(width * 1.45);
	const imageUri = imageFailed
		? placeholderCover(series.UUID)
		: seriesCoverUrl(series, authToken);

	const episodeCount =
		(series.seasons ?? []).reduce((sum, season) => {
			const value = season.episodes as unknown;
			return sum + (typeof value === 'number' ? value : Array.isArray(value) ? value.length : 0);
		}, 0) + (series.movies?.length ?? 0);

	const year = yearFromDate(series.infos?.startDate);
	const tag = series.tags?.[0];
	const meta = [year, tag].filter(Boolean).join(' • ') || `${episodeCount} ${episodeCount === 1 ? 'title' : 'titles'}`;

	return (
		<View style={{ width }}>
			<View style={[styles.posterWrap, { height: posterHeight }]}>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel={series.title}
					onPress={onPress}
					style={StyleSheet.absoluteFill}
				>
					<Image
						source={{ uri: imageUri }}
						style={styles.poster}
						contentFit="cover"
						transition={220}
						cachePolicy="disk"
						onError={() => setImageFailed(true)}
					/>
					<View style={styles.posterShade} pointerEvents="none" />
				</Pressable>

				{showNewRibbon ? (
					<View style={styles.newRibbon} pointerEvents="none">
						<Text style={styles.newRibbonText}>NEW</Text>
					</View>
				) : null}

				{showEpisodeCount && episodeCount > 0 ? (
					<View style={styles.countBadge} pointerEvents="none">
						<Ionicons name="film-outline" size={11} color={COLORS.text} />
						<Text style={styles.countBadgeText}>{episodeCount}</Text>
					</View>
				) : null}

				{onAdd || onRemove ? (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={onRemove ? 'Remove from playlist' : 'Add to playlist'}
						hitSlop={8}
						onPress={onRemove ?? onAdd}
						style={({ pressed }) => [
							styles.actionButton,
							onRemove && styles.actionButtonRemove,
							pressed && styles.actionPressed,
						]}
					>
						<Ionicons
							name={onRemove ? 'remove' : 'add'}
							size={18}
							color={onRemove ? '#ff6b76' : COLORS.white}
						/>
					</Pressable>
				) : null}
			</View>

			<Pressable onPress={onPress} disabled={!onPress}>
				<Text style={styles.title} numberOfLines={2}>
					{series.title}
				</Text>
				<Text style={styles.meta} numberOfLines={1}>
					{meta}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	posterWrap: {
		width: '100%',
		borderRadius: RADIUS.md,
		overflow: 'hidden',
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	poster: {
		width: '100%',
		height: '100%',
	},
	posterShade: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: 46,
		backgroundColor: 'rgba(5, 5, 15, 0.28)',
	},
	newRibbon: {
		position: 'absolute',
		top: 8,
		left: 8,
		backgroundColor: COLORS.accent,
		borderRadius: 6,
		paddingHorizontal: 6,
		paddingVertical: 3,
	},
	newRibbonText: {
		color: COLORS.white,
		fontSize: 9,
		fontWeight: '800',
		letterSpacing: 0.7,
	},
	countBadge: {
		position: 'absolute',
		left: 8,
		bottom: 8,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		backgroundColor: 'rgba(9, 9, 16, 0.78)',
		borderRadius: 6,
		paddingHorizontal: 6,
		paddingVertical: 3,
	},
	countBadgeText: {
		color: COLORS.text,
		fontSize: 10,
		fontWeight: '700',
	},
	actionButton: {
		position: 'absolute',
		top: 6,
		right: 6,
		width: 30,
		height: 30,
		borderRadius: 15,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(9, 9, 16, 0.76)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.18)',
	},
	actionButtonRemove: {
		backgroundColor: 'rgba(40, 8, 14, 0.86)',
		borderColor: 'rgba(229, 9, 26, 0.5)',
	},
	actionPressed: {
		opacity: 0.65,
	},
	title: {
		color: COLORS.text,
		fontSize: 13,
		fontWeight: '700',
		lineHeight: 18,
		marginTop: 8,
	},
	meta: {
		color: COLORS.muted,
		fontSize: 11,
		marginTop: 3,
	},
});
