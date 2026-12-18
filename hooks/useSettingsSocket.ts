import { useCallback, useEffect } from 'react';
import { subscribeSocketBus } from '@/lib/socketBus';

import useStore from '@/hooks/useStore';
import {
	queueSettingsUpdate,
	reconnectActiveSocket,
} from '@/lib/socketClient';
import type { SettingsObject } from '@/types';

export type SettingsSocketStatus =
	| 'idle'
	| 'connecting'
	| 'connected'
	| 'disconnected'
	| 'error';

interface UseSettingsSocketOptions {
	token: string;
	onSettingsUpdate?: (settings: SettingsObject) => void;
}

/**
 * Compatibility facade over the app-wide socket. The root layout owns the
 * connection; this hook exposes the same queue/retry API the account screen
 * already uses while sharing settings sync across the whole app.
 */
export function useSettingsSocket({ token, onSettingsUpdate }: UseSettingsSocketOptions) {
	const storedStatus = useStore((state) => state.socketStatus);
	const error = useStore((state) => state.socketError);

	// Remote updates are already handled by useAppSocket. The optional callback is
	// kept for callers that want to react locally (e.g. marking the sheet saved).
	const status: SettingsSocketStatus = token ? storedStatus : 'idle';
	useEffect(() => subscribeSocketBus('settings-applied', (settings) => {
		if (settings && token) onSettingsUpdate?.(settings as SettingsObject);
	}), [token, onSettingsUpdate]);

	const emitSettings = useCallback((settings: SettingsObject): boolean => {
		return queueSettingsUpdate(settings, false);
	}, []);

	const emitResetSettings = useCallback((defaults: SettingsObject): boolean => {
		return queueSettingsUpdate(defaults, true);
	}, []);

	const reconnect = useCallback(() => {
		useStore.getState().setSocketStatus('connecting');
		reconnectActiveSocket();
	}, []);

	return {
		status,
		error,
		emitSettings,
		emitResetSettings,
		reconnect,
	};
}
