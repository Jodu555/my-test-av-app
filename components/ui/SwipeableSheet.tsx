import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { COLORS } from '@/constants/theme';

interface SheetOverlayProps {
	closeLabel: string;
	children: ReactNode;
	onClose: () => void;
	disabled?: boolean;
}

// Android modals have a separate native root for gesture handling.
export function SheetOverlay({ closeLabel, children, onClose, disabled }: SheetOverlayProps) {
	return (
		<GestureHandlerRootView style={styles.overlay}>
			<Pressable
				style={StyleSheet.absoluteFill}
				accessibilityLabel={closeLabel}
				disabled={disabled}
				onPress={onClose}
			/>
			{children}
		</GestureHandlerRootView>
	);
}

interface SwipeableSheetProps {
	header: ReactNode;
	children: ReactNode;
	style: StyleProp<ViewStyle>;
	onClose: () => void;
	disabled?: boolean;
}

/** Only the header owns the drag, so scrolling and controls in the body stay independent. */
export function SwipeableSheet({ header, children, style, onClose, disabled = false }: SwipeableSheetProps) {
	const offset = useSharedValue(0);
	const startY = useSharedValue(0);
	const height = useSharedValue(0);
	const position = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
	const drag = useMemo(() => Gesture.Pan()
		.enabled(!disabled)
		.maxPointers(1)
		.activeOffsetY(6)
		.failOffsetX([-18, 18])
		.onBegin(({ absoluteY }) => {
			// Pan resets translation when it activates. Include the movement before activation.
			startY.value = absoluteY - offset.value;
		})
		.onUpdate(({ absoluteY }) => {
			offset.value = Math.max(0, absoluteY - startY.value);
		})
		.onEnd(({ absoluteY, velocityY }, success) => {
			const distance = absoluteY - startY.value;
			const threshold = Math.min(120, Math.max(60, height.value * 0.22));
			const flick = distance > 24 && velocityY > 850;
			if (success && (distance >= threshold || flick)) {
				// The modal's slide animation continues from the released position.
				runOnJS(onClose)();
			} else {
				offset.value = withSpring(0, { damping: 24, stiffness: 280, overshootClamping: true });
			}
		}), [disabled, height, offset, onClose, startY]);

	return (
		<Animated.View
			style={[style, position]}
			onLayout={(event) => { height.value = event.nativeEvent.layout.height; }}
		>
			<GestureDetector gesture={drag}>
				<View>{header}</View>
			</GestureDetector>
			{children}
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.backdrop },
});
