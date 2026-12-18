import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	FlatList,
	RefreshControl,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/theme';
import { FranchiseCard } from '@/components/FranchiseCard';
import { GlobalSearchButton } from '@/components/GlobalSearch';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import useStore from '@/hooks/useStore';

export default function FranchisesScreen() {
	const router = useRouter();
	const { width } = useWindowDimensions();

	const franchises = useStore((state) => state.franchises);
	const franchisesLoading = useStore((state) => state.franchisesLoading);
	const franchisesError = useStore((state) => state.franchisesError);
	const franchisesLoaded = useStore((state) => state.franchisesLoaded);
	const fetchFranchises = useStore((state) => state.fetchFranchises);

	const [refreshing, setRefreshing] = useState(false);

	useEffect(() => {
		fetchFranchises();
	}, [fetchFranchises]);

	const handleRefresh = useCallback(async () => {
		setRefreshing(true);
		await fetchFranchises(true);
		setRefreshing(false);
	}, [fetchFranchises]);

	const cardWidth = Math.min(width - 32, 560);
	const cardHeight = Math.max(200, Math.min(272, Math.round(cardWidth * 0.62)));

	const initialLoading =
		franchises.length === 0 && !franchisesError && (!franchisesLoaded || franchisesLoading);
	const initialError =
		franchises.length === 0 && !franchisesLoading && !franchisesLoaded && !!franchisesError;

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['top']}>
				<View style={styles.header}>
					<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
						<Text style={styles.title}>Franchises</Text>
						<GlobalSearchButton />
					</View>
					<Text style={styles.subtitle}>
						{franchises.length > 0
							? `${franchises.length} ${franchises.length === 1 ? 'universe' : 'universes'} to explore`
							: 'Explore connected movie and series worlds'}
					</Text>
				</View>

				{initialLoading ? (
					<LoadingView message="Loading franchises…" />
				) : initialError ? (
					<ErrorView
						title="Could not load franchises"
						message={franchisesError}
						onRetry={() => fetchFranchises(true)}
					/>
				) : (
					<FlatList
						data={franchises}
						keyExtractor={(item) => item.id}
						showsVerticalScrollIndicator={false}
						contentContainerStyle={[
							styles.listContent,
							franchises.length === 0 && styles.emptyContent,
						]}
						refreshControl={
							<RefreshControl
								refreshing={refreshing}
								onRefresh={handleRefresh}
								tintColor={COLORS.accent}
								colors={[COLORS.accent]}
								progressBackgroundColor={COLORS.surface}
							/>
						}
						renderItem={({ item }) => (
							<View style={styles.cardWrap}>
								<FranchiseCard
									franchise={item}
									width={cardWidth}
									height={cardHeight}
									onPress={() =>
										router.push({
											pathname: '/franchise/[slug]',
											params: { slug: item.id },
										})
									}
								/>
							</View>
						)}
						ListEmptyComponent={
							<EmptyState
								icon="albums-outline"
								title="No franchises yet"
								description="This server does not have any franchise collections right now. Pull down to refresh."
								actionLabel="Refresh"
								actionIcon="refresh"
								onAction={() => fetchFranchises(true)}
							/>
						}
					/>
				)}
			</SafeAreaView>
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
	header: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 8,
	},
	title: {
		color: COLORS.text,
		fontSize: 28,
		fontWeight: '800',
		letterSpacing: -0.4,
	},
	subtitle: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		marginTop: 4,
	},
	listContent: {
		paddingTop: 14,
		paddingBottom: 36,
	},
	emptyContent: {
		flexGrow: 1,
	},
	cardWrap: {
		alignItems: 'center',
		paddingHorizontal: 16,
		marginBottom: 16,
	},
});
