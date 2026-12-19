import { Image } from 'expo-image';
import type { VideoPlayer, VideoThumbnail } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { formatDuration } from '@/lib/format';

interface SeekPreviewProps {
	player: VideoPlayer;
	previewUrl: (index: number) => string;
	time: number;
	duration: number;
	trackWidth: number;
	thumbX: number;
	maxHeight: number;
}

const FRAME_SECONDS = 10;
const LABEL_HEIGHT = 24;
const TRACK_OVERHANG = 32;

export function SeekPreview({ player, previewUrl, time, duration, trackWidth, thumbX, maxHeight }: SeekPreviewProps) {
	// The v2 generator uses ffmpeg fps=1/10 with one-based JPEG filenames.
	const last = Math.max(1, Math.round(duration / FRAME_SECONDS));
	const target = Math.min(last, Math.floor(time / FRAME_SECONDS) + 1);
	const latest = useRef(target);
	latest.current = target;
	const [frame, setFrame] = useState(target);
	const [result, setResult] = useState<{ frame: number; failed: boolean } | null>(null);
	const loading = result?.frame !== frame;
	const missing = !loading && result.failed;
	const moving = frame !== target;

	// Load the first frame immediately. Keep one JPEG in flight and sample the
	// latest position during a continuous drag, without delaying the timestamp.
	useEffect(() => {
		if (!moving || loading) return;
		const timer = setTimeout(() => setFrame(latest.current), 60);
		return () => clearTimeout(timer);
	}, [moving, loading]);

	// A newly added video may not have server previews yet. Only ask the
	// native decoder for a small frame if the user rests on a missing image.
	const [fallback, setFallback] = useState<{ frame: number; image?: VideoThumbnail } | null>(null);
	const [generating, setGenerating] = useState(false);
	const second = Math.max(0, Math.floor(Math.min(time, duration - 0.1)));
	useEffect(() => {
		if (Platform.OS === 'web' || !missing || moving || generating || fallback?.frame === frame) return;
		const timer = setTimeout(async () => {
			setGenerating(true);
			try {
				const [image] = await player.generateThumbnailsAsync([second], { maxWidth: 320, maxHeight: 180 });
				setFallback({ frame, image });
			} catch {
				setFallback({ frame });
			} finally {
				setGenerating(false);
			}
		}, 250);
		return () => clearTimeout(timer);
	}, [player, frame, missing, moving, second, generating, fallback]);

	const thumbnail = missing && fallback?.frame === target ? fallback.image : undefined;
	const imageWidth = Math.min(168, trackWidth + 2 * TRACK_OVERHANG, (maxHeight - LABEL_HEIGHT - 2) * 16 / 9);
	const source = missing ? thumbnail : previewUrl(frame);
	// Keep just the time pill until an image is available, even on a slow connection.
	const showImage = imageWidth >= 80 && (result?.failed === false || !!thumbnail);
	const width = showImage ? imageWidth : 80;
	// Use a little of the space above the time labels at either end of the track.
	const left = Math.max(-TRACK_OVERHANG, Math.min(thumbX - width / 2, trackWidth + TRACK_OVERHANG - width));

	return (
		<View pointerEvents="none" style={[styles.preview, { left, width }]}>
			<View style={styles.card}>
				{imageWidth >= 80 && source ? (
					<Image
						source={source}
						style={[{ width: imageWidth - 2, aspectRatio: 16 / 9 }, !showImage && styles.loadingImage]}
						contentFit="cover"
						cachePolicy="memory-disk"
						onLoad={missing ? undefined : () => setResult({ frame, failed: false })}
						onError={() => missing ? setFallback({ frame }) : setResult({ frame, failed: true })}
					/>
				) : null}
				<Text style={styles.time} maxFontSizeMultiplier={1.2}>{formatDuration(time)}</Text>
			</View>
			<View style={[styles.pointer, { left: thumbX - left - 5 }]} />
		</View>
	);
}

const styles = StyleSheet.create({
	preview: { position: 'absolute', bottom: 36 },
	card: {
		overflow: 'hidden',
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: COLORS.accentLight,
		backgroundColor: COLORS.navigation,
	},
	loadingImage: { position: 'absolute', opacity: 0 },
	time: {
		color: COLORS.white,
		fontSize: 13,
		lineHeight: LABEL_HEIGHT,
		fontWeight: '700',
		fontVariant: ['tabular-nums'],
		textAlign: 'center',
	},
	pointer: {
		position: 'absolute',
		bottom: -5,
		borderLeftWidth: 5,
		borderRightWidth: 5,
		borderTopWidth: 5,
		borderColor: 'transparent',
		borderTopColor: COLORS.accentLight,
	},
});
