import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { AddToPlaylistModal } from '@/components/AddToPlaylistModal';
import { FranchiseMovieCard } from '@/components/FranchiseMovieCard';
import { SeriesCard } from '@/components/SeriesCard';
import { StackHeader } from '@/components/StackHeader';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import useStore from '@/hooks/useStore';
import { getErrorMessage } from '@/lib/api';
import { placeholderCover } from '@/lib/media';
import type {
	FranchiseContentExtended,
	FranchiseContentMovieExtended,
	FranchiseDataExtended,
	FrontendSeries,
} from '@/types';

interface FranchiseSection {
	id: string;
	title: string;
	description?: string;
	items: FranchiseContentExtended[];
}

function isMovieContent(
	item: FranchiseContentExtended,
): item is FranchiseContentMovieExtended {
	return item.type === 'movie' && 'item' in item && Boolean(item.item);
}

export default function FranchiseDetailScreen() {
	const router = useRouter();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();
	const params = useLocalSearchParams<{ slug?: string | string[] }>();
	const slug = (Array.isArray(params.slug) ? params.slug[0] : params.slug ?? '').toLowerCase();

	const loadFranchise = useStore((state) => state.loadFranchise);
	const seriesByUUID = useStore((state) => state.seriesByUUID);
	const seriesLoading = useStore((state) => state.seriesLoading);
	const seriesError = useStore((state) => state.seriesError);
	const fetchSeries = useStore((state) => state.fetchSeries);

	const [franchise, setFranchise] = useState<FranchiseDataExtended | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [reloadKey, setReloadKey] = useState(0);
	const [selectedSection, setSelectedSection] = useState('all');
	const scroll = useRef<ScrollView>(null);
	const chips = useRef<ScrollView>(null);
	const chipPositions = useRef(new Map<string, number>());
	const positions = useRef(new Map<string, number>());
	const bodyY = useRef(0);
	const navHeight = useRef(0);

	useEffect(() => {
		const x = chipPositions.current.get(selectedSection) ?? 0;
		chips.current?.scrollTo({ x: Math.max(0, x - 60), animated: true });
	}, [selectedSection]);
	const [bgFailed, setBgFailed] = useState(false);
	const [logoFailed, setLogoFailed] = useState(false);
	const [playlistTarget, setPlaylistTarget] = useState<{
		UUID: string;
		title: string;
	} | null>(null);

	useEffect(() => {
		let active = true;
		setLoading(true);
		setError('');
		setFranchise(null);
		setSelectedSection('all');
		positions.current.clear();
		chipPositions.current.clear();
		setBgFailed(false);
		setLogoFailed(false);

		Promise.all([loadFranchise(slug), fetchSeries()])
			.then(([data]) => {
				if (!active) return;
				if (!data) {
					setError('Franchise not found.');
					setFranchise(null);
				} else {
					setFranchise(data);
				}
				setLoading(false);
			})
			.catch((err) => {
				if (!active) return;
				setError(getErrorMessage(err, 'Could not load this franchise.'));
				setLoading(false);
			});

		return () => {
			active = false;
		};
	}, [slug, reloadKey, loadFranchise, fetchSeries]);

	const sections = useMemo<FranchiseSection[]>(() => {
		if (!franchise) return [];
		const all: FranchiseSection[] = [
			{
				id: 'main',
				title: franchise.name,
				items: Array.isArray(franchise.mainContent) ? franchise.mainContent : [],
			},
			...(Array.isArray(franchise.subFranchises) ? franchise.subFranchises : []).map(
				(sub) => ({
					id: sub.id,
					title: sub.name,
					description: sub.description,
					items: Array.isArray(sub.content) ? sub.content : [],
				}),
			),
		];
		return all.filter((section) => section.items.length > 0);
	}, [franchise]);

	const jumpTo = (id: string) => {
		const y = positions.current.get(id) ?? 0;
		scroll.current?.scrollTo({ y: id === 'all' ? 0 : bodyY.current + y - navHeight.current, animated: true });
	};

	const subSections = (franchise?.subFranchises ?? []).filter(
		(sub) => Array.isArray(sub.content) && sub.content.length > 0,
	);
	const totalSeriesRefs = sections.reduce(
		(sum, section) => sum + section.items.filter((item) => item.type === 'series').length,
		0,
	);
	const missingSeriesCount = useMemo(() => {
		let missing = 0;
		for (const section of sections) {
			for (const item of section.items) {
				if (item.type === 'series' && !seriesByUUID[item.id]) missing += 1;
			}
		}
		return missing;
	}, [sections, seriesByUUID]);

	const cardWidth = Math.max(130, Math.floor((width - 32 - 12) / 2));
	const background = !franchise?.backgroundImage || bgFailed
		? placeholderCover(`franchise-${slug}`)
		: franchise.backgroundImage;
	const showLogo = !!franchise?.logo && !logoFailed;
	const heroHeight = Math.max(340, Math.min(450, Math.round(width * 0.96)));

	const goBack = () => {
		if (router.canGoBack()) router.back();
		else router.dismissTo('/franchises');
	};

	if (loading) {
		return (
			<View style={styles.root}>
				<SafeAreaView style={styles.flex} edges={['bottom']}>
					<StackHeader title="Franchise" />
					<LoadingView message="Loading franchise…" />
				</SafeAreaView>
			</View>
		);
	}

	if (error || !franchise) {
		const notFound = !franchise || /not found/i.test(error);
		return (
			<View style={styles.root}>
				<SafeAreaView style={styles.flex} edges={['bottom']}>
					<StackHeader title="Franchise" />
					{notFound ? (
						<EmptyState
							icon="albums-outline"
							title="Franchise not found"
							description={error || 'This franchise is no longer available.'}
							actionLabel="Back to franchises"
							actionIcon="arrow-back-outline"
							onAction={() => router.dismissTo('/franchises')}
						/>
					) : (
						<ErrorView
							title="Could not load franchise"
							message={error}
							onRetry={() => setReloadKey((key) => key + 1)}
						/>
					)}
				</SafeAreaView>
			</View>
		);
	}

	return (
		<View style={styles.root}>
			<ScrollView
				ref={scroll}
				stickyHeaderIndices={subSections.length ? [1] : undefined}
				scrollEventThrottle={32}
				onScroll={({ nativeEvent: { contentOffset, layoutMeasurement, contentSize } }) => {
					const offset = contentOffset.y + navHeight.current - bodyY.current;
					const end = contentOffset.y > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 2;
					let active = 'all';
					for (const sub of subSections) {
						if (end || offset + 2 >= (positions.current.get(sub.id) ?? Infinity)) active = sub.id;
					}
					setSelectedSection(active);
				}}
				style={styles.flex}
				contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 28 }}
				showsVerticalScrollIndicator={false}
			>
				<View style={[styles.hero, { height: heroHeight }]}>
					<Image
						source={{ uri: background }}
						style={styles.heroImage}
						contentFit="cover"
						transition={250}
						cachePolicy="disk"
						onError={() => setBgFailed(true)}
					/>
					<View style={styles.heroTint} pointerEvents="none" />
					<View style={styles.heroMid} pointerEvents="none" />
					<View style={styles.heroBottom} pointerEvents="none" />
					<View style={[styles.heroTopShade, { height: insets.top + 70 }]} pointerEvents="none" />

					<View style={[styles.heroTop, { paddingTop: insets.top + 6 }]}>
						<IconButton
							name="chevron-back"
							variant="surface"
							size={23}
							containerSize={42}
							accessibilityLabel="Go back"
							onPress={goBack}
						/>
					</View>

					<View style={styles.heroContent}>
						{showLogo ? (
							<Image
								source={{ uri: franchise.logo }}
								style={styles.heroLogo}
								contentFit="contain"
								transition={180}
								onError={() => setLogoFailed(true)}
							/>
						) : null}
						<Text style={styles.heroName}>{franchise.name}</Text>
						{franchise.description ? (
							<Text style={styles.heroDescription} numberOfLines={3}>
								{franchise.description}
							</Text>
						) : null}
						<View style={styles.heroMetaRow}>
							<View style={styles.heroChip}>
								<Ionicons name="layers-outline" size={14} color={COLORS.textSecondary} />
								<Text style={styles.heroChipText}>
									{franchise.totalContent}{' '}
									{franchise.totalContent === 1 ? 'title' : 'titles'}
								</Text>
							</View>
							{subSections.length > 0 ? (
								<View style={styles.heroChip}>
									<Ionicons name="albums-outline" size={14} color={COLORS.textSecondary} />
									<Text style={styles.heroChipText}>
										{subSections.length}{' '}
										{subSections.length === 1 ? 'collection' : 'collections'}
									</Text>
								</View>
							) : null}
						</View>
					</View>
				</View>

				{subSections.length > 0 ? (
					<View style={{ backgroundColor: COLORS.bg, paddingTop: insets.top }}
						onLayout={({ nativeEvent }) => { navHeight.current = nativeEvent.layout.height; }}>
						<ScrollView
							ref={chips}
							horizontal
							showsHorizontalScrollIndicator={false}
							contentContainerStyle={styles.chipRow}
						>
							<Pressable
								accessibilityRole="button"
								accessibilityState={{ selected: selectedSection === 'all' }}
								onPress={() => jumpTo('all')}
								style={[
									styles.sectionChip,
									selectedSection === 'all' && styles.sectionChipActive,
								]}
							>
								<Text
									style={[
										styles.sectionChipText,
										selectedSection === 'all' && styles.sectionChipTextActive,
									]}
								>
									All
								</Text>
							</Pressable>
							{subSections.map((sub) => {
								const active = selectedSection === sub.id;
								return (
									<Pressable
										key={sub.id}
										accessibilityRole="button"
										accessibilityState={{ selected: active }}
										onLayout={({ nativeEvent }) => chipPositions.current.set(sub.id, nativeEvent.layout.x)}
										onPress={() => jumpTo(sub.id)}
										style={[styles.sectionChip, active && styles.sectionChipActive]}
									>
										<Text
											style={[
												styles.sectionChipText,
												active && styles.sectionChipTextActive,
											]}
											numberOfLines={1}
										>
											{sub.name}
										</Text>
									</Pressable>
								);
							})}
						</ScrollView>
					</View>
				) : null}
				<View style={styles.body} onLayout={({ nativeEvent }) => { bodyY.current = nativeEvent.layout.y; }}>

					{seriesError && totalSeriesRefs > 0 ? (
						<View style={styles.warningBanner}>
							<Ionicons name="alert-circle-outline" size={17} color="#ff6b76" />
							<Text style={styles.warningText}>
								Some series information could not be loaded.
							</Text>
							<Button
								title="Retry"
								variant="secondary"
								size="sm"
								onPress={() => fetchSeries(true)}
							/>
						</View>
					) : null}

					{sections.length === 0 ? (
						<View style={styles.emptyBox}>
							<EmptyState
								icon="film-outline"
								title="No titles yet"
								description="This franchise does not contain any series or movies yet."
							/>
						</View>
					) : (
						sections.map((section) => {
							const showHeading = sections.length > 1 || section.id !== 'main';
							return (
								<View key={section.id} style={styles.sectionBlock}
									onLayout={({ nativeEvent }) => positions.current.set(section.id, nativeEvent.layout.y)}>
									{showHeading ? (
										<View style={styles.sectionHeader}>
											<View style={styles.sectionAccent} />
											<View style={styles.sectionHeaderText}>
												<Text style={styles.sectionTitle}>{section.title}</Text>
												{section.description ? (
													<Text style={styles.sectionDescription}>
														{section.description}
													</Text>
												) : null}
											</View>
										</View>
									) : null}

									<View style={styles.grid}>
										{section.items.map((item) => {
											if (item.type === 'series') {
												const series = seriesByUUID[item.id];
												if (!series) return null;
												return (
													<SeriesCard
														key={`series-${item.id}`}
														series={series}
														width={cardWidth}
														onPress={() =>
															router.push({
																pathname: '/watch/[uuid]',
																params: { uuid: series.UUID },
															})
														}
														onAdd={() =>
															setPlaylistTarget({
																UUID: series.UUID,
																title: series.title,
															})
														}
													/>
												);
											}

											if (!isMovieContent(item)) return null;
											const movieSeries: FrontendSeries | undefined =
												seriesByUUID[item.item.serie_UUID];
											const seriesUUID = item.item.serie_UUID;

											return (
												<FranchiseMovieCard
													key={`movie-${item.id}`}
													content={item}
													series={movieSeries}
													width={cardWidth}
													onPress={() =>
														router.push({
															pathname: '/watch/[uuid]',
															params: {
																uuid: seriesUUID,
																movie: item.item.UUID,
															},
														})
													}
													onAdd={
														seriesUUID
															? () =>
																	setPlaylistTarget({
																		UUID: seriesUUID,
																		title:
																			movieSeries?.title ||
																			item.item.primaryName ||
																			'Movie',
																	})
															: undefined
													}
												/>
											);
										})}
									</View>

									{missingSeriesCount > 0 && seriesLoading ? (
										<View style={styles.loadingSeriesRow}>
											<Button
												title="Loading series…"
												variant="ghost"
												size="sm"
												loading
											/>
										</View>
									) : null}
								</View>
							);
						})
					)}
				</View>
			</ScrollView>

			<AddToPlaylistModal
				visible={!!playlistTarget}
				seriesUUID={playlistTarget?.UUID ?? null}
				seriesTitle={playlistTarget?.title}
				onClose={() => setPlaylistTarget(null)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: COLORS.bg,
	},
	flex: {
		flex: 1,
	},
	hero: {
		width: '100%',
		backgroundColor: COLORS.surfaceAlt,
		overflow: 'hidden',
	},
	heroImage: {
		...StyleSheet.absoluteFillObject,
		width: '100%',
		height: '100%',
	},
	heroTint: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: 'rgba(5, 5, 15, 0.18)',
	},
	heroMid: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: '68%',
		backgroundColor: 'rgba(5, 5, 15, 0.55)',
	},
	heroBottom: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: '44%',
		backgroundColor: 'rgba(5, 5, 15, 0.88)',
	},
	heroTopShade: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		backgroundColor: 'rgba(5, 5, 15, 0.42)',
	},
	heroTop: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		paddingHorizontal: 12,
	},
	heroContent: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		paddingHorizontal: 20,
		paddingBottom: 22,
	},
	heroLogo: {
		width: 150,
		height: 44,
		marginBottom: 8,
	},
	heroName: {
		color: COLORS.white,
		fontSize: 30,
		fontWeight: '900',
		letterSpacing: -0.4,
		lineHeight: 35,
	},
	heroDescription: {
		color: COLORS.textSecondary,
		fontSize: 13.5,
		lineHeight: 19,
		marginTop: 7,
		maxWidth: 560,
	},
	heroMetaRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
		marginTop: 13,
	},
	heroChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		backgroundColor: 'rgba(255,255,255,0.1)',
		borderRadius: 999,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	heroChipText: {
		color: COLORS.textSecondary,
		fontSize: 12,
		fontWeight: '600',
	},
	body: {
		paddingTop: 10,
	},
	chipRow: {
		paddingHorizontal: 16,
		paddingVertical: 10,
		gap: 8,
	},
	sectionChip: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.pill,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 14,
		paddingVertical: 8,
		maxWidth: 240,
	},
	sectionChipActive: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	sectionChipText: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '600',
	},
	sectionChipTextActive: {
		color: COLORS.white,
		fontWeight: '700',
	},
	warningBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginHorizontal: 16,
		marginTop: 8,
		marginBottom: 4,
		backgroundColor: COLORS.accentSoft,
		borderRadius: 12,
		padding: 10,
	},
	warningText: {
		color: '#ff8a93',
		fontSize: 12.5,
		flex: 1,
		lineHeight: 17,
	},
	sectionBlock: {
		paddingHorizontal: 16,
		marginTop: 18,
	},
	sectionHeader: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		marginBottom: 14,
	},
	sectionAccent: {
		width: 4,
		borderRadius: 2,
		backgroundColor: COLORS.accent,
		alignSelf: 'stretch',
		marginRight: 10,
	},
	sectionHeaderText: {
		flex: 1,
	},
	sectionTitle: {
		color: COLORS.text,
		fontSize: 19,
		fontWeight: '800',
	},
	sectionDescription: {
		color: COLORS.mutedLight,
		fontSize: 13,
		lineHeight: 18,
		marginTop: 4,
	},
	grid: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 12,
	},
	loadingSeriesRow: {
		alignItems: 'center',
		marginTop: 8,
	},
	emptyBox: {
		marginHorizontal: 16,
		marginTop: 18,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
});
