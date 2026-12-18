import { useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, Platform, type View } from 'react-native';

import useStore from '@/hooks/useStore';

/**
 * Expand the entire watch surface. Keeping the same VideoView attached lets
 * the controls, PiP and native decoder survive the layout change.
 */
export function usePlayerFullscreen(enabled: boolean) {
	const { key } = useRoute();
	const container = useRef<View>(null);
	const ownsFullscreen = useStore((state) => state.fullscreenRoute === key);
	const fullscreen = enabled && ownsFullscreen;

	const exit = useCallback(() => {
		if (useStore.getState().fullscreenRoute !== key) return;
		useStore.setState({ fullscreenRoute: null });
		if (Platform.OS !== 'web') return;
		const view = container.current as unknown as HTMLElement | null;
		if (view && document.fullscreenElement === view) {
			void document.exitFullscreen().catch(() => undefined);
		}
	}, [key]);

	const toggle = useCallback(() => {
		if (!enabled) return;
		if (ownsFullscreen) return exit();
		useStore.setState({ fullscreenRoute: key });
		if (Platform.OS === 'web') {
			// Some mobile browsers only support fullscreen on the video element.
			// Keep the in-app fullscreen layout there so the overlay stays usable.
			const view = container.current as unknown as HTMLElement | null;
			void view?.requestFullscreen?.().catch(() => undefined);
		}
	}, [enabled, ownsFullscreen, exit, key]);

	useEffect(() => {
		if (!enabled) exit();
		return exit;
	}, [enabled, exit]);

	useEffect(() => {
		if (!fullscreen) return;
		if (Platform.OS === 'web') {
			const change = () => { if (!document.fullscreenElement) exit(); };
			const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') exit(); };
			document.addEventListener('fullscreenchange', change);
			document.addEventListener('keydown', onKey);
			return () => {
				document.removeEventListener('fullscreenchange', change);
				document.removeEventListener('keydown', onKey);
			};
		}
		const back = BackHandler.addEventListener('hardwareBackPress', () => {
			exit();
			return true;
		});
		return () => back.remove();
	}, [fullscreen, exit]);

	return { container, fullscreen, toggle };
}
