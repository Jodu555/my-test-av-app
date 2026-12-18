import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { COLORS, RADIUS } from '@/constants/theme';

interface WatchHeroProps {
	seriesTitle: string;
	coverUri: string;
	fallbackCoverUri: string;
	metaParts: string[];
	tags: string[];
	description: string;
	primaryLabel: string;
	primaryLoading?: boolean;
	primaryDisabled?: boolean;
	onPrimary: () => void;
	onAddToPlaylist: () => void;
	canEdit?: boolean;
	onEdit?: () => void;
}

export function WatchHero({
	seriesTitle,
	coverUri,
	fallbackCoverUri,
	metaParts,
	tags,
	description,
	primaryLabel,
	primaryLoading = false,
	primaryDisabled = false,
	onPrimary,
	onAddToPlaylist,
	canEdit = false,
	onEdit,
}: WatchHeroProps) {
	const [coverFailed, setCoverFailed] = useState(false);
	const [expanded, setExpanded] = useState(false);

	useEffect(() => {
		setCoverFailed(false);
	}, [coverUri]);

	useEffect(() => {
		setExpanded(false);
	}, [seriesTitle, description]);

	const imageUri = !coverUri || coverFailed ? fallbackCoverUri : coverUri;
	const cleanDescription = description.trim();
	const isLongDescription = cleanDescription.length > 200 || cleanDescription.split('\n').length > 4;
	const visibleTags = tags.filter(Boolean).slice(0, 5);

	return (
		<View style={styles.wrap}>
			<View style={styles.heroCard}>
				<View style={styles.coverWrap}>
					<Image
						source={{ uri: imageUri }}
						style={styles.cover}
						contentFit="cover"
						transition={220}
						cachePolicy="disk"
						onError={() => setCoverFailed(true)}
					/>
					<View style={styles.coverShade} pointerEvents="none" />
				</View>

				<View style={styles.info}>
					<Text style={styles.title} numberOfLines={4}>
						{seriesTitle}
					</Text>

					{metaParts.length > 0 ? (
						<View style={styles.metaRow}>
							{metaParts.map((part) => (
								<View key={part} style={styles.metaChip}>
									<Text style={styles.metaText}>{part}</Text>
								</View>
							))}
						</View>
					) : null}

					{visibleTags.length > 0 ? (
						<View style={styles.tagsRow}>
							{visibleTags.map((tag) => (
								<View key={tag} style={styles.tagChip}>
									<Ionicons name="pricetag-outline" size={10} color={COLORS.accentLight} />
									<Text style={styles.tagText} numberOfLines={1}>
										{tag}
									</Text>
								</View>
							))}
						</View>
					) : null}
				</View>
			</View>

			{cleanDescription ? (
				<View style={styles.descriptionWrap}>
					<Text
						style={styles.description}
						numberOfLines={expanded ? undefined : 4}
					>
						{cleanDescription}
					</Text>
					{isLongDescription ? (
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={expanded ? 'Show less description' : 'Read full description'}
							hitSlop={8}
							onPress={() => setExpanded((value) => !value)}
						>
							<Text style={styles.readMore}>{expanded ? 'Show less' : 'Read more'}</Text>
						</Pressable>
					) : null}
				</View>
			) : null}

			<View style={styles.actions}>
				<Button
					title={primaryLabel}
					icon="play"
					variant="primary"
					size="md"
					loading={primaryLoading}
					disabled={primaryDisabled}
					onPress={onPrimary}
					style={styles.primaryButton}
				/>
				<Button
					title="Add to playlist"
					icon="add-outline"
					variant="secondary"
					size="md"
					onPress={onAddToPlaylist}
				/>
				{canEdit && onEdit ? (
					<Button
						title="Edit"
						icon="create-outline"
						variant="secondary"
						size="md"
						onPress={onEdit}
					/>
				) : null}
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: {
		paddingTop: 12,
	},
	heroCard: {
		flexDirection: 'row',
		gap: 13,
		marginHorizontal: 16,
		padding: 12,
		backgroundColor: COLORS.surface,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	coverWrap: {
		width: 106,
		height: 156,
		borderRadius: 13,
		overflow: 'hidden',
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	cover: {
		width: '100%',
		height: '100%',
	},
	coverShade: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: 40,
		backgroundColor: 'rgba(5, 5, 15, 0.25)',
	},
	info: {
		flex: 1,
		minWidth: 0,
		paddingTop: 2,
	},
	title: {
		color: COLORS.text,
		fontSize: 20,
		fontWeight: '800',
		lineHeight: 25,
		letterSpacing: -0.2,
	},
	metaRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 6,
		marginTop: 9,
	},
	metaChip: {
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: 7,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	metaText: {
		color: COLORS.textSecondary,
		fontSize: 11,
		fontWeight: '600',
	},
	tagsRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 6,
		marginTop: 10,
	},
	tagChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		maxWidth: '100%',
		backgroundColor: COLORS.accentSoft,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	tagText: {
		flexShrink: 1,
		color: COLORS.accentLight,
		fontSize: 10.5,
		fontWeight: '700',
	},
	descriptionWrap: {
		paddingHorizontal: 16,
		marginTop: 14,
	},
	description: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		lineHeight: 20,
	},
	readMore: {
		color: COLORS.accentLight,
		fontSize: 12.5,
		fontWeight: '700',
		marginTop: 6,
	},
	actions: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 16,
		marginTop: 16,
	},
	primaryButton: {
		backgroundColor: COLORS.highlight,
		borderColor: COLORS.highlight,
		flexGrow: 1,
		minWidth: 130,
	},
});
