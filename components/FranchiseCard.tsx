import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { placeholderCover } from '@/lib/media';
import type { FranchiseDataExtended } from '@/types';

interface FranchiseCardProps {
	franchise: FranchiseDataExtended;
	width: number;
	height?: number;
	onPress?: () => void;
}

export function FranchiseCard({ franchise, width, height = 218, onPress }: FranchiseCardProps) {
	const [bgFailed, setBgFailed] = useState(false);
	const [logoFailed, setLogoFailed] = useState(false);

	useEffect(() => {
		setBgFailed(false);
		setLogoFailed(false);
	}, [franchise.id]);

	const background = !franchise.backgroundImage || bgFailed
		? placeholderCover(`franchise-${franchise.id}`)
		: franchise.backgroundImage;
	const showLogo = !!franchise.logo && !logoFailed;

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={franchise.name}
			onPress={onPress}
			style={({ pressed }) => [
				styles.card,
				{ width, height },
				pressed && styles.pressed,
			]}
		>
			<Image
				source={{ uri: background }}
				style={styles.background}
				contentFit="cover"
				transition={240}
				cachePolicy="disk"
				onError={() => setBgFailed(true)}
			/>
			<View style={styles.tintLayer} pointerEvents="none" />
			<View style={styles.midLayer} pointerEvents="none" />
			<View style={styles.bottomLayer} pointerEvents="none" />

			<View style={styles.content}>
				{showLogo ? (
					<Image
						source={{ uri: franchise.logo }}
						style={styles.logo}
						contentFit="contain"
						transition={150}
						onError={() => setLogoFailed(true)}
					/>
				) : null}

				<Text style={styles.name} numberOfLines={2}>
					{franchise.name}
				</Text>
				{franchise.description ? (
					<Text style={styles.description} numberOfLines={2}>
						{franchise.description}
					</Text>
				) : null}

				<View style={styles.footer}>
					<View style={styles.countChip}>
						<Ionicons name="albums-outline" size={13} color={COLORS.textSecondary} />
						<Text style={styles.countText}>
							{franchise.totalContent} {franchise.totalContent === 1 ? 'title' : 'titles'}
						</Text>
					</View>
					<View style={styles.exploreButton}>
						<Text style={styles.exploreText}>Explore</Text>
						<Ionicons name="arrow-forward" size={14} color={COLORS.white} />
					</View>
				</View>
			</View>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	card: {
		borderRadius: RADIUS.lg,
		overflow: 'hidden',
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	background: {
		...StyleSheet.absoluteFillObject,
		width: '100%',
		height: '100%',
	},
	tintLayer: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: 'rgba(5, 5, 15, 0.2)',
	},
	midLayer: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: '62%',
		backgroundColor: 'rgba(5, 5, 15, 0.6)',
	},
	bottomLayer: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: '38%',
		backgroundColor: 'rgba(5, 5, 15, 0.86)',
	},
	content: {
		flex: 1,
		justifyContent: 'flex-end',
		padding: 16,
	},
	logo: {
		width: 112,
		height: 34,
		marginBottom: 7,
	},
	name: {
		color: COLORS.white,
		fontSize: 20,
		fontWeight: '800',
		letterSpacing: 0.2,
	},
	description: {
		color: COLORS.textSecondary,
		fontSize: 12.5,
		lineHeight: 17,
		marginTop: 5,
	},
	footer: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginTop: 12,
	},
	countChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		backgroundColor: 'rgba(255,255,255,0.1)',
		borderRadius: 999,
		paddingHorizontal: 10,
		paddingVertical: 5,
	},
	countText: {
		color: COLORS.textSecondary,
		fontSize: 11.5,
		fontWeight: '600',
	},
	exploreButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		backgroundColor: COLORS.accent,
		borderRadius: 999,
		paddingHorizontal: 12,
		paddingVertical: 7,
	},
	exploreText: {
		color: COLORS.white,
		fontSize: 12,
		fontWeight: '700',
	},
	pressed: {
		opacity: 0.82,
	},
});
