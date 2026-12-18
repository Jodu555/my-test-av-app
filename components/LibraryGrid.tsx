import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
	FlatList,
	Modal,
	Pressable,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
	useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { AddToPlaylistModal } from '@/components/AddToPlaylistModal';
import { SeriesCard } from '@/components/SeriesCard';
import { GlobalSearchButton } from '@/components/GlobalSearch';
import { StackHeader } from '@/components/StackHeader';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/StateViews';
import useStore from '@/hooks/useStore';
import { parseDateValue } from '@/lib/format';
import { API_URL } from '@/constants/config';
import type { FrontendSeries } from '@/types';

type SortKey = 'title-asc' | 'title-desc' | 'newest' | 'oldest';

const SORT_OPTIONS: { key: SortKey; label: string; description: string }[] = [
	{ key: 'title-asc', label: 'Title A–Z', description: 'Alphabetical, ascending' },
	{ key: 'title-desc', label: 'Title Z–A', description: 'Alphabetical, descending' },
	{ key: 'newest', label: 'Newest first', description: 'Latest releases first' },
	{ key: 'oldest', label: 'Oldest first', description: 'Earliest releases first' },
];

function releaseTime(series: {
	title: string;
	infos: { startDate?: string };
	created_at: number;
}): number {
	return parseDateValue(series.infos?.startDate)?.getTime() ?? series.created_at ?? 0;
}

export function LibraryGrid({ list = false }: { list?: boolean }) {
	const account = useStore((state) => state.user?.UUID);
	const storageKey = `library:${API_URL}:${account}:${list ? 'list' : 'browse'}`;
	return <Grid key={storageKey} list={list} storageKey={storageKey} />;
}

function Grid({ list, storageKey }: { list: boolean; storageKey: string }) {
	const router = useRouter();
	const insets = useSafeAreaInsets();
	const { width } = useWindowDimensions();

	const series = useStore((state) => state.series);
	const seriesLoading = useStore((state) => state.seriesLoading);
	const seriesError = useStore((state) => state.seriesError);
	const lastSeriesFetched = useStore((state) => state.lastSeriesFetched);
	const fetchSeries = useStore((state) => state.fetchSeries);

	const [search, setSearch] = useState('');
	const [selectedTag, setSelectedTag] = useState<string | null>(null);
	const [sortBy, setSortBy] = useState<SortKey>('title-asc');
	const [sortOpen, setSortOpen] = useState(false);
	const [ready, setReady] = useState(false);
	const [showTop, setShowTop] = useState(false);
	const grid = useRef<FlatList<FrontendSeries>>(null);
	useEffect(() => {
		let active = true;
		AsyncStorage.getItem(storageKey).then((saved) => {
			if (!active || !saved) return;
			const prefs = JSON.parse(saved);
			if (typeof prefs.search === 'string') setSearch(prefs.search);
			if (typeof prefs.selectedTag === 'string') setSelectedTag(prefs.selectedTag);
			if (SORT_OPTIONS.some((option) => option.key === prefs.sortBy)) setSortBy(prefs.sortBy);
		}).catch(() => undefined).finally(() => { if (active) setReady(true); });
		return () => { active = false; };
	}, [storageKey]);

	useEffect(() => {
		if (!ready) return;
		grid.current?.scrollToOffset({ offset: 0, animated: false });
		setShowTop(false);
		void AsyncStorage.setItem(storageKey, JSON.stringify({ search, selectedTag, sortBy })).catch(() => undefined);
	}, [ready, storageKey, search, selectedTag, sortBy]);
	const [playlistTarget, setPlaylistTarget] = useState<{
		UUID: string;
		title: string;
	} | null>(null);

	useEffect(() => {
		fetchSeries();
	}, [fetchSeries]);

	const topTags = useMemo(() => {
		const counts = new Map<string, number>();
		for (const item of series) {
			for (const tag of (item.tags ?? []).slice(0, list ? 1 : undefined)) {
				const clean = tag.trim();
				if (!clean) continue;
				counts.set(clean, (counts.get(clean) ?? 0) + 1);
			}
		}
		if (list) return [...counts.keys()];
		return Array.from(counts.entries())
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([tag]) => tag);
	}, [series, list]);

	const filtered = useMemo(() => {
		const query = search.trim().toLowerCase();
		const results = series.filter((item) => {
			if (selectedTag && !(item.tags ?? []).some((tag, index) =>
				(!list || index === 0) && tag.trim() === selectedTag)) return false;
			if (!query) return true;
			const haystack = [
				item.title,
				item.infos?.title,
				item.infos?.description,
				...(item.tags ?? []),
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();
			return haystack.includes(query);
		});

		if (list) return sortBy === 'title-desc' ? results.reverse() : results;
		return results.sort((a, b) => {
			switch (sortBy) {
				case 'title-desc':
					return b.title.localeCompare(a.title);
				case 'newest':
					return releaseTime(b) - releaseTime(a);
				case 'oldest':
					return releaseTime(a) - releaseTime(b);
				default:
					return a.title.localeCompare(b.title);
			}
		});
	}, [series, search, selectedTag, sortBy, list]);

	const sortLabel = list ? (sortBy === 'title-desc' ? 'Reverse order' : 'Library order')
		: SORT_OPTIONS.find((option) => option.key === sortBy)?.label ?? 'Sort';
	const cardWidth = Math.max(130, Math.floor((width - 32 - 12) / 2));
	const initialLoading =
		series.length === 0 && !seriesError && (seriesLoading || lastSeriesFetched === 0);
	const initialError = series.length === 0 && !seriesLoading && !!seriesError;
	const accent = list ? COLORS.accent : COLORS.highlight;
	const activeChip = list ? styles.tagChipActive : styles.browseChipActive;

	const clearFilters = () => {
		setSearch('');
		setSelectedTag(null);
	};

	return (
		<View style={styles.root}>
			{list && <StackHeader title="Library list" right={<GlobalSearchButton />} />}
			<SafeAreaView style={styles.flex} edges={list ? [] : ['top']}>
				<View style={styles.header}>
					{!list && <View style={styles.titleRow}>
						<Text style={styles.title}>Browse</Text>
						<GlobalSearchButton />
					</View>}
					<Text style={styles.subtitle}>
						{series.length > 0
							? `${series.length} ${series.length === 1 ? 'title' : 'titles'} in the library`
							: 'Explore the entire library'}
					</Text>

					<View style={styles.searchWrap}>
						<Ionicons name="search" size={19} color={COLORS.muted} />
						<TextInput
							value={search}
							editable={ready}
							onChangeText={setSearch}
							placeholder="Search titles, tags or descriptions"
							placeholderTextColor={COLORS.muted}
							style={styles.searchInput}
							selectionColor={accent}
							returnKeyType="search"
							autoCapitalize="none"
							autoCorrect={false}
						/>
						{search.length > 0 ? (
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Clear search"
								hitSlop={10}
								onPress={() => setSearch('')}
							>
								<Ionicons name="close-circle" size={19} color={COLORS.mutedLight} />
							</Pressable>
						) : null}
					</View>
				</View>

				<View style={styles.tagsWrapper}>
					<ScrollView
						horizontal
						showsHorizontalScrollIndicator={false}
						contentContainerStyle={styles.tagsContent}
					>
						<Pressable
							onPress={() => setSelectedTag(null)}
							style={[styles.tagChip, !selectedTag && activeChip]}
						>
							<Text style={[styles.tagText, !selectedTag && styles.tagTextActive]}>All</Text>
						</Pressable>
						{topTags.map((tag) => {
							const active = selectedTag === tag;
							return (
								<Pressable
									key={tag}
									onPress={() => setSelectedTag(active ? null : tag)}
									style={[styles.tagChip, active && activeChip]}
								>
									<Text style={[styles.tagText, active && styles.tagTextActive]}>
										{tag}
									</Text>
								</Pressable>
							);
						})}
					</ScrollView>
				</View>

				<View style={styles.toolbar}>
					<Text style={styles.resultCount}>
						{filtered.length} of {series.length} titles
					</Text>
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={`Sort by ${sortLabel}`}
						onPress={() => list ? setSortBy(sortBy === 'title-asc' ? 'title-desc' : 'title-asc') : setSortOpen(true)}
						style={({ pressed }) => [styles.sortButton, pressed && { opacity: 0.75 }]}
					>
						<Ionicons name="swap-vertical" size={15} color={COLORS.textSecondary} />
						<Text style={styles.sortButtonText}>{sortLabel}</Text>
						{!list && <Ionicons name="chevron-down" size={14} color={COLORS.mutedLight} />}
					</Pressable>
				</View>

				{initialLoading || !ready ? (
					<LoadingView message="Loading the library…" />
				) : initialError ? (
					<ErrorView
						title="Could not load the library"
						message={seriesError}
						onRetry={() => fetchSeries(true)}
					/>
				) : (
					<FlatList
						ref={grid}
						onScroll={({ nativeEvent }) => setShowTop(nativeEvent.contentOffset.y > 300)}
						scrollEventThrottle={64}
						refreshControl={<RefreshControl refreshing={seriesLoading} onRefresh={() => fetchSeries(true)}
							tintColor={accent} colors={[accent]} />}
						data={filtered}
						numColumns={2}
						keyExtractor={(item) => item.UUID}
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
						showsVerticalScrollIndicator={false}
						columnWrapperStyle={filtered.length > 0 ? styles.column : undefined}
						contentContainerStyle={[
							styles.listContent,
							filtered.length === 0 && styles.emptyListContent,
						]}
						renderItem={({ item }) => (
							<SeriesCard
								series={item}
								width={cardWidth}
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
						ListEmptyComponent={
							series.length === 0 ? (
								<EmptyState
									icon="film-outline"
									title="Library is empty"
									description="No titles are available on this server yet. Pull to refresh or check back later."
									actionLabel="Refresh"
									actionIcon="refresh"
									onAction={() => fetchSeries(true)}
								/>
							) : (
								<EmptyState
									icon="search-outline"
									title="No matching titles"
									description="Try a different search term or clear the active filters."
									actionLabel="Clear filters"
									actionIcon="close-circle-outline"
									onAction={clearFilters}
								/>
							)
						}
					/>
				)}
				{showTop && <View style={styles.top}>
					<IconButton name="arrow-up" variant="surface" accessibilityLabel="Back to top"
						onPress={() => grid.current?.scrollToOffset({ offset: 0, animated: true })} />
				</View>}
			</SafeAreaView>

			<AddToPlaylistModal
				visible={!!playlistTarget}
				seriesUUID={playlistTarget?.UUID ?? null}
				seriesTitle={playlistTarget?.title}
				onClose={() => setPlaylistTarget(null)}
			/>

			<Modal
				visible={sortOpen}
				transparent
				animationType="slide"
				statusBarTranslucent
				onRequestClose={() => setSortOpen(false)}
			>
				<View style={styles.modalOverlay}>
					<Pressable
						style={StyleSheet.absoluteFill}
						accessibilityLabel="Close sorting options"
						onPress={() => setSortOpen(false)}
					/>
					<View style={[styles.sortSheet, { paddingBottom: Math.max(insets.bottom, 14) + 12 }]}>
						<View style={styles.sheetHandle} />
						<Text style={styles.sheetTitle}>Sort titles</Text>
						{SORT_OPTIONS.map((option) => {
							const active = sortBy === option.key;
							return (
								<Pressable
									key={option.key}
									onPress={() => {
										setSortBy(option.key);
										setSortOpen(false);
									}}
									style={({ pressed }) => [
										styles.sortOption,
										active && styles.sortOptionActive,
										pressed && { opacity: 0.78 },
									]}
								>
									<View style={styles.sortOptionText}>
										<Text
											style={[
												styles.sortOptionLabel,
												active && styles.sortOptionLabelActive,
											]}
										>
											{option.label}
										</Text>
										<Text style={styles.sortOptionDescription}>
											{option.description}
										</Text>
									</View>
									{active ? (
										<Ionicons name="checkmark-circle" size={21} color={accent} />
									) : (
										<Ionicons
											name="ellipse-outline"
											size={21}
											color={COLORS.muted}
										/>
									)}
								</Pressable>
							);
						})}
					</View>
				</View>
			</Modal>
		</View>
	);
}

const styles = StyleSheet.create({
	titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
	top: { position: 'absolute', bottom: 16, right: 16, elevation: 5 },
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
	searchWrap: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
		backgroundColor: COLORS.surface,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 13,
		height: 46,
		marginTop: 14,
	},
	searchInput: {
		flex: 1,
		color: COLORS.text,
		fontSize: 14.5,
		paddingVertical: 0,
	},
	tagsWrapper: {
		marginTop: 12,
	},
	tagsContent: {
		paddingHorizontal: 16,
		gap: 8,
		paddingRight: 24,
	},
	tagChip: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.pill,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 13,
		paddingVertical: 7,
	},
	tagChipActive: {
		backgroundColor: COLORS.accentDark,
		borderColor: COLORS.accent,
	},
	browseChipActive: {
		backgroundColor: COLORS.highlight,
		borderColor: COLORS.highlight,
	},
	tagText: {
		color: COLORS.textSecondary,
		fontSize: 12.5,
		fontWeight: '600',
	},
	tagTextActive: {
		color: COLORS.white,
		fontWeight: '700',
	},
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 16,
		marginTop: 14,
		marginBottom: 12,
	},
	resultCount: {
		color: COLORS.mutedLight,
		fontSize: 13,
		fontWeight: '600',
	},
	sortButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		backgroundColor: COLORS.surface,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 10,
		paddingVertical: 7,
	},
	sortButtonText: {
		color: COLORS.textSecondary,
		fontSize: 12.5,
		fontWeight: '600',
	},
	listContent: {
		paddingHorizontal: 16,
		paddingBottom: 36,
		paddingTop: 2,
	},
	emptyListContent: {
		flexGrow: 1,
	},
	column: {
		justifyContent: 'space-between',
		marginBottom: 18,
	},
	modalOverlay: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		justifyContent: 'flex-end',
	},
	sortSheet: {
		backgroundColor: COLORS.surface,
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
		borderWidth: 1,
		borderBottomWidth: 0,
		borderColor: COLORS.border,
		paddingHorizontal: 18,
		paddingTop: 10,
	},
	sheetHandle: {
		alignSelf: 'center',
		width: 42,
		height: 4,
		borderRadius: 2,
		backgroundColor: COLORS.borderStrong,
		marginBottom: 14,
	},
	sheetTitle: {
		color: COLORS.text,
		fontSize: 19,
		fontWeight: '800',
		marginBottom: 12,
	},
	sortOption: {
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: COLORS.surfaceAlt,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: COLORS.border,
		paddingHorizontal: 14,
		paddingVertical: 12,
		marginBottom: 9,
		gap: 10,
	},
	sortOptionActive: {
		borderColor: 'rgba(229, 9, 26, 0.5)',
		backgroundColor: 'rgba(229, 9, 26, 0.08)',
	},
	sortOptionText: {
		flex: 1,
	},
	sortOptionLabel: {
		color: COLORS.text,
		fontSize: 14.5,
		fontWeight: '700',
	},
	sortOptionLabelActive: {
		color: COLORS.white,
	},
	sortOptionDescription: {
		color: COLORS.muted,
		fontSize: 12,
		marginTop: 2,
	},
});
