import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
	ActivityIndicator,
	FlatList,
	Modal,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { apiRequest } from '@/lib/api';
import type { FrontendSeries } from '@/types';

function removeDiacritics(value: string): string {
	return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

interface Match {
	series: FrontendSeries;
	before: string;
	matched: string;
	after: string;
	precision: number;
	order: number;
}

function shuffle<T>(items: T[]): T[] {
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

export function GlobalSearchButton() {
	const openSearch = useStore((state) => state.openSearch);
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel="Search series"
			onPress={openSearch}
			style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
		>
			<Ionicons name="search" size={20} color={COLORS.text} />
		</Pressable>
	);
}

export function GlobalSearchModal() {
	const router = useRouter();
	const visible = useStore((state) => state.searchModalOpen);
	const closeSearch = useStore((state) => state.closeSearch);
	const series = useStore((state) => state.series);
	const seriesLoading = useStore((state) => state.seriesLoading);
	const fetchSeries = useStore((state) => state.fetchSeries);
	const authToken = useStore((state) => state.authToken);
	const [query, setQuery] = useState('');
	const [shuffleSeed, setShuffleSeed] = useState(0);
	const [querying, setQuerying] = useState(false);

	useEffect(() => {
		if (!visible) return;
		setQuery('');
		setShuffleSeed((value) => value + 1);
		void fetchSeries();
	}, [visible, fetchSeries]);

	const matches = useMemo<Match[]>(() => {
		const rawQuery = query.trim();
		if (!rawQuery) return [];
		const lookup = removeDiacritics(rawQuery).toLowerCase();
		// Shuffle once per query/seed so equal-precision results have a random base order.
		void shuffleSeed;
		const base = shuffle(series);
		const result: Match[] = [];
		for (let order = 0; order < base.length; order += 1) {
			const item = base[order];
			const title = item.title || '';
			const normalized = removeDiacritics(title).toLowerCase();
			const index = normalized.indexOf(lookup);
			if (index < 0) continue;
			const before = title.slice(0, index);
			const matched = title.slice(index, index + rawQuery.length);
			const after = title.slice(index + rawQuery.length);
			result.push({
				series: item,
				before,
				matched,
				after,
				precision: before === '' && after === '' ? 1 : 0,
				order,
			});
		}
		return result
			.sort((a, b) => {
				if (a.precision !== b.precision) return b.precision - a.precision;
				return a.order - b.order;
			})
			.slice(0, 8);
	}, [query, series, shuffleSeed]);

	useEffect(() => {
		if (!visible || matches.length === 0 || matches.length > 2) return;
		const token = authToken;
		for (const match of matches) {
			// Warm the server-side watch overview cache for the top results.
			void apiRequest(`/index/${encodeURIComponent(match.series.UUID)}/watch`, {
				token,
				timeoutMs: 30000,
			}).catch(() => undefined);
		}
	}, [authToken, matches, visible]);

	const selectSeries = (item: FrontendSeries) => {
		closeSearch();
		router.push({ pathname: '/watch/[uuid]', params: { uuid: item.UUID } });
	};

	return (
		<Modal
			visible={visible}
			animationType="fade"
			statusBarTranslucent
			onRequestClose={closeSearch}
		>
			<SafeAreaView style={styles.modalRoot}>
				<View style={styles.searchRow}>
					<View style={styles.inputWrap}>
						<Ionicons name="search" size={18} color={COLORS.mutedLight} />
						<TextInput
							autoFocus
							value={query}
							onChangeText={(next) => {
								setQuery(next);
								setQuerying(true);
								setTimeout(() => setQuerying(false), 120);
							}}
							placeholder="Search series…"
							placeholderTextColor={COLORS.muted}
							style={styles.input}
							autoCapitalize="none"
							autoCorrect={false}
							returnKeyType="search"
							onSubmitEditing={() => {
								if (matches[0]) selectSeries(matches[0].series);
							}}
						/>
						{query.length > 0 ? (
							<Pressable onPress={() => setQuery('')} hitSlop={8}>
								<Ionicons name="close-circle" size={19} color={COLORS.mutedLight} />
							</Pressable>
						) : null}
					</View>
					<Pressable onPress={closeSearch} style={styles.cancelButton}>
						<Text style={styles.cancelText}>Cancel</Text>
					</Pressable>
				</View>

				<FlatList
					data={matches}
					keyExtractor={(item) => item.series.UUID}
					keyboardShouldPersistTaps="handled"
					contentContainerStyle={styles.listContent}
					ListEmptyComponent={
						<View style={styles.empty}>
							{seriesLoading || querying ? (
								<ActivityIndicator color={COLORS.accent} />
							) : (
								<>
									<Ionicons
										name={query.trim() ? 'search-outline' : 'tv-outline'}
										size={28}
										color={COLORS.muted}
									/>
									<Text style={styles.emptyTitle}>
										{query.trim()
											? 'No matching series'
											: 'Search the CineFinn library'}
									</Text>
									<Text style={styles.emptyText}>
										{query.trim()
											? 'Try a shorter title or check the spelling.'
											: 'Start typing a series name to jump straight to it.'}
									</Text>
								</>
							)}
						</View>
					}
					renderItem={({ item }) => (
						<Pressable
							onPress={() => selectSeries(item.series)}
							style={({ pressed }) => [styles.result, pressed && styles.pressed]}
						>
							<View style={styles.resultIcon}>
								<Ionicons name="play-circle-outline" size={24} color={COLORS.accent} />
							</View>
							<View style={styles.resultBody}>
								<Text style={styles.resultTitle} numberOfLines={1}>
									{item.before}
									<Text style={styles.resultMatch}>{item.matched}</Text>
									{item.after}
								</Text>
								<Text style={styles.resultMeta} numberOfLines={1}>
									{(item.series.tags ?? []).slice(0, 3).join(' · ') || 'Series'}
								</Text>
							</View>
							<Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
						</Pressable>
					)}
					ListHeaderComponent={
						matches.length > 0 ? (
							<Text style={styles.resultCount}>
								{matches.length} {matches.length === 1 ? 'result' : 'results'}
							</Text>
						) : null
					}
				/>
			</SafeAreaView>
		</Modal>
	);
}

const styles = StyleSheet.create({
	trigger: {
		width: 38,
		height: 38,
		borderRadius: 19,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	modalRoot: {
		flex: 1,
		backgroundColor: COLORS.bg,
	},
	searchRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingHorizontal: 14,
		paddingVertical: 10,
	},
	inputWrap: {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		height: 44,
		paddingHorizontal: 12,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.borderStrong,
	},
	input: {
		flex: 1,
		color: COLORS.text,
		fontSize: 15,
		paddingVertical: 0,
	},
	cancelButton: {
		paddingHorizontal: 4,
		paddingVertical: 8,
	},
	cancelText: {
		color: COLORS.textSecondary,
		fontSize: 14,
		fontWeight: '700',
	},
	listContent: {
		paddingHorizontal: 14,
		paddingBottom: 32,
	},
	resultCount: {
		color: COLORS.muted,
		fontSize: 11,
		fontWeight: '800',
		letterSpacing: 0.7,
		textTransform: 'uppercase',
		marginBottom: 6,
		marginLeft: 2,
	},
	result: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 11,
		paddingHorizontal: 12,
		paddingVertical: 11,
		borderRadius: RADIUS.md,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
		marginTop: 7,
	},
	resultIcon: {
		width: 38,
		height: 38,
		borderRadius: 11,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	resultBody: {
		flex: 1,
		minWidth: 0,
	},
	resultTitle: {
		color: COLORS.text,
		fontSize: 14.5,
		fontWeight: '700',
	},
	resultMatch: {
		color: COLORS.accentLight,
	},
	resultMeta: {
		color: COLORS.mutedLight,
		fontSize: 11.5,
		marginTop: 2,
	},
	empty: {
		alignItems: 'center',
		gap: 8,
		paddingVertical: 60,
		paddingHorizontal: 32,
	},
	emptyTitle: {
		color: COLORS.text,
		fontSize: 15,
		fontWeight: '700',
	},
	emptyText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		textAlign: 'center',
	},
	pressed: {
		opacity: 0.75,
	},
});
