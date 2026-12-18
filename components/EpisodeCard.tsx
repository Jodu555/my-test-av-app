import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { placeholderCover } from '@/lib/media';

interface EpisodeCardProps {
	seriesTitle: string;
	thumbnailUri?: string;
	entityLabel: string;
	progressPercent?: number;
	subtitle?: string;
	width?: number;
	onPress?: () => void;
}

export function EpisodeCard({
	seriesTitle,
	thumbnailUri,
	entityLabel,
	progressPercent = 0,
	subtitle,
	width = 238,
	onPress,
}: EpisodeCardProps) {
	const [imageFailed, setImageFailed] = useState(false);
	const [imageLoaded, setImageLoaded] = useState(false);

	useEffect(() => {
		setImageFailed(false);
		setImageLoaded(false);
	}, [thumbnailUri]);

	const imageHeight = Math.round(width * 0.5625);
	const clamp = Math.max(0, Math.min(100, progressPercent));
	const fallback = placeholderCover(`${seriesTitle}-${entityLabel}`);
	const uri = !thumbnailUri || imageFailed ? fallback : thumbnailUri;

	const progressLabel =
		clamp >= 95 ? 'Watched' : clamp > 0 ? `${Math.round(clamp)}% watched` : subtitle ?? 'Not started';

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={`${seriesTitle} ${entityLabel}`}
			onPress={onPress}
			style={({ pressed }) => [{ width }, pressed && styles.pressed]}
		>
			<View style={[styles.thumbWrap, { height: imageHeight }]}>
				<Image
					source={{ uri }}
					style={styles.thumb}
					contentFit="cover"
					transition={200}
					cachePolicy="disk"
					onLoad={() => setImageLoaded(true)}
					onError={() => setImageFailed(true)}
				/>
				{!imageLoaded && !imageFailed ? <View style={styles.loadingBg} /> : null}
				<View style={styles.topShade} pointerEvents="none" />

				<View style={styles.labelBadge} pointerEvents="none">
					<Text style={styles.labelBadgeText} numberOfLines={1}>
						{entityLabel}
					</Text>
				</View>

				<View style={styles.progressLabelWrap} pointerEvents="none">
					<Text style={styles.progressLabel}>{progressLabel}</Text>
				</View>

				<View style={styles.progressTrack} pointerEvents="none">
					<View
						style={[
							styles.progressFill,
							{ width: `${clamp <= 0 ? 0 : Math.max(3, clamp)}%` as `${number}%` },
						]}
					/>
				</View>
			</View>

			<Text style={styles.title} numberOfLines={1}>
				{seriesTitle}
			</Text>
			<Text style={styles.subtitle} numberOfLines={1}>
				{subtitle ?? entityLabel}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	thumbWrap: {
		width: '100%',
		borderRadius: RADIUS.md,
		overflow: 'hidden',
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	thumb: {
		width: '100%',
		height: '100%',
	},
	loadingBg: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: COLORS.surfaceAlt,
	},
	topShade: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		height: 44,
		backgroundColor: 'rgba(5, 5, 15, 0.28)',
	},
	labelBadge: {
		position: 'absolute',
		top: 8,
		left: 8,
		maxWidth: '72%',
		backgroundColor: 'rgba(9, 9, 16, 0.82)',
		borderRadius: 6,
		paddingHorizontal: 7,
		paddingVertical: 4,
	},
	labelBadgeText: {
		color: COLORS.text,
		fontSize: 10,
		fontWeight: '700',
		letterSpacing: 0.3,
	},
	progressLabelWrap: {
		position: 'absolute',
		left: 10,
		bottom: 11,
		backgroundColor: 'rgba(9, 9, 16, 0.72)',
		borderRadius: 6,
		paddingHorizontal: 7,
		paddingVertical: 4,
	},
	progressLabel: {
		color: COLORS.text,
		fontSize: 10,
		fontWeight: '700',
	},
	progressTrack: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: 4,
		backgroundColor: 'rgba(255,255,255,0.2)',
	},
	progressFill: {
		height: '100%',
		backgroundColor: COLORS.accent,
	},
	title: {
		color: COLORS.text,
		fontSize: 13.5,
		fontWeight: '700',
		marginTop: 8,
	},
	subtitle: {
		color: COLORS.muted,
		fontSize: 11.5,
		marginTop: 2,
	},
	pressed: {
		opacity: 0.78,
	},
});
