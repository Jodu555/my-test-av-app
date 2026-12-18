import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SeriesCard } from '@/components/SeriesCard';
import { Button } from '@/components/ui/Button';
import { COLORS, RADIUS } from '@/constants/theme';
import type { FrontendSeries } from '@/types';

export interface WatchNotice {
	kind: 'success' | 'error';
	text: string;
}

export function NoticeBanner({ notice }: { notice: WatchNotice }) {
	const success = notice.kind === 'success';
	return (
		<View style={[styles.notice, success ? styles.noticeSuccess : styles.noticeError]}>
			<Ionicons
				name={success ? 'checkmark-circle-outline' : 'alert-circle-outline'}
				size={18}
				color={success ? COLORS.success : '#ff6b76'}
			/>
			<Text style={[styles.noticeText, success ? styles.noticeTextSuccess : styles.noticeTextError]}>
				{notice.text}
			</Text>
		</View>
	);
}

export function InlineErrorBanner({
	message,
	onRetry,
}: {
	message: string;
	onRetry: () => void;
}) {
	return (
		<View style={styles.errorBanner}>
			<Ionicons name="alert-circle-outline" size={18} color="#ff6b76" />
			<Text style={styles.errorBannerText}>{message}</Text>
			<Button title="Retry" variant="secondary" size="sm" onPress={onRetry} />
		</View>
	);
}

export function PlaylistBanner({
	name,
	onPress,
}: {
	name: string;
	onPress: () => void;
}) {
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={`Open playlist ${name}`}
			onPress={onPress}
			style={({ pressed }) => [styles.playlistBanner, pressed && styles.pressed]}
		>
			<View style={styles.playlistIcon}>
				<Ionicons name="list-outline" size={19} color={COLORS.accent} />
			</View>
			<View style={styles.playlistText}>
				<Text style={styles.playlistLabel}>Playing from playlist</Text>
				<Text style={styles.playlistName} numberOfLines={1}>
					{name}
				</Text>
			</View>
			<Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
		</Pressable>
	);
}

export function RelatedSeriesRail({
	title,
	series,
	onPressSeries,
}: {
	title: string;
	series: FrontendSeries[];
	onPressSeries: (series: FrontendSeries) => void;
}) {
	if (series.length === 0) return null;

	return (
		<View style={styles.relatedSection}>
			<View style={styles.relatedHeader}>
				<Text style={styles.relatedTitle}>{title}</Text>
			</View>
			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={styles.relatedRail}
			>
				{series.map((item) => (
					<SeriesCard
						key={item.UUID}
						series={item}
						width={124}
						onPress={() => onPressSeries(item)}
					/>
				))}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	notice: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginHorizontal: 16,
		marginTop: 12,
		paddingHorizontal: 11,
		paddingVertical: 10,
		borderRadius: RADIUS.md,
		borderWidth: 1,
	},
	noticeSuccess: {
		backgroundColor: COLORS.successSoft,
		borderColor: 'rgba(34, 197, 94, 0.3)',
	},
	noticeError: {
		backgroundColor: COLORS.dangerSoft,
		borderColor: 'rgba(229, 9, 26, 0.3)',
	},
	noticeText: {
		flex: 1,
		fontSize: 12.5,
		lineHeight: 18,
		fontWeight: '600',
	},
	noticeTextSuccess: {
		color: '#86efac',
	},
	noticeTextError: {
		color: '#ff8a93',
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginHorizontal: 16,
		marginTop: 12,
		paddingLeft: 11,
		paddingRight: 8,
		paddingVertical: 8,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.dangerSoft,
		borderWidth: 1,
		borderColor: 'rgba(229, 9, 26, 0.3)',
	},
	errorBannerText: {
		flex: 1,
		color: '#ff8a93',
		fontSize: 12,
		lineHeight: 17,
	},
	playlistBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		marginHorizontal: 16,
		marginTop: 14,
		padding: 11,
		borderRadius: RADIUS.lg,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	pressed: {
		opacity: 0.76,
	},
	playlistIcon: {
		width: 38,
		height: 38,
		borderRadius: 11,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	playlistText: {
		flex: 1,
		minWidth: 0,
	},
	playlistLabel: {
		color: COLORS.muted,
		fontSize: 10.5,
		fontWeight: '800',
		letterSpacing: 0.5,
		textTransform: 'uppercase',
	},
	playlistName: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '700',
		marginTop: 2,
	},
	relatedSection: {
		marginTop: 26,
	},
	relatedHeader: {
		paddingHorizontal: 16,
		marginBottom: 10,
	},
	relatedTitle: {
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '800',
		letterSpacing: -0.2,
	},
	relatedRail: {
		gap: 12,
		paddingHorizontal: 16,
		paddingBottom: 6,
	},
});
