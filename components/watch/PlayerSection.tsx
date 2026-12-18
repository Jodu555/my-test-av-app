import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { VideoPlayer, type SeekRequest } from '@/components/VideoPlayer';
import { RmvcSessionModal } from '@/components/watch/RmvcSessionModal';
import { COLORS, RADIUS } from '@/constants/theme';
import type { VideoSegment } from '@/types';

export interface LanguageOption {
	lang: string;
	label: string;
}

interface PlayerSectionProps {
	fullscreen: boolean;
	onToggleFullscreen: () => void;
	entityUUID: string;
	entityTitle: string;
	title?: string;
	showTitleContainer?: boolean;
	initialVolume?: number;
	entitySubtitle: string;
	sourceUrl: string | null;
	developerMode?: boolean;
	segments?: VideoSegment[];
	skipSegments?: boolean;
	previewUrl?: (time: number) => string;
	languages: LanguageOption[];
	activeLanguage?: string | null;
	autoPlayOnMount: boolean;
	paused?: boolean;
	seekRequest: SeekRequest | null;
	showJumpToLatest: boolean;
	latestTimeLabel?: string;
	onJumpToLatest: () => void;
	onTimeUpdate: (time: number) => void;
	onEnded: (time: number) => void;
	onPlayingChange: (isPlaying: boolean) => void;
	onVolumeChange?: (volume: number) => void;
	onSelectLanguage: (lang: string) => void;
	canPrevious: boolean;
	canNext: boolean;
	onPrevious: () => void;
	onNext: () => void;
	onClose: () => void;
}

export function PlayerSection({
	fullscreen,
	onToggleFullscreen,
	entityUUID,
	entityTitle,
	title,
	showTitleContainer = true,
	initialVolume,
	entitySubtitle,
	sourceUrl,
	developerMode,
	segments,
	skipSegments,
	previewUrl,
	languages,
	activeLanguage,
	autoPlayOnMount,
	paused = false,
	seekRequest,
	showJumpToLatest,
	latestTimeLabel,
	onJumpToLatest,
	onTimeUpdate,
	onEnded,
	onPlayingChange,
	onVolumeChange,
	onSelectLanguage,
	canPrevious,
	canNext,
	onPrevious,
	onNext,
	onClose,
}: PlayerSectionProps) {
	const [rmvcOpen, setRmvcOpen] = useState(false);
	return (
		<View style={fullscreen && styles.fill}>
			<View style={[styles.playerWrap, fullscreen && styles.fill]}>
				{sourceUrl ? (
					<VideoPlayer
						key={entityUUID}
						fullscreen={fullscreen}
						onToggleFullscreen={onToggleFullscreen}
						sourceUrl={sourceUrl}
						developerMode={developerMode}
						segments={segments}
						skipSegments={skipSegments}
						previewUrl={previewUrl}
						entityKey={entityUUID}
						autoPlayOnMount={autoPlayOnMount}
						paused={paused}
						seekRequest={seekRequest}
						title={title ?? entityTitle}
						showTitleContainer={showTitleContainer}
						initialVolume={initialVolume}
						canPrevious={canPrevious}
						canNext={canNext}
						onPrevious={onPrevious}
						onNext={onNext}
						onTimeUpdate={onTimeUpdate}
						onEnded={onEnded}
						onPlayingChange={onPlayingChange}
						onVolumeChange={onVolumeChange}
					/>
				) : (
					<View style={styles.noSource}>
						<Ionicons name="cloud-offline-outline" size={34} color={COLORS.muted} />
						<Text style={styles.noSourceTitle}>No playable source</Text>
						<Text style={styles.noSourceText}>
							No playable language is available for this title.
						</Text>
					</View>
				)}
			</View>

			<View style={[styles.panel, fullscreen && styles.hidden]}>
				<View style={styles.titleRow}>
					<View style={styles.titleBlock}>
						<Text style={styles.entityTitle} numberOfLines={2}>
							{entityTitle}
						</Text>
						<Text style={styles.entitySubtitle} numberOfLines={1}>
							{entitySubtitle}
						</Text>
					</View>
					<IconButton
						name="game-controller-outline"
						variant="surface"
						containerSize={34}
						size={18}
						accessibilityLabel="Open remote video control"
						disabled={!sourceUrl}
						onPress={() => setRmvcOpen(true)}
					/>
					<IconButton
						name="close"
						variant="surface"
						containerSize={34}
						size={18}
						accessibilityLabel="Close player"
						onPress={onClose}
					/>
				</View>

				{languages.length > 0 ? (
					<View style={styles.languagesBlock}>
						<Text style={styles.sectionLabel}>Audio & subtitles</Text>
						<ScrollView
							horizontal
							showsHorizontalScrollIndicator={false}
							contentContainerStyle={styles.languageRow}
						>
							{languages.map((item) => {
								const active = item.lang === activeLanguage;
								return (
									<Pressable
										key={item.lang}
										accessibilityRole="button"
										accessibilityLabel={item.label}
										accessibilityState={{ selected: active }}
										onPress={() => onSelectLanguage(item.lang)}
										style={({ pressed }) => [
											styles.langChip,
											active && styles.langChipActive,
											pressed && styles.pressed,
										]}
									>
										{active ? (
											<Ionicons name="checkmark" size={13} color={COLORS.white} />
										) : null}
										<Text
											style={[styles.langText, active && styles.langTextActive]}
											numberOfLines={1}
										>
											{item.label}
										</Text>
									</Pressable>
								);
							})}
						</ScrollView>
					</View>
				) : null}

				{showJumpToLatest ? (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={`Jump to latest position${
							latestTimeLabel ? `, ${latestTimeLabel}` : ''
						}`}
						onPress={onJumpToLatest}
						style={({ pressed }) => [styles.jumpButton, pressed && styles.pressed]}
					>
						<Ionicons name="time-outline" size={17} color={COLORS.info} />
						<Text style={styles.jumpText} numberOfLines={1}>
							Jump to latest{latestTimeLabel ? ` · ${latestTimeLabel}` : ''}
						</Text>
						<Ionicons name="play-forward" size={15} color={COLORS.info} />
					</Pressable>
				) : null}

				<View style={styles.navRow}>
					<Button
						title="Previous"
						icon="play-skip-back"
						variant="secondary"
						size="md"
						disabled={!canPrevious}
						accessibilityLabel="Previous episode or movie"
						onPress={onPrevious}
						style={styles.navButton}
					/>
					<Button
						title="Next"
						icon="play-skip-forward"
						variant="secondary"
						size="md"
						disabled={!canNext}
						accessibilityLabel="Next episode or movie"
						onPress={onNext}
						style={styles.navButton}
					/>
				</View>
			</View>
			{!paused && sourceUrl ? <RmvcSessionModal
				visible={rmvcOpen}
				onClose={() => setRmvcOpen(false)}
			/> : null}
		</View>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	hidden: { display: 'none' },
	playerWrap: {
		width: '100%',
		backgroundColor: COLORS.black,
	},
	noSource: {
		width: '100%',
		aspectRatio: 16 / 9,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 7,
		paddingHorizontal: 24,
		backgroundColor: '#05050b',
	},
	noSourceTitle: {
		color: COLORS.text,
		fontSize: 14,
		fontWeight: '700',
	},
	noSourceText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		textAlign: 'center',
	},
	panel: {
		paddingHorizontal: 16,
		paddingTop: 13,
		paddingBottom: 16,
		backgroundColor: COLORS.surface,
		borderBottomWidth: 1,
		borderBottomColor: COLORS.border,
	},
	titleRow: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		gap: 10,
	},
	titleBlock: {
		flex: 1,
		minWidth: 0,
		paddingTop: 1,
	},
	entityTitle: {
		color: COLORS.text,
		fontSize: 19,
		fontWeight: '800',
		lineHeight: 24,
		letterSpacing: -0.2,
	},
	entitySubtitle: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		marginTop: 3,
	},
	languagesBlock: {
		marginTop: 14,
	},
	sectionLabel: {
		color: COLORS.muted,
		fontSize: 10.5,
		fontWeight: '800',
		letterSpacing: 0.7,
		textTransform: 'uppercase',
		marginBottom: 8,
	},
	languageRow: {
		gap: 8,
		paddingRight: 4,
	},
	langChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		height: 35,
		paddingHorizontal: 12,
		borderRadius: RADIUS.pill,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	langChipActive: {
		backgroundColor: COLORS.accentDark,
		borderColor: COLORS.accent,
	},
	langText: {
		color: COLORS.textSecondary,
		fontSize: 12.5,
		fontWeight: '700',
	},
	langTextActive: {
		color: COLORS.white,
	},
	jumpButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginTop: 14,
		minHeight: 42,
		paddingHorizontal: 12,
		paddingVertical: 9,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.infoSoft,
		borderWidth: 1,
		borderColor: 'rgba(56, 189, 248, 0.32)',
	},
	jumpText: {
		flex: 1,
		color: '#7dd3fc',
		fontSize: 13,
		fontWeight: '700',
	},
	navRow: {
		flexDirection: 'row',
		gap: 10,
		marginTop: 14,
	},
	navButton: {
		flex: 1,
	},
	pressed: {
		opacity: 0.72,
	},
});
