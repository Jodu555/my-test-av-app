import { Ionicons } from '@expo/vector-icons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoPlayerStatus, VideoView } from 'expo-video';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
	ActivityIndicator,
	PanResponder,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	type GestureResponderEvent,
	type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { Details, Disclosure } from '@/components/ToolPanel';
import { getErrorMessage } from '@/lib/api';
import { formatDuration } from '@/lib/format';
import { getActiveRmvcSession } from '@/lib/rmvcSession';
import { subscribeSocketBus } from '@/lib/socketBus';
import { emitSocketEvent } from '@/lib/socketClient';
import type { VideoSegment } from '@/types';

export interface SeekRequest {
	id: number;
	time: number;
}

interface VideoPlayerProps {
	fullscreen: boolean;
	onToggleFullscreen: () => void;
	sourceUrl: string;
	developerMode?: boolean;
	segments?: VideoSegment[];
	skipSegments?: boolean;
	previewUrl?: (time: number) => string;
	/** Entity UUID (episode/movie). Language switches keep the same key. */
	entityKey: string;
	/** Start playback once the source is ready after mounting. */
	autoPlayOnMount?: boolean;
	/** Pause (without clearing position) while the screen is out of focus. */
	paused?: boolean;
	seekRequest?: SeekRequest | null;
	title?: string;
	showTitleContainer?: boolean;
	initialVolume?: number;
	canPrevious?: boolean;
	canNext?: boolean;
	onPrevious?: () => void;
	onNext?: () => void;
	onVolumeChange?: (volume: number) => void;
	onTimeUpdate: (time: number) => void;
	onEnded: (time: number) => void;
	onPlayingChange?: (isPlaying: boolean) => void;
}

const PROGRESS_SEND_INTERVAL_MS = 5000;
const CONTROLS_HIDE_DELAY_MS = 3600;
const DOUBLE_TAP_MS = 280;
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const android = Platform.OS === 'android';

function clamp(value: number, min: number, max: number): number {
	if (!Number.isFinite(value)) return min;
	return Math.max(min, Math.min(max, value));
}

interface VideoSliderProps {
	value: number;
	segments?: VideoSegment[];
	max: number;
	bufferedMax?: number;
	onSlide: (value: number) => void;
	onSlideComplete: (value: number) => void;
	compact?: boolean;
	tint?: string;
}

function VideoSlider({
	value,
	segments,
	max,
	bufferedMax = 0,
	onSlide,
	onSlideComplete,
	compact = false,
	tint = COLORS.accent,
}: VideoSliderProps) {
	const [width, setWidth] = useState(0);
	const widthRef = useRef(0);
	const dragStartRef = useRef({ pageX: 0, locationX: 0 });
	// Keep the responder that received the initial touch throughout a drag.
	const slider = useRef({ max, onSlide, onSlideComplete });
	slider.current = { max, onSlide, onSlideComplete };

	const valueFromEvent = (event: GestureResponderEvent): number => {
		const localX =
			dragStartRef.current.locationX + (event.nativeEvent.pageX - dragStartRef.current.pageX);
		const ratio = widthRef.current > 0 ? clamp(localX / widthRef.current, 0, 1) : 0;
		return ratio * slider.current.max;
	};

	const responder = useMemo(
		() =>
			PanResponder.create({
				onStartShouldSetPanResponder: () => true,
				onMoveShouldSetPanResponder: () => true,
				onPanResponderGrant: (event) => {
					dragStartRef.current = {
						pageX: event.nativeEvent.pageX,
						locationX: event.nativeEvent.locationX,
					};
					const next = valueFromEvent(event);
					slider.current.onSlide(next);
				},
				onPanResponderMove: (event) => {
					const next = valueFromEvent(event);
					slider.current.onSlide(next);
				},
				onPanResponderRelease: (event) => {
					const next = valueFromEvent(event);
					slider.current.onSlideComplete(next);
				},
				onPanResponderTerminate: (event) => {
					const next = valueFromEvent(event);
					slider.current.onSlideComplete(next);
				},
			}),
		[],
	);

	const handleLayout = (event: LayoutChangeEvent) => {
		const nextWidth = event.nativeEvent.layout.width;
		setWidth(nextWidth);
		widthRef.current = nextWidth;
	};

	const safeMax = max > 0 ? max : 1;
	const progress = clamp(value / safeMax, 0, 1);
	const buffered = clamp(bufferedMax / safeMax, 0, 1);

	return (
		<View
			{...responder.panHandlers}
			onLayout={handleLayout}
			hitSlop={{ top: 8, bottom: 8 }}
			style={compact ? styles.volumeTouch : styles.seekTouch}
			accessibilityRole="adjustable"
			accessibilityLabel={compact ? 'Volume' : 'Playback position'}
			accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
			onAccessibilityAction={({ nativeEvent }) => {
				const step = compact ? 0.1 : 5;
				onSlideComplete(clamp(value + (nativeEvent.actionName === 'increment' ? step : -step), 0, safeMax));
			}}
			accessibilityValue={{ min: 0, max: compact ? 100 : Math.round(safeMax),
				now: Math.round(compact ? value * 100 : value) }}
		>
			<View pointerEvents="none" style={[styles.sliderTrack, compact && styles.volumeTrack]}>
				{buffered > 0 ? (
					<View
						style={[
							styles.sliderBuffered,
							{ width: `${Math.max(0, buffered * 100)}%` as `${number}%` },
						]}
					/>
				) : null}
				<View
					style={[
						styles.sliderFill,
						{ width: `${progress * 100}%` as `${number}%`, backgroundColor: tint },
					]}
				/>
				{segments?.map((segment) => (
					<View key={`${segment.type}-${segment.startms}`} style={{
						position: 'absolute', height: '100%', backgroundColor: COLORS.warning,
						left: `${100 * segment.startms / safeMax}%`,
						width: `${100 * (segment.endms - segment.startms) / safeMax}%`,
					}} />
				))}
			</View>
			{!compact && width > 0 ? (
				<View
					pointerEvents="none"
					style={[
						styles.sliderThumb,
						{
							left: clamp(progress * width - 6, 0, Math.max(0, width - 12)),
						},
					]}
				/>
			) : null}
		</View>
	);
}

/**
 * Native custom video player built on expo-video.
 *
 * Render with `key={entity.UUID}` so switching episodes/movies mounts a fresh
 * player and flushes the old entity's final progress. Language switches keep
 * the same key and preserve position + playback state.
 */
export function VideoPlayer({
	fullscreen,
	onToggleFullscreen,
	sourceUrl,
	developerMode = false,
	segments,
	skipSegments = false,
	previewUrl,
	entityKey,
	autoPlayOnMount = false,
	paused = false,
	seekRequest,
	title,
	showTitleContainer = true,
	initialVolume = 1,
	canPrevious = false,
	canNext = false,
	onPrevious,
	onNext,
	onVolumeChange,
	onTimeUpdate,
	onEnded,
	onPlayingChange,
}: VideoPlayerProps) {
	const insets = useSafeAreaInsets();
	const frame = useSafeAreaFrame();
	const initialVolumeRef = useRef(clamp(initialVolume, 0, 1));
	// Keep the native player alive across language changes. replaceAsync below
	// restores the old position and playback state after the new source loads.
	const initialSource = useRef(sourceUrl);
	// On web replaceAsync sets the DOM src and calls play before React writes
	// src again. Use a single declarative load there, including for paused video.
	const web = Platform.OS === 'web';
	const player = useVideoPlayer(web ? sourceUrl : initialSource.current, (instance) => {
		instance.loop = false;
		instance.showNowPlayingNotification = true;
		instance.staysActiveInBackground = true;
		instance.volume = initialVolumeRef.current;
		instance.muted = initialVolumeRef.current === 0;
		instance.preservesPitch = true;
	});

	const videoViewRef = useRef<VideoView>(null);

	const [status, setStatus] = useState<VideoPlayerStatus>(player.status);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [retrying, setRetrying] = useState(false);
	const [isPlaying, setIsPlaying] = useState(player.playing);
	const [ended, setEnded] = useState(false);
	const [controlsVisible, setControlsVisible] = useState(true);
	const [interactionTick, setInteractionTick] = useState(0);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(Math.max(0, player.duration || 0));
	const chapters = useMemo(() => Array.isArray(segments) ? segments.filter((segment) =>
		(segment?.type === 'intro' || segment?.type === 'outro') &&
		Number.isFinite(segment.startms) && Number.isFinite(segment.endms) &&
		segment.startms >= 0 && segment.endms > segment.startms && segment.endms <= duration
	) : [], [segments, duration]);
	const chapter = chapters.find((item) => currentTime >= item.startms && currentTime < item.endms);
	const skipped = useRef(new Set<string>());
	const [bufferedPosition, setBufferedPosition] = useState(0);
	const [scrubPreview, setScrubPreview] = useState<number | null>(null);
	const [speed, setSpeed] = useState(1);
	const [volume, setVolume] = useState(initialVolumeRef.current);
	const [muted, setMuted] = useState(player.muted);
	const [pictureInPicture, setPictureInPicture] = useState(false);
	const [firstFrameRendered, setFirstFrameRendered] = useState(false);
	const [feedback, setFeedback] = useState<string | null>(null);
	const [videoLayoutWidth, setVideoLayoutWidth] = useState(0);

	// Expo's separate Android fullscreen activity normally owns the wake lock.
	// Scope it to the visible, playing video when using our own controls.
	const wakeTag = useId();
	useEffect(() => {
		if (web || paused || !isPlaying || pictureInPicture) return;
		void activateKeepAwakeAsync(wakeTag).catch(() => undefined);
		return () => { void deactivateKeepAwake(wakeTag).catch(() => undefined); };
	}, [web, paused, isPlaying, pictureInPicture, wakeTag]);

	const previousRef = useRef({ entityKey, sourceUrl });
	const firstRenderRef = useRef(true);
	const initialAutoPlayRef = useRef(autoPlayOnMount);
	const lastSentAtRef = useRef(0);
	const lastSeekIdRef = useRef<number | null>(null);
	const onTimeUpdateRef = useRef(onTimeUpdate);
	const onEndedRef = useRef(onEnded);
	const onPlayingChangeRef = useRef(onPlayingChange);
	const onVolumeChangeRef = useRef(onVolumeChange);
	const onPreviousRef = useRef(onPrevious);
	const onNextRef = useRef(onNext);
	onPreviousRef.current = onPrevious;
	onNextRef.current = onNext;
	const pendingSeekRef = useRef<number | null>(null);
	const pendingPlayRef = useRef(false);
	const webSnapshot = useRef({ time: 0, playing: false, speed: 1, muted: false });
	useLayoutEffect(() => {
		if (!web) return;
		return () => {
			// Capture before expo-video detaches the old element in its passive cleanup.
			webSnapshot.current = {
				time: player.currentTime, playing: player.playing,
				speed: player.playbackRate, muted: player.muted,
			};
			player.pause();
		};
	}, [player, web]);

	useEffect(() => {
		player.timeUpdateEventInterval = 1;
		return () => {
			if (web) player.timeUpdateEventInterval = 0;
		};
	}, [player, web]);
	const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const lastTapRef = useRef({ time: 0, x: 0 });
	const lastDragEnd = useRef(0);
	const widthRef = useRef(0);
	const durationRef = useRef(0);
	const scrubRef = useRef<{
		active: boolean;
		startTime: number;
		startX: number;
		preview: number;
	} | null>(null);
	const [scrubbing, setScrubbing] = useState(false);
	const previewFrame = scrubPreview == null ? '' : previewUrl?.(scrubPreview);
	const [preview, setPreview] = useState('');
	useEffect(() => {
		if (!previewFrame) {
			setPreview('');
			return;
		}
		const timer = setTimeout(() => setPreview(previewFrame), 90);
		return () => clearTimeout(timer);
	}, [previewFrame]);

	useEffect(() => {
		const next = clamp(initialVolume, 0, 1);
		if (initialVolumeRef.current === next) return;
		initialVolumeRef.current = next;
		player.volume = next;
		player.muted = next === 0;
	}, [initialVolume, player]);

	onTimeUpdateRef.current = onTimeUpdate;
	onEndedRef.current = onEnded;
	onPlayingChangeRef.current = onPlayingChange;
	onVolumeChangeRef.current = onVolumeChange;
	widthRef.current = videoLayoutWidth;

	const clearHideTimer = useCallback(() => {
		if (hideTimerRef.current) {
			clearTimeout(hideTimerRef.current);
			hideTimerRef.current = null;
		}
	}, []);

	const bumpInteraction = useCallback(() => {
		setInteractionTick((value) => value + 1);
		setControlsVisible(true);
	}, []);

	useEffect(() => {
		if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
		lastTapRef.current = { time: 0, x: 0 };
		bumpInteraction();
	}, [fullscreen, frame.width, frame.height, bumpInteraction]);

	const showFeedback = useCallback((message: string) => {
		setFeedback(message);
		if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
		feedbackTimerRef.current = setTimeout(() => setFeedback(null), 900);
	}, []);

	const flushPendingRestore = useCallback(() => {
		const pendingSeek = pendingSeekRef.current;
		if (pendingSeek != null) {
			pendingSeekRef.current = null;
			if (Number.isFinite(pendingSeek) && pendingSeek > 0) {
				try {
					player.currentTime = pendingSeek;
					setCurrentTime(pendingSeek);
				} catch {
					// Seeking before the source is ready is harmless.
				}
			}
		}
		if (pendingPlayRef.current) {
			pendingPlayRef.current = false;
			try {
				player.play();
			} catch {
				// Ignore; the user can press play manually.
			}
		}
	}, [player]);

	useEventListener(player, 'statusChange', ({ status: nextStatus, error }) => {
		setStatus(nextStatus);
		if (nextStatus === 'error') {
			setErrorMessage(error?.message || 'This video could not be played.');
		} else if (nextStatus === 'readyToPlay') {
			setErrorMessage(null);
			const nextDuration = player.duration;
			if (Number.isFinite(nextDuration) && nextDuration > 0) {
				setDuration(nextDuration);
				durationRef.current = nextDuration;
			}
			flushPendingRestore();
		}
	});

	useEventListener(player, 'sourceLoad', ({ duration: loadedDuration }) => {
		if (Number.isFinite(loadedDuration) && loadedDuration > 0) {
			setDuration(loadedDuration);
			durationRef.current = loadedDuration;
		}
		flushPendingRestore();
	});

	useEventListener(player, 'timeUpdate', ({ currentTime: nextTime, bufferedPosition: nextBuffered }) => {
		const time = Number.isFinite(nextTime) ? Math.max(0, nextTime) : 0;
		setCurrentTime(time);
		setBufferedPosition(Number.isFinite(nextBuffered) ? Math.max(0, nextBuffered) : 0);
		const nextDuration = player.duration;
		if (Number.isFinite(nextDuration) && nextDuration > 0) {
			setDuration(nextDuration);
			durationRef.current = nextDuration;
		}
		if (time <= 0) return;
		const now = Date.now();
		if (now - lastSentAtRef.current >= PROGRESS_SEND_INTERVAL_MS) {
			lastSentAtRef.current = now;
			onTimeUpdateRef.current(time);
		}
	});

	useEventListener(player, 'playingChange', ({ isPlaying: nextPlaying }) => {
		setIsPlaying(nextPlaying);
		onPlayingChangeRef.current?.(nextPlaying);
		if (nextPlaying) setEnded(false);
		if (!paused && getActiveRmvcSession()) {
			emitSocketEvent('rmvc-send-videoStateChange', { isPlaying: nextPlaying });
		}
		bumpInteraction();
		if (!nextPlaying) {
			const time = player.currentTime;
			if (Number.isFinite(time) && time > 1) {
				lastSentAtRef.current = Date.now();
				onTimeUpdateRef.current(time);
			}
		}
	});

	useEventListener(player, 'playbackRateChange', ({ playbackRate }) => {
		if (Number.isFinite(playbackRate)) setSpeed(playbackRate);
	});

	useEventListener(player, 'volumeChange', ({ volume: nextVolume }) => {
		if (Number.isFinite(nextVolume)) setVolume(clamp(nextVolume, 0, 1));
	});

	useEventListener(player, 'mutedChange', ({ muted: nextMuted }) => {
		setMuted(Boolean(nextMuted));
	});

	useEventListener(player, 'playToEnd', () => {
		const rawTime = player.duration || player.currentTime || 0;
		const time = Number.isFinite(rawTime) ? rawTime : 0;
		lastSentAtRef.current = Date.now();
		if (time > 0) onTimeUpdateRef.current(time);
		setEnded(true);
		setControlsVisible(true);
		onEndedRef.current(time);
	});

	// React to source changes after the initial mount.
	useEffect(() => {
		if (firstRenderRef.current) {
			firstRenderRef.current = false;
			if (initialAutoPlayRef.current) {
				pendingPlayRef.current = true;
				try {
					player.play();
				} catch {
					// Playback will be retried when the source finishes loading.
				}
			}
			return;
		}

		const previous = previousRef.current;
		if (previous.sourceUrl === sourceUrl && previous.entityKey === entityKey) return;
		const sameEntity = previous.entityKey === entityKey;
		const wasPlaying = web ? webSnapshot.current.playing : player.playing;
		const previousTime = web ? webSnapshot.current.time : player.currentTime || 0;

		previousRef.current = { entityKey, sourceUrl };
		setFirstFrameRendered(false);
		setErrorMessage(null);
		setEnded(false);
		setScrubPreview(null);
		setScrubbing(false);
		setFeedback(null);

		pendingSeekRef.current = sameEntity && previousTime > 0.5 ? previousTime : null;
		pendingPlayRef.current = wasPlaying;
		if (web) {
			setStatus(player.status);
			setIsPlaying(false);
			player.playbackRate = webSnapshot.current.speed;
			player.muted = webSnapshot.current.muted;
			if (player.status === 'readyToPlay') flushPendingRestore();
			return;
		}

		let cancelled = false;
		(async () => {
			try {
				await player.replaceAsync(sourceUrl);
				if (cancelled) return;
				if (player.status === 'readyToPlay') flushPendingRestore();
			} catch (error) {
				if (!cancelled) {
					setErrorMessage(getErrorMessage(error, 'Could not load this video.'));
				}
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [entityKey, sourceUrl, player, web, flushPendingRestore]);

	// Stop playback when the screen loses focus or the app navigates away.
	useEffect(() => {
		if (!paused) return;
		pendingPlayRef.current = false;
		try {
			player.pause();
		} catch {
			// Ignore; the player may not be ready yet.
		}
	}, [paused, player]);

	// Explicit seek requests ("Jump to latest").
	useEffect(() => {
		if (!seekRequest) return;
		if (lastSeekIdRef.current === seekRequest.id) return;
		lastSeekIdRef.current = seekRequest.id;
		if (Number.isFinite(seekRequest.time) && seekRequest.time > 0) {
			if (player.status !== 'readyToPlay') {
				pendingSeekRef.current = seekRequest.time;
				return;
			}
			try {
				player.currentTime = seekRequest.time;
				setCurrentTime(seekRequest.time);
			} catch {
				// Ignore.
			}
		}
	}, [seekRequest, player]);

	// Audio can start before Android has painted any video. Keep the controls
	// available until the first frame, even if playback reports "playing".
	const waitingForFrame = android && !firstFrameRendered;
	useEffect(() => {
		clearHideTimer();
		if (!controlsVisible || !isPlaying || waitingForFrame || scrubbing || ended || errorMessage) return;
		hideTimerRef.current = setTimeout(() => {
			setControlsVisible(false);
		}, CONTROLS_HIDE_DELAY_MS);
		return clearHideTimer;
	}, [
		controlsVisible,
		isPlaying,
		waitingForFrame,
		scrubbing,
		ended,
		errorMessage,
		interactionTick,
		clearHideTimer,
	]);

	// Final progress update on unmount + clear timers.
	useEffect(() => {
		return () => {
			if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
			if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
			if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
			try {
				const time = player.currentTime;
				if (Number.isFinite(time) && time > 1) {
					onTimeUpdateRef.current(time);
				}
			} catch {
				// Player may already be released.
			}
		};
	}, [player]);

	const togglePlay = useCallback(() => {
		bumpInteraction();
		try {
			if (player.playing) {
				player.pause();
				showFeedback('Paused');
			} else {
				if (ended) {
					player.currentTime = 0;
					setEnded(false);
				}
				player.play();
				showFeedback('Playing');
			}
		} catch {
			// Ignore if player is not ready.
		}
	}, [bumpInteraction, ended, player, showFeedback]);

	const skipBy = useCallback(
		(seconds: number) => {
			bumpInteraction();
			const durationValue = durationRef.current || player.duration || 0;
			const base = scrubPreview ?? player.currentTime ?? 0;
			const target = clamp(base + seconds, 0, durationValue > 0 ? durationValue : Number.MAX_SAFE_INTEGER);
			try {
				player.currentTime = target;
				setCurrentTime(target);
				showFeedback(seconds > 0 ? `+${seconds}s` : `${seconds}s`);
			} catch {
				// Ignore.
			}
		},
		[bumpInteraction, player, scrubPreview, showFeedback],
	);

	const seekTo = useCallback(
		(time: number) => {
			const durationValue = durationRef.current || player.duration || 0;
			const target = clamp(time, 0, durationValue > 0 ? durationValue : Number.MAX_SAFE_INTEGER);
			try {
				player.currentTime = target;
				setCurrentTime(target);
				if (target > 0) onTimeUpdateRef.current(target);
			} catch {
				// Ignore.
			}
		},
		[player],
	);

	const jumpPastChapter = useCallback(() => {
		if (!chapter) return;
		skipped.current.add(chapter.type);
		seekTo(chapter.endms);
		showFeedback(`Skipped ${chapter.type}`);
	}, [chapter, seekTo, showFeedback]);

	useEffect(() => {
		if (skipSegments && isPlaying && !paused && !scrubbing && status === 'readyToPlay' &&
			chapter && !skipped.current.has(chapter.type)) jumpPastChapter();
	}, [chapter, skipSegments, isPlaying, paused, scrubbing, status, jumpPastChapter]);

	const cycleSpeed = useCallback(() => {
		bumpInteraction();
		const currentIndex = SPEEDS.findIndex((value) => Math.abs(value - player.playbackRate) < 0.01);
		const next = SPEEDS[(currentIndex + 1) % SPEEDS.length];
		try {
			player.playbackRate = next;
			setSpeed(next);
			showFeedback(`${next}× speed`);
		} catch {
			// Ignore.
		}
	}, [bumpInteraction, player, showFeedback]);

	const toggleMute = useCallback(() => {
		bumpInteraction();
		try {
			const nextMuted = !player.muted;
			player.muted = nextMuted;
			if (!nextMuted && player.volume === 0) player.volume = clamp(initialVolumeRef.current || 0.5, 0, 1);
			setMuted(nextMuted);
			showFeedback(nextMuted ? 'Muted' : `Volume ${Math.round((nextMuted ? 0 : player.volume) * 100)}%`);
		} catch {
			// Ignore.
		}
	}, [bumpInteraction, player, showFeedback]);

	const handleVolumeSlide = useCallback(
		(nextVolume: number) => {
			const clamped = clamp(nextVolume, 0, 1);
			bumpInteraction();
			try {
				player.volume = clamped;
				player.muted = clamped <= 0.001;
				setVolume(clamped);
				setMuted(clamped <= 0.001);
			} catch {
				// Ignore.
			}
		},
		[bumpInteraction, player],
	);

	const commitVolume = useCallback(
		(nextVolume: number) => {
			const clamped = clamp(nextVolume, 0, 1);
			handleVolumeSlide(clamped);
			initialVolumeRef.current = clamped;
			onVolumeChangeRef.current?.(clamped);
			showFeedback(clamped <= 0.001 ? 'Muted' : `Volume ${Math.round(clamped * 100)}%`);
		},
		[handleVolumeSlide, showFeedback],
	);

	// Remote Video Control (RMVC) receiver actions while a session is active.
	useEffect(() => {
		if (paused) return;
		const runAction = (action: string) => {
			if (!getActiveRmvcSession()) return;
			bumpInteraction();
			try {
				switch (action) {
					case 'play':
						player.play();
						showFeedback('Remote: play');
						break;
					case 'pause':
						player.pause();
						showFeedback('Remote: pause');
						break;
					case 'forward':
						skipBy(5);
						break;
					case 'backward':
						skipBy(-5);
						break;
					case 'nextEp':
						onNextRef.current?.();
						break;
					case 'prevEp':
						onPreviousRef.current?.();
						break;
					case 'volHigh': {
						const next = clamp((player.muted ? 0 : player.volume) + 0.1, 0, 1);
						commitVolume(next);
						break;
					}
					case 'volDown': {
						const next = clamp((player.muted ? 0 : player.volume) - 0.1, 0, 1);
						commitVolume(next);
						break;
					}
					default:
						break;
				}
			} catch {
				// Ignore remote actions while the player is not ready.
			}
		};
		const unsubscribeAction = subscribeSocketBus('rmvc-action', (payload) => {
			if (typeof payload === 'string') runAction(payload);
		});
		const unsubscribeGetState = subscribeSocketBus('rmvc-get-video-state', () => {
			if (!getActiveRmvcSession()) return;
			emitSocketEvent('rmvc-send-videoStateChange', {
				isPlaying: Boolean(player.playing),
			});
		});
		return () => {
			unsubscribeAction();
			unsubscribeGetState();
		};
	}, [paused, bumpInteraction, commitVolume, player, showFeedback, skipBy]);

	const togglePip = useCallback(async () => {
		bumpInteraction();
		try {
			if (pictureInPicture) await videoViewRef.current?.stopPictureInPicture();
			else await videoViewRef.current?.startPictureInPicture();
		} catch {
			showFeedback('Picture-in-picture unavailable');
		}
	}, [bumpInteraction, pictureInPicture, showFeedback]);

	const handleSurfacePress = (event: GestureResponderEvent) => {
		const now = Date.now();
		// A browser may dispatch click immediately after a mouse drag ends.
		if (web && now - lastDragEnd.current < 80) return;
		const width = widthRef.current || 1;
		// RN Web forwards a DOM click from Pressable; it uses offsetX.
		const locationX = event.nativeEvent.locationX ??
			(event.nativeEvent as unknown as MouseEvent).offsetX ?? width / 2;
		const last = lastTapRef.current;
		if (now - last.time <= DOUBLE_TAP_MS && Math.abs(locationX - last.x) <= 90) {
			lastTapRef.current = { time: 0, x: 0 };
			if (singleTapTimerRef.current) {
				clearTimeout(singleTapTimerRef.current);
				singleTapTimerRef.current = null;
			}
			if (locationX < width * 0.4) {
				skipBy(-5);
			} else if (locationX > width * 0.6) {
				skipBy(5);
			} else {
				togglePlay();
			}
			return;
		}
		lastTapRef.current = { time: now, x: locationX };
		clearHideTimer();
		if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
		singleTapTimerRef.current = setTimeout(() => {
			singleTapTimerRef.current = null;
			lastTapRef.current = { time: 0, x: 0 };
			if (controlsVisible) {
				setControlsVisible(false);
				clearHideTimer();
			} else {
				bumpInteraction();
			}
		}, DOUBLE_TAP_MS);
	};

	// Horizontal drag-to-scrub across the video surface.
	const scrubPanResponder = useMemo(
		() =>
			PanResponder.create({
				onStartShouldSetPanResponder: () => false,
				onMoveShouldSetPanResponder: (_event, gesture) =>
					Math.abs(gesture.dx) > 10 &&
					Math.abs(gesture.dx) > Math.abs(gesture.dy) &&
					(durationRef.current > 0 || player.duration > 0),
				onPanResponderGrant: () => {
					const startTime = player.currentTime || 0;
					lastTapRef.current = { time: 0, x: 0 };
					scrubRef.current = {
						active: true,
						startTime,
						startX: 0,
						preview: startTime,
					};
					if (singleTapTimerRef.current) {
						clearTimeout(singleTapTimerRef.current);
						singleTapTimerRef.current = null;
					}
					setScrubbing(true);
					setControlsVisible(true);
					clearHideTimer();
				},
				onPanResponderMove: (_event, gesture) => {
					const scrub = scrubRef.current;
					if (!scrub?.active) return;
					const width = widthRef.current || 1;
					const durationValue = durationRef.current || player.duration || 0;
					const delta = (gesture.dx / width) * durationValue;
					const preview = clamp(
						scrub.startTime + delta,
						0,
						durationValue > 0 ? durationValue : Number.MAX_SAFE_INTEGER,
					);
					scrub.preview = preview;
					setScrubPreview(preview);
				},
				onPanResponderRelease: () => {
					lastDragEnd.current = Date.now();
					const scrub = scrubRef.current;
					scrubRef.current = null;
					setScrubbing(false);
					setScrubPreview(null);
					if (scrub?.active) {
						seekTo(scrub.preview);
						bumpInteraction();
					}
				},
				onPanResponderTerminate: () => {
					const scrub = scrubRef.current;
					scrubRef.current = null;
					setScrubbing(false);
					setScrubPreview(null);
					if (scrub?.active) {
						seekTo(scrub.preview);
						bumpInteraction();
					}
				},
			}),
		[bumpInteraction, clearHideTimer, player, seekTo],
	);

	const handleLayout = (event: LayoutChangeEvent) => {
		const width = event.nativeEvent.layout.width;
		setVideoLayoutWidth(width);
		widthRef.current = width;
	};

	const handleReplay = () => {
		setEnded(false);
		bumpInteraction();
		try {
			player.currentTime = 0;
			setCurrentTime(0);
			player.play();
		} catch {
			try {
				player.replay();
			} catch {
				// Ignore.
			}
		}
	};

	const handleRetry = async () => {
		if (retrying) return;
		setRetrying(true);
		setFirstFrameRendered(false);
		setErrorMessage(null);
		setEnded(false);
		const current = player.currentTime || 0;
		// Mirror the web player: restart ~15 seconds before the failure point.
		const retryAt = current > 1 ? Math.max(1, current - 15) : 0;
		pendingSeekRef.current = retryAt > 0 ? retryAt : null;
		pendingPlayRef.current = true;
		try {
			await player.replaceAsync(sourceUrl);
			if (player.status === 'readyToPlay') flushPendingRestore();
		} catch (error) {
			setErrorMessage(getErrorMessage(error, 'Could not load this video.'));
		} finally {
			setRetrying(false);
		}
	};

	const displayTime = scrubPreview ?? currentTime;
	const safeDuration = duration > 0 ? duration : 0;
	const showLoading =
		(status === 'idle' || status === 'loading') && !errorMessage && !retrying;
	const isBuffering =
		!showLoading &&
		!errorMessage &&
		isPlaying &&
		status === 'readyToPlay' &&
		bufferedPosition > 0 &&
		bufferedPosition <= currentTime + 0.15;
	const showControls = controlsVisible || scrubbing || ended || waitingForFrame;
	const volumeIcon = muted || volume <= 0.001 ? 'volume-mute' : volume < 0.5 ? 'volume-low' : 'volume-high';
	const left = fullscreen ? insets.left : 0;
	const right = fullscreen ? insets.right : 0;
	const bottom = fullscreen ? insets.bottom : 0;
	const availableWidth = videoLayoutWidth - left - right;
	const wide = availableWidth >= 540;
	const controlSize = wide ? styles.largeControl : styles.iconButton;
	const aboveControls = (wide ? 104 : 80) + bottom;
	// The root safe-area frame follows Android's actual edge-to-edge window,
	// including rotation and multi-window resizing. Insets apply only to controls.
	const surfaceSize = android
		? fullscreen
			? { width: frame.width, height: frame.height }
			: { height: Math.min(frame.width * 9 / 16, frame.height * 0.45) }
		: fullscreen ? styles.fullscreen : styles.inline;

	const surface = (
		<View
			style={[styles.container, surfaceSize]}
			onLayout={handleLayout}
		>
			{/* TextureView stays in the Android view hierarchy beneath the RN
			    overlays. Never swap surface types when entering fullscreen. */}
			<View pointerEvents="none" style={StyleSheet.absoluteFill}>
				<VideoView
					key={web ? sourceUrl : entityKey}
					ref={videoViewRef}
					player={player}
					style={styles.video}
					surfaceType={android ? 'textureView' : undefined}
					crossOrigin={web ? 'anonymous' : undefined}
					nativeControls={false}
					contentFit="contain"
					allowsFullscreen={false}
					allowsPictureInPicture
					playsInline
					onFirstFrameRender={() => setFirstFrameRendered(true)}
					onPictureInPictureStart={() => setPictureInPicture(true)}
					onPictureInPictureStop={() => { setPictureInPicture(false); bumpInteraction(); }}
				/>
			</View>

			{/* Keep surface swipes separate from timeline and volume drags. */}
			<View style={StyleSheet.absoluteFill} {...scrubPanResponder.panHandlers}>
				<Pressable
					style={StyleSheet.absoluteFill}
					accessibilityRole="button"
					accessibilityLabel="Video playback area. Double tap left or right to skip five seconds."
					onPress={handleSurfacePress}
				/>
			</View>

			{showTitleContainer && title && (!fullscreen || showControls) ? (
				<LinearGradient
					pointerEvents="none"
					colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0)']}
					style={[styles.titleOverlay, fullscreen && {
						paddingTop: insets.top + 20, paddingLeft: left + 62, paddingRight: right + 18,
					}]}
				>
					<Text style={styles.titleText} numberOfLines={1}>
						{title}
					</Text>
				</LinearGradient>
			) : null}

			{showLoading || isBuffering ? (
				<View style={styles.loadingOverlay} pointerEvents="none">
					<ActivityIndicator size="large" color={COLORS.white} />
					{showLoading ? <Text style={styles.loadingText}>Loading video…</Text> : null}
				</View>
			) : null}

			{scrubPreview !== null ? (
				<View pointerEvents="none" style={[styles.scrubBubble, { bottom: aboveControls }]}>
					{preview && preview === previewFrame ? <Image source={{ uri: preview }}
						style={{ width: 112, height: 63, borderRadius: 6 }} onError={() => setPreview('')} /> : null}
					<Text style={styles.scrubBubbleText}>{formatDuration(scrubPreview)}
						<Text style={styles.scrubBubbleMeta}> / {formatDuration(safeDuration)}</Text>
					</Text>
				</View>
			) : null}

			{feedback ? (
				<View pointerEvents="none" style={styles.feedbackPill}>
					<Text style={styles.feedbackText}>{feedback}</Text>
				</View>
			) : null}

			{chapter && !scrubbing && !errorMessage && !ended && (
				<Pressable accessibilityRole="button" onPress={jumpPastChapter}
					style={[styles.skipChapter, { right: right + 10, bottom: aboveControls }]}>
					<Text style={styles.feedbackText}>Skip {chapter.type}</Text>
				</Pressable>
			)}
			{showControls && !errorMessage ? (
				<View style={StyleSheet.absoluteFill} collapsable={false} pointerEvents="box-none">
					<LinearGradient
						pointerEvents="none"
						colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']}
						style={styles.bottomScrim}
					/>

					{!ended && !scrubbing ? (
						<View style={styles.centerControls} pointerEvents="box-none">
							<Pressable
								accessibilityRole="button"
								accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
								onPress={togglePlay}
								style={({ pressed }) => [
									styles.centerButton,
									pressed && styles.controlPressed,
								]}
							>
								<Ionicons
									name={isPlaying ? 'pause' : 'play'}
									size={34}
									color={COLORS.white}
								/>
							</Pressable>
						</View>
					) : null}

					{!ended ? (
						<View style={[styles.bottomControls, { left, right, bottom }]}>
							<View style={styles.seekRow}>
								<Text style={styles.timeText}>{formatDuration(displayTime)}</Text>
								<View style={[styles.seekSliderWrap, wide && styles.wideSeekSlider]}>
									<VideoSlider
										value={displayTime}
										segments={chapters}
										max={safeDuration}
										bufferedMax={bufferedPosition}
										onSlide={(next) => {
											setScrubPreview(next);
											setScrubbing(true);
											bumpInteraction();
										}}
										onSlideComplete={(next) => {
											setScrubbing(false);
											setScrubPreview(null);
											seekTo(next);
											bumpInteraction();
										}}
									/>
								</View>
								<Text style={styles.timeText}>{formatDuration(safeDuration)}</Text>
							</View>

							<View style={styles.buttonRow}>
								<Pressable
									accessibilityRole="button"
									accessibilityLabel="Skip back 5 seconds"
									onPress={() => skipBy(-5)}
									style={({ pressed }) => [
										controlSize,
										pressed && styles.controlPressed,
									]}
								>
									<MaterialIcons name="replay-5" size={wide ? 26 : 22} color={COLORS.white} />
								</Pressable>

								{wide && <Pressable
									accessibilityRole="button"
									accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
									onPress={togglePlay}
									style={({ pressed }) => [
										controlSize,
										pressed && styles.controlPressed,
									]}
								>
									<Ionicons
										name={isPlaying ? 'pause' : 'play'}
										size={23}
										color={COLORS.white}
									/>
								</Pressable>}

								<Pressable
									accessibilityRole="button"
									accessibilityLabel="Skip forward 5 seconds"
									onPress={() => skipBy(5)}
									style={({ pressed }) => [
										controlSize,
										pressed && styles.controlPressed,
									]}
								>
									<MaterialIcons name="forward-5" size={wide ? 26 : 22} color={COLORS.white} />
								</Pressable>

								<Pressable
									accessibilityRole="button"
									accessibilityLabel={muted ? 'Unmute' : 'Mute'}
									onPress={toggleMute}
									style={({ pressed }) => [
										controlSize,
										pressed && styles.controlPressed,
									]}
								>
									<Ionicons name={volumeIcon} size={20} color={COLORS.white} />
								</Pressable>

								<View style={[styles.volumeSliderWrap, wide && styles.wideVolume]}>
									<VideoSlider
										compact
										value={muted ? 0 : volume}
										max={1}
										onSlide={handleVolumeSlide}
										onSlideComplete={commitVolume}
										tint={COLORS.white}
									/>
								</View>

								<View style={styles.flexSpacer} />

								<Pressable
									accessibilityRole="button"
									accessibilityLabel="Toggle playback speed"
									accessibilityValue={{ text: `${speed}×` }}
									onPress={cycleSpeed}
									style={({ pressed }) => [
										styles.textControl,
										wide && styles.wideSpeed,
										pressed && styles.controlPressed,
									]}
								>
									<Text style={styles.speedText}>
										{Number.isInteger(speed) ? speed : speed.toFixed(2).replace(/0$/, '')}×
									</Text>
								</Pressable>

								{canPrevious && availableWidth >= 440 ? (
									<Pressable
										accessibilityRole="button"
										accessibilityLabel="Previous episode"
										onPress={() => {
											bumpInteraction();
											onPrevious?.();
										}}
										style={({ pressed }) => [
											controlSize,
											pressed && styles.controlPressed,
										]}
									>
										<Ionicons name="play-skip-back" size={19} color={COLORS.white} />
									</Pressable>
								) : null}

								{canNext && availableWidth >= 440 ? (
									<Pressable
										accessibilityRole="button"
										accessibilityLabel="Next episode"
										onPress={() => {
											bumpInteraction();
											onNext?.();
										}}
										style={({ pressed }) => [
											controlSize,
											pressed && styles.controlPressed,
										]}
									>
										<Ionicons name="play-skip-forward" size={19} color={COLORS.white} />
									</Pressable>
								) : null}

								<Pressable
									accessibilityRole="button"
									accessibilityLabel={pictureInPicture ? 'Exit picture in picture' : 'Picture in picture'}
									onPress={togglePip}
									style={({ pressed }) => [
										controlSize,
										pressed && styles.controlPressed,
									]}
								>
									<MaterialIcons name="picture-in-picture-alt" size={22} color={pictureInPicture ? COLORS.accentLight : COLORS.white} />
								</Pressable>

								{!fullscreen && <Pressable
									accessibilityRole="button"
									accessibilityLabel="Fullscreen"
									onPress={onToggleFullscreen}
									style={({ pressed }) => [
										controlSize,
										pressed && styles.controlPressed,
									]}
								>
									<Ionicons name="expand-outline" size={21} color={COLORS.white} />
								</Pressable>}
							</View>
						</View>
					) : null}
				</View>
			) : null}

			{ended && !errorMessage ? (
				<View style={styles.endedOverlay}>
					<Ionicons name="checkmark-circle-outline" size={34} color={COLORS.white} />
					<Text style={styles.endedTitle}>Playback finished</Text>
					<View style={styles.endedActions}>
						<Pressable
							accessibilityRole="button"
							accessibilityLabel="Replay video"
							onPress={handleReplay}
							style={({ pressed }) => [
								styles.endedButton,
								styles.endedButtonPrimary,
								pressed && styles.controlPressed,
							]}
						>
							<Ionicons name="refresh" size={17} color={COLORS.white} />
							<Text style={styles.endedButtonText}>Replay</Text>
						</Pressable>
						{canNext && onNext ? (
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Play next episode"
								onPress={onNext}
								style={({ pressed }) => [
									styles.endedButton,
									pressed && styles.controlPressed,
								]}
							>
								<Ionicons name="play-skip-forward" size={17} color={COLORS.white} />
								<Text style={styles.endedButtonText}>Next</Text>
							</Pressable>
						) : null}
					</View>
				</View>
			) : null}

			{errorMessage ? (
				<View style={styles.errorOverlay}>
					<Ionicons name="cloud-offline-outline" size={34} color="#ff6b76" />
					<Text style={styles.errorText}>{errorMessage.replace(/auth-token=[^&\s]+/gi, 'auth-token=[hidden]')}</Text>
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Retry loading video"
						disabled={retrying}
						onPress={() => {
							void handleRetry();
						}}
						style={({ pressed }) => [styles.retryButton, pressed && { opacity: 0.75 }]}
					>
						{retrying ? (
							<ActivityIndicator size="small" color={COLORS.white} />
						) : (
							<Ionicons name="refresh" size={16} color={COLORS.white} />
						)}
						<Text style={styles.retryText}>Retry</Text>
					</Pressable>
				</View>
			) : null}
			{fullscreen && (showControls || !isPlaying || showLoading || isBuffering || errorMessage) ? (
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Exit fullscreen"
					onPress={onToggleFullscreen}
					style={[styles.largeControl, styles.exitOverlay, { top: insets.top + 6, left: left + 8 }]}
				>
					<Ionicons name="chevron-back" size={26} color={COLORS.white} />
				</Pressable>
			) : null}
		</View>
	);
	const diagnostics = developerMode && !fullscreen && (
		<Disclosure title="Playback diagnostics" summary={`${status} · ${formatDuration(currentTime)} / ${formatDuration(duration)}`}>
			<Details value={{
				entity: entityKey, status, isPlaying, firstFrameRendered, ended, currentTime, duration, bufferedPosition,
				speed, volume, muted, chapters, skipped: [...skipped.current],
			}} />
		</Disclosure>
	);
	return <>
		{surface}
		{android && diagnostics ? (
			<ScrollView style={{ flexGrow: 0, maxHeight: frame.height * 0.25 }}>{diagnostics}</ScrollView>
		) : diagnostics}
	</>;
}

const styles = StyleSheet.create({
	container: {
		width: '100%',
		backgroundColor: COLORS.black,
		overflow: 'hidden',
	},
	video: { width: '100%', height: '100%' },
	inline: { aspectRatio: 16 / 9 },
	fullscreen: { flex: 1 },
	exitOverlay: { position: 'absolute', zIndex: 3, backgroundColor: COLORS.overlay, borderRadius: 22 },
	flexSpacer: {
		flex: 1,
	},
	titleOverlay: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		paddingTop: 10,
		paddingBottom: 24,
		paddingHorizontal: 14,
	},
	titleText: {
		color: COLORS.white,
		fontSize: 13,
		fontWeight: '700',
		textShadowColor: 'rgba(0,0,0,0.8)',
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
	},
	loadingOverlay: {
		...StyleSheet.absoluteFillObject,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(0,0,0,0.35)',
		gap: 8,
	},
	loadingText: {
		color: COLORS.white,
		fontSize: 12,
		fontWeight: '600',
	},
	bottomScrim: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		height: '48%',
	},
	centerControls: {
		...StyleSheet.absoluteFillObject,
		paddingBottom: 36,
		alignItems: 'center',
		justifyContent: 'center',
	},
	centerButton: {
		width: 66,
		height: 66,
		borderRadius: 33,
		backgroundColor: 'rgba(5,5,15,0.62)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.22)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	controlPressed: {
		opacity: 0.66,
	},
	bottomControls: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		paddingHorizontal: 10,
		paddingBottom: 8,
		gap: 6,
	},
	seekRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
	},
	seekSliderWrap: { flex: 1 },
	wideSeekSlider: { paddingVertical: 6 },
	timeText: {
		color: COLORS.white,
		fontSize: 10.5,
		fontWeight: '700',
		fontVariant: ['tabular-nums'],
		minWidth: 34,
		textAlign: 'center',
	},
	seekTouch: {
		height: 22,
		justifyContent: 'center',
	},
	sliderTrack: {
		height: 4,
		borderRadius: 2,
		backgroundColor: 'rgba(255,255,255,0.24)',
		overflow: 'hidden',
	},
	sliderBuffered: {
		position: 'absolute',
		top: 0,
		bottom: 0,
		left: 0,
		backgroundColor: 'rgba(255,255,255,0.36)',
	},
	sliderFill: {
		height: '100%',
		borderRadius: 2,
	},
	sliderThumb: {
		position: 'absolute',
		top: 5,
		width: 12,
		height: 12,
		borderRadius: 6,
		backgroundColor: COLORS.white,
	},
	buttonRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 3,
	},
	iconButton: {
		width: 34,
		height: 34,
		borderRadius: 17,
		alignItems: 'center',
		justifyContent: 'center',
	},
	largeControl: {
		width: 44,
		height: 44,
		alignItems: 'center',
		justifyContent: 'center',
	},
	volumeSliderWrap: {
		width: 58,
		flexShrink: 1,
		paddingVertical: 3,
		marginLeft: 2,
		marginRight: 4,
	},
	wideVolume: { width: 96 },
	wideSpeed: { height: 40, minWidth: 48 },
	volumeTouch: {
		height: 28,
		justifyContent: 'center',
	},
	volumeTrack: {
		height: 3,
	},
	textControl: {
		minWidth: 38,
		height: 32,
		paddingHorizontal: 7,
		borderRadius: 9,
		backgroundColor: 'rgba(255,255,255,0.13)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	speedText: {
		color: COLORS.white,
		fontSize: 11.5,
		fontWeight: '800',
	},
	skipChapter: {
		position: 'absolute',
		zIndex: 2,
		padding: 10,
		backgroundColor: 'rgba(5,5,15,0.82)',
		borderRadius: RADIUS.md,
	},
	feedbackPill: {
		position: 'absolute',
		alignSelf: 'center',
		top: '18%',
		zIndex: 2,
		paddingHorizontal: 15,
		paddingVertical: 9,
		borderRadius: RADIUS.pill,
		backgroundColor: 'rgba(5,5,15,0.72)',
	},
	feedbackText: {
		color: COLORS.white,
		fontSize: 14,
		fontWeight: '800',
	},
	scrubBubble: {
		position: 'absolute',
		alignSelf: 'center',
		zIndex: 2,
		alignItems: 'center',
		gap: 3,
		padding: 6,
		borderRadius: RADIUS.lg,
		backgroundColor: 'rgba(5,5,15,0.82)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.18)',
	},
	scrubBubbleText: {
		color: COLORS.white,
		fontSize: 20,
		fontWeight: '800',
		fontVariant: ['tabular-nums'],
	},
	scrubBubbleMeta: {
		color: 'rgba(255,255,255,0.62)',
		fontSize: 12,
		fontWeight: '600',
	},
	endedOverlay: {
		...StyleSheet.absoluteFillObject,
		backgroundColor: 'rgba(5,5,15,0.82)',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 9,
		paddingHorizontal: 24,
	},
	endedTitle: {
		color: COLORS.white,
		fontSize: 15,
		fontWeight: '800',
	},
	endedActions: {
		flexDirection: 'row',
		gap: 9,
		marginTop: 4,
	},
	endedButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 15,
		paddingVertical: 9,
		borderRadius: RADIUS.pill,
		backgroundColor: 'rgba(255,255,255,0.14)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.18)',
	},
	endedButtonPrimary: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	endedButtonText: {
		color: COLORS.white,
		fontSize: 12.5,
		fontWeight: '800',
	},
	errorOverlay: {
		...StyleSheet.absoluteFillObject,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(5,5,15,0.92)',
		paddingHorizontal: 24,
		gap: 10,
	},
	errorText: {
		color: COLORS.text,
		fontSize: 13,
		lineHeight: 19,
		textAlign: 'center',
	},
	retryButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		backgroundColor: COLORS.accent,
		borderRadius: RADIUS.pill,
		paddingHorizontal: 16,
		paddingVertical: 8,
	},
	retryText: {
		color: COLORS.white,
		fontSize: 13,
		fontWeight: '700',
	},
});
