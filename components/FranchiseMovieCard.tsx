import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { formatRuntime, yearFromDate } from '@/lib/format';
import {
	averageRuntime,
	moviePosterUrl,
	placeholderCover,
} from '@/lib/media';
import type {
	FranchiseContentMovieExtended,
	FrontendSeries,
} from '@/types';

interface FranchiseMovieCardProps {
	content: FranchiseContentMovieExtended;
	series?: FrontendSeries;
	width?: number;
	onPress?: () => void;
	onAdd?: () => void;
}

export function FranchiseMovieCard({
	content,
	series,
	width = 136,
	onPress,
	onAdd,
}: FranchiseMovieCardProps) {
	const authToken = useStore((state) => state.authToken);
	const [imageFailed, setImageFailed] = useState(false);

	useEffect(() => {
		setImageFailed(false);
	}, [content.id]);

	const posterHeight = Math.round(width * 1.45);
	const primaryPoster = moviePosterUrl(content.poster, series, authToken);
	const imageUri = imageFailed ? placeholderCover(content.item.UUID) : primaryPoster;

	const runtime = averageRuntime(content.watchableEntities, 0);
	const year = content.year || yearFromDate(series?.infos?.startDate);
	const metaParts = [year ? String(year) : '', runtime > 0 ? formatRuntime(runtime) : ''].filter(Boolean);
	const title = content.item.primaryName || series?.title || 'Movie';

	return (
		<View style={{ width }}>
			<View style={[styles.posterWrap, { height: posterHeight }]}>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel={title}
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

				<View style={styles.movieBadge} pointerEvents="none">
					<Text style={styles.movieBadgeText}>MOVIE</Text>
				</View>

				{onAdd ? (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Add series to playlist"
						hitSlop={8}
						onPress={onAdd}
						style={({ pressed }) => [styles.actionButton, pressed && { opacity: 0.65 }]}
					>
						<Ionicons name="add" size={18} color={COLORS.white} />
					</Pressable>
				) : null}

				{content.poster ? null : (
					<View style={styles.fallbackBadge} pointerEvents="none">
						<Ionicons name="film-outline" size={12} color={COLORS.text} />
					</View>
				)}
			</View>

			<Pressable onPress={onPress} disabled={!onPress}>
				<Text style={styles.title} numberOfLines={2}>
					{title}
				</Text>
				<Text style={styles.meta} numberOfLines={1}>
					{metaParts.join(' • ') || 'Movie'}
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
		backgroundColor: 'rgba(5, 5, 15, 0.3)',
	},
	movieBadge: {
		position: 'absolute',
		top: 8,
		left: 8,
		backgroundColor: 'rgba(9, 9, 16, 0.8)',
		borderRadius: 6,
		paddingHorizontal: 4,
		paddingVertical: 3,
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.16)',
	},
	movieBadgeText: {
		color: COLORS.text,
		fontSize: 9,
		fontWeight: '800',
		letterSpacing: 0.6,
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
	fallbackBadge: {
		position: 'absolute',
		left: 8,
		bottom: 8,
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: 'rgba(9, 9, 16, 0.78)',
		borderRadius: 6,
		paddingHorizontal: 5,
		paddingVertical: 3,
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
