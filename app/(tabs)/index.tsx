import { Ionicons } from '@expo/vector-icons';
import { GlobalSearchButton } from '@/components/GlobalSearch';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	FlatList,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { AddToPlaylistModal } from '@/components/AddToPlaylistModal';
import { FranchiseCard } from '@/components/FranchiseCard';
import { RecommendationCarousel } from '@/components/RecommendationCarousel';
import { SeriesCard } from '@/components/SeriesCard';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { ErrorView, LoadingView } from '@/components/ui/StateViews';
import useStore from '@/hooks/useStore';

export default function HomeScreen() {
	const router = useRouter();
	const { width } = useWindowDimensions();

	const user = useStore((state) => state.user);
	const series = useStore((state) => state.series);
	const seriesLoading = useStore((state) => state.seriesLoading);
	const seriesError = useStore((state) => state.seriesError);
	const lastSeriesFetched = useStore((state) => state.lastSeriesFetched);
	const fetchSeries = useStore((state) => state.fetchSeries);

	const franchises = useStore((state) => state.franchises);
	const franchisesLoading = useStore((state) => state.franchisesLoading);
	const franchisesError = useStore((state) => state.franchisesError);
	const franchisesLoaded = useStore((state) => state.franchisesLoaded);
	const fetchFranchises = useStore((state) => state.fetchFranchises);

	const recommendations = useStore((state) => state.recommendations);
	const recommendationsLoading = useStore((state) => state.recommendationsLoading);
	const recommendationsError = useStore((state) => state.recommendationsError);
	const recommendationsLoaded = useStore((state) => state.recommendationsLoaded);
	const fetchRecommendations = useStore((state) => state.fetchRecommendations);

	const [refreshing, setRefreshing] = useState(false);
	const [playlistTarget, setPlaylistTarget] = useState<{
		UUID: string;
		title: string;
	} | null>(null);

	useEffect(() => {
		fetchSeries();
		fetchRecommendations();
		fetchFranchises();
	}, [fetchSeries, fetchRecommendations, fetchFranchises]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await Promise.all([
			fetchSeries(true),
			fetchRecommendations(true),
			fetchFranchises(true),
		]);
		setRefreshing(false);
	}, [fetchSeries, fetchRecommendations, fetchFranchises]);

	const franchiseWidth = Math.max(264, Math.min(width - 56, 360));
	const hasFeedContent =
		series.length > 0 || recommendations.length > 0 || franchises.length > 0;
	const hasFeedError = Boolean(seriesError || recommendationsError || franchisesError);
	const feedLoaded =
		lastSeriesFetched > 0 && recommendationsLoaded && franchisesLoaded;
	const initialLoading = !hasFeedContent && !hasFeedError && !feedLoaded;

	const showEmptyFallback =
		(recommendationsLoaded || Boolean(recommendationsError)) &&
		recommendations.length === 0 &&
		series.length > 0;

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['top']}>
				<ScrollView
					style={styles.flex}
					contentContainerStyle={styles.scrollContent}
					showsVerticalScrollIndicator={false}
					refreshControl={
						<RefreshControl
							refreshing={refreshing}
							onRefresh={handleRefresh}
							tintColor={COLORS.accent}
							colors={[COLORS.accent]}
							progressBackgroundColor={COLORS.surface}
						/>
					}
				>
					<View style={styles.header}>
						<View style={styles.headerRow}>
							<View style={styles.brandRow}>
								<View style={styles.brandMark}>
									<Ionicons name="film" size={18} color={COLORS.white} />
								</View>
								<Text style={styles.brand}>
									Cine<Text style={styles.brandAccent}>Finn</Text>
								</Text>
							</View>
							<GlobalSearchButton />
							<IconButton
								name="construct-outline"
								variant="surface"
								accessibilityLabel="Tools and staff"
								onPress={() => router.push('/staff' as never)}
							/>
							<IconButton
								name="time-outline"
								variant="surface"
								accessibilityLabel="Open watch history"
								onPress={() => router.push('/history')}
							/>
						</View>
						<Text style={styles.heroTitle}>
							{user?.username ? `Ready to watch, ${user.username}?` : 'Ready for your next watch?'}
						</Text>
						<Text style={styles.heroSubtitle}>
							Fresh picks, ongoing series and your favorites — all in one place.
						</Text>
					</View>

					{initialLoading ? (
						<LoadingView compact message="Loading your home feed…" />
					) : (
						<>
							{franchises.length > 0 ? (
								<View style={styles.franchiseSection}>
									<View style={styles.sectionHeader}>
										<View style={styles.sectionHeaderLeft}>
											<View style={styles.sectionIconBox}>
												<Ionicons name="albums-outline" size={16} color={COLORS.accent} />
											</View>
											<Text style={styles.sectionTitle}>Featured franchises</Text>
										</View>
										<Button
											title="See all"
											variant="ghost"
											size="sm"
											onPress={() => router.push('/franchises')}
										/>
									</View>
									<FlatList
										data={franchises}
										horizontal
										keyExtractor={(item) => item.id}
										showsHorizontalScrollIndicator={false}
										contentContainerStyle={styles.horizontalContent}
										ItemSeparatorComponent={() => <View style={styles.horizontalSeparator} />}
										renderItem={({ item }) => (
											<FranchiseCard
												franchise={item}
												width={franchiseWidth}
												height={218}
												onPress={() =>
													router.push({
														pathname: '/franchise/[slug]',
														params: { slug: item.id },
													})
												}
											/>
										)}
									/>
								</View>
							) : franchisesLoading ? (
								<View style={styles.inlineLoader}>
									<ActivityIndicator color={COLORS.accent} size="small" />
									<Text style={styles.inlineLoaderText}>Loading franchises…</Text>
								</View>
							) : franchisesError ? (
								<View style={styles.inlineError}>
									<Text style={styles.inlineErrorText}>{franchisesError}</Text>
									<Button
										title="Retry"
										variant="secondary"
										size="sm"
										onPress={() => fetchFranchises(true)}
									/>
								</View>
							) : null}

							{recommendations.map((carousel) => (
								<RecommendationCarousel
									key={carousel.id}
									carousel={carousel}
									onAddSeries={(item) =>
										setPlaylistTarget({ UUID: item.UUID, title: item.title })
									}
								/>
							))}

							{recommendationsLoading && recommendations.length === 0 ? (
								<View style={styles.inlineLoader}>
									<ActivityIndicator color={COLORS.accent} size="small" />
									<Text style={styles.inlineLoaderText}>Loading recommendations…</Text>
								</View>
							) : null}

							{recommendationsError && recommendations.length === 0 ? (
								<View style={styles.errorCard}>
									<ErrorView
										compact
										title="Recommendations unavailable"
										message={recommendationsError}
										onRetry={() => fetchRecommendations(true)}
									/>
								</View>
							) : null}

							{showEmptyFallback ? (
								<View style={styles.fallbackSection}>
									<View style={styles.sectionHeader}>
										<View style={styles.sectionHeaderLeft}>
											<View style={styles.sectionIconBox}>
												<Ionicons name="film-outline" size={16} color={COLORS.accent} />
											</View>
											<Text style={styles.sectionTitle}>Browse all titles</Text>
										</View>
										<Button
											title="Browse"
											variant="ghost"
											size="sm"
											onPress={() => router.push('/browse')}
										/>
									</View>
									<FlatList
										data={series.slice(0, 14)}
										horizontal
										keyExtractor={(item) => item.UUID}
										showsHorizontalScrollIndicator={false}
										contentContainerStyle={styles.horizontalContent}
										ItemSeparatorComponent={() => <View style={styles.horizontalSeparator} />}
										renderItem={({ item }) => (
											<SeriesCard
												series={item}
												width={132}
												onPress={() =>
													router.push({
														pathname: '/watch/[uuid]',
														params: { uuid: item.UUID },
													})
												}
												onAdd={() =>
													setPlaylistTarget({ UUID: item.UUID, title: item.title })
												}
											/>
										)}
									/>
								</View>
							) : null}

							{seriesError && series.length === 0 ? (
								<View style={styles.errorCard}>
									<ErrorView
										compact
										title="Could not load the library"
										message={seriesError}
										onRetry={() => fetchSeries(true)}
									/>
								</View>
							) : null}

							{!seriesLoading &&
							!recommendationsLoading &&
							!franchisesLoading &&
							series.length === 0 &&
							franchises.length === 0 &&
							recommendations.length === 0 &&
							!seriesError &&
							!recommendationsError &&
							!franchisesError ? (
								<ErrorView
									compact
									title="Nothing here yet"
									message="Pull down to refresh the home feed."
									onRetry={handleRefresh}
								/>
							) : null}
						</>
					)}
				</ScrollView>
			</SafeAreaView>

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
	scrollContent: {
		paddingBottom: 36,
	},
	header: {
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 4,
	},
	headerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginBottom: 20,
	},
	brandRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
	},
	brandMark: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: COLORS.accent,
		alignItems: 'center',
		justifyContent: 'center',
	},
	brand: {
		color: COLORS.text,
		fontSize: 22,
		fontWeight: '900',
		letterSpacing: -0.4,
	},
	brandAccent: {
		color: COLORS.accent,
	},
	heroTitle: {
		color: COLORS.text,
		fontSize: 26,
		fontWeight: '800',
		lineHeight: 32,
		letterSpacing: -0.3,
	},
	heroSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 20,
		marginTop: 6,
	},
	franchiseSection: {
		marginTop: 24,
	},
	sectionHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 16,
		marginBottom: 12,
	},
	sectionHeaderLeft: {
		flexDirection: 'row',
		alignItems: 'center',
		flex: 1,
	},
	sectionIconBox: {
		width: 30,
		height: 30,
		borderRadius: 9,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 10,
	},
	sectionTitle: {
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '800',
		letterSpacing: 0.1,
	},
	horizontalContent: {
		paddingHorizontal: 16,
	},
	horizontalSeparator: {
		width: 12,
	},
	inlineLoader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 9,
		marginTop: 28,
		paddingHorizontal: 16,
	},
	inlineLoaderText: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
	},
	inlineError: {
		marginHorizontal: 16,
		marginTop: 20,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 14,
		gap: 10,
	},
	inlineErrorText: {
		color: '#ff8a93',
		fontSize: 13,
		lineHeight: 18,
	},
	errorCard: {
		marginHorizontal: 16,
		marginTop: 20,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	fallbackSection: {
		marginTop: 26,
	},
});
