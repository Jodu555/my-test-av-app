import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { COLORS } from '@/constants/theme';
import { EpisodeCard } from '@/components/EpisodeCard';
import { SeriesCard } from '@/components/SeriesCard';
import useStore from '@/hooks/useStore';
import { formatRuntime, pad2 } from '@/lib/format';
import {
	languageShort,
	previewImageUrl,
	watchProgressPercent,
} from '@/lib/media';
import type { CarouselResponseItem, FrontendSeries } from '@/types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface RecommendationCarouselProps {
	carousel: CarouselResponseItem;
	onAddSeries: (series: { UUID: string; title: string }) => void;
}

function Rail<T>({ items, stride, meta, identify, renderItem }: {
	items: T[];
	stride: number;
	meta: CarouselResponseItem['additionalMeta'];
	identify: (item: T) => string;
	renderItem: ListRenderItem<T>;
}) {
	const focused = useIsFocused();
	const ref = useRef<FlatList<T>>(null);
	const offset = useRef(0);
	const touching = useRef(false);
	const lastInteraction = useRef(0);
	const [width, setWidth] = useState(0);
	const span = items.length * stride;
	const maxOffset = span + 20 - width;
	const loop = !!meta?.wrapAround && width > 0 && maxOffset > 0 && items.length > 1;
	const data = useMemo(() => loop ? [...items, ...items, ...items] : items, [items, loop]);
	const interval = meta?.autoplay ?? 0;

	useEffect(() => {
		offset.current = loop ? span : 0;
		ref.current?.scrollToOffset({ offset: offset.current, animated: false });
	}, [loop, span]);

	useEffect(() => {
		if (!focused || !width || interval <= 0 || maxOffset <= 0 || items.length < 2) return;
		const timer = setInterval(() => {
			if (touching.current || Date.now() - lastInteraction.current < interval || AppState.currentState !== 'active') return;
			const x = offset.current;
			if (!loop && x >= maxOffset - 1) return;
			const next = (Math.floor((x + 1) / stride) + 1) * stride;
			ref.current?.scrollToOffset({ offset: loop ? next : Math.min(next, maxOffset), animated: true });
		}, interval);
		return () => clearInterval(timer);
	}, [focused, interval, items.length, loop, maxOffset, stride, width]);

	return <FlatList
		ref={ref}
		data={data}
		horizontal
		onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
		keyExtractor={(item, index) => `${index}:${identify(item)}`}
		getItemLayout={(_, index) => ({ length: stride, offset: stride * index, index })}
		onTouchStart={() => { touching.current = true; }}
		onTouchCancel={() => { touching.current = false; }}
		onTouchEnd={() => { touching.current = false; lastInteraction.current = Date.now(); }}
		onScrollBeginDrag={() => { lastInteraction.current = Date.now(); }}
		scrollEventThrottle={16}
		onScroll={({ nativeEvent }) => {
			const x = nativeEvent.contentOffset.x;
			// Recenter on the same card in the middle copy before the user reaches an edge.
			const next = !loop ? x : x < span / 2 ? x + span : x >= span * 2 ? x - span : x;
			offset.current = next;
			if (next !== x) ref.current?.scrollToOffset({ offset: next, animated: false });
		}}
		showsHorizontalScrollIndicator={false}
		contentContainerStyle={styles.rowContent}
		ItemSeparatorComponent={() => <View style={styles.separator} />}
		renderItem={renderItem}
	/>;
}

function carouselIcon(carousel: CarouselResponseItem): IoniconName {
	const id = (carousel.id || '').toLowerCase();
	if (id.includes('newly')) return 'flame';
	if (id.includes('still-running')) return 'pulse';
	if (id.includes('new-released')) return 'notifications';
	if (id.includes('watch-again')) return 'refresh-circle';
	if (id.includes('continue')) return 'play-circle';
	if (id.includes('marathon')) return 'hourglass';
	return carousel.type === 'entity' ? 'play-circle' : 'film';
}

export function RecommendationCarousel({ carousel, onAddSeries }: RecommendationCarouselProps) {
	const router = useRouter();
	const authToken = useStore((state) => state.authToken);
	const seriesByUUID = useStore((state) => state.seriesByUUID);

	const seriesItems = useMemo(() => {
		if (carousel.type !== 'series') return [];
		return carousel.items
			.map((item) => seriesByUUID[item.UUID])
			.filter((series): series is FrontendSeries => Boolean(series));
	}, [carousel, seriesByUUID]);

	if (carousel.type === 'series' && seriesItems.length === 0) return null;
	if (carousel.type === 'entity' && carousel.items.length === 0) return null;

	const showNew = Boolean(carousel.additionalMeta?.showNewRibbon);
	const showCount = carousel.additionalMeta?.showWatchableCount !== false;

	return (
		<View style={styles.section}>
			<View style={styles.header}>
				<View style={styles.iconBox}>
					<Ionicons name={carouselIcon(carousel)} size={16} color={COLORS.accent} />
				</View>
				<View style={styles.headerText}>
					<Text style={styles.title} numberOfLines={1}>
						{carousel.title}
					</Text>
					{carousel.description ? (
						<Text style={styles.description} numberOfLines={1}>
							{carousel.description}
						</Text>
					) : null}
				</View>
			</View>

			{carousel.type === 'series' ? (
				<Rail
					items={seriesItems}
					stride={144}
					meta={carousel.additionalMeta}
					identify={(item) => item.UUID}
					renderItem={({ item }) => (
						<SeriesCard
							series={item}
							width={132}
							showNewRibbon={showNew}
							showEpisodeCount={showCount}
							onPress={() =>
								router.push({ pathname: '/watch/[uuid]', params: { uuid: item.UUID } })
							}
							onAdd={() => onAddSeries({ UUID: item.UUID, title: item.title })}
						/>
					)}
				/>
			) : (
				<Rail
					items={carousel.items}
					stride={250}
					meta={carousel.additionalMeta}
					identify={(item) => item.entity.UUID || item.entity.watchable_UUID}
					renderItem={({ item }) => {
						const entity = item.entity;
						const series = seriesByUUID[entity.serie_UUID];
						const isEpisode = entity.watchable_UUID.startsWith('EP-');
						const additional = entity.additional;
						const entityLabel = isEpisode
							? `S${pad2(additional?.season ?? 0)} E${pad2(additional?.episode ?? 0)}`
							: 'Movie';
						const thumbnail = previewImageUrl(
							entity.serie_UUID,
							entity.watchable_UUID,
							entity.UUID,
							additional?.imageFile || '',
							authToken,
						);
						const progress = watchProgressPercent(item.watchTime, [entity]);

						return (
							<EpisodeCard
								seriesTitle={series?.title ?? 'CineFinn'}
								thumbnailUri={thumbnail}
								entityLabel={entityLabel}
								progressPercent={progress}
								subtitle={`${languageShort(entity.lang)} · ${formatRuntime(entity.runtime)}`}
								onPress={() => {
									if (isEpisode) {
										router.push({
											pathname: '/watch/[uuid]',
											params: {
												uuid: entity.serie_UUID,
												episode: entity.watchable_UUID,
											},
										});
									} else {
										router.push({
											pathname: '/watch/[uuid]',
											params: {
												uuid: entity.serie_UUID,
												movie: entity.watchable_UUID,
											},
										});
									}
								}}
							/>
						);
					}}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	section: {
		marginTop: 26,
	},
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 16,
		marginBottom: 12,
	},
	iconBox: {
		width: 30,
		height: 30,
		borderRadius: 9,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 10,
	},
	headerText: {
		flex: 1,
	},
	title: {
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '800',
		letterSpacing: 0.1,
	},
	description: {
		color: COLORS.muted,
		fontSize: 12,
		marginTop: 2,
	},
	rowContent: {
		paddingHorizontal: 16,
	},
	separator: {
		width: 12,
	},
});
