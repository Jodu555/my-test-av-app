import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import useStore from '@/hooks/useStore';
import {
	createClientSocket,
	emitSocketEvent,
	flushPendingSocketState,
	releaseClientSocket,
	type ClientSocket,
} from '@/lib/socketClient';
import { publishSocketBus } from '@/lib/socketBus';
import { Role } from '@/types';
import type { AdminAccount, AdminOverview, FranchiseDataExtended, FrontendSeries, JobRecord, SettingsObject, TodoItem, WatchHistory } from '@/types';

/**
 * Owns the single application-wide Socket.IO connection. Mounted once in the
 * root layout so settings sync, watch progress, live index updates, jobs and
 * staff events all share the same authenticated socket.
 */
export function useAppSocket(): void {
	const authToken = useStore((state) => state.user ? state.authToken : '');
	const pathname = usePathname();
	const pathRef = useRef(pathname);
	pathRef.current = pathname;
	const socketRef = useRef<ClientSocket | null>(null);

	useEffect(() => {
		if (!authToken) {
			useStore.getState().setSocketStatus('idle');
			return;
		}

		const state = useStore.getState();
		state.setSocketStatus('connecting');
		const socket = createClientSocket(authToken);
		socketRef.current = socket;
		let disposed = false;

		const reconnectAttempt = () => {
			if (disposed) return;
			useStore.getState().setSocketStatus('connecting');
		};

		const handleConnect = () => {
			if (disposed) return;
			const store = useStore.getState();
			store.setSocketStatus('connected');
			flushPendingSocketState();
			emitSocketEvent('state', { url: pathRef.current || '/' });
		};

		const handleDisconnect = () => {
			if (disposed) return;
			useStore.getState().setSocketStatus('disconnected');
		};

		const handleConnectError = (error: Error) => {
			if (disposed) return;
			useStore
				.getState()
				.setSocketStatus('error', error?.message || 'Could not connect to live sync.');
		};

		const handleSettings = (settings: SettingsObject) => {
			useStore.getState().applyRemoteSettings(settings);
			publishSocketBus('settings-applied', useStore.getState().user?.settings);
		};

		const handleWatchList = (history: WatchHistory[]) => {
			useStore.getState().applyWatchListUpdate(history);
		};

		const handleSeriesReload = (series: FrontendSeries[]) => {
			useStore.getState().applySeriesReload(series);
		};

		const handleFranchises = (franchises: FranchiseDataExtended[]) => {
			useStore.getState().applyFranchisesUpdate(franchises);
		};

		const handleRecommendations = (items: unknown) => {
			useStore.getState().appendRecommendations(items);
		};

		const handleJob = (job: JobRecord) => {
			useStore.getState().upsertJob(job);
		};

		const handleTodos = (todos: TodoItem[]) => {
			useStore.getState().applyTodosUpdate(todos);
		};

		const handleReload = () => {
			const store = useStore.getState();
			store.triggerReload();
			store.markUpdateAvailable();
		};

		const canModerate = () => (useStore.getState().user?.role ?? 0) >= Role.Mod;
		const handleAdminOverview = (overview: AdminOverview) => {
			if (canModerate()) useStore.getState().setAdminOverview(overview);
		};
		const handleAdminAccounts = (accounts: AdminAccount[]) => {
			if (canModerate()) useStore.getState().setAdminAccounts(accounts);
		};
		const handleAdminSubsystems = (subsystems: unknown[]) => {
			if (canModerate()) useStore.getState().setAdminSubsystems(subsystems);
		};
		const handleAdminMovingItems = (items: unknown[]) => {
			if (canModerate()) useStore.getState().setAdminMovingItems(items);
		};

		const handleRmVcAction = (action: string) => publishSocketBus('rmvc-action', action);
		const handleRmVcState = (payload: unknown) =>
			publishSocketBus('rmvc-video-state', payload);
		const handleRmVcGetState = () => publishSocketBus('rmvc-get-video-state');

		socket.on('connect', handleConnect);
		socket.on('disconnect', handleDisconnect);
		socket.on('connect_error', handleConnectError);
		socket.on('settingsUpdate', handleSettings);
		socket.on('watchListUpdate', handleWatchList);
		socket.on('seriesReload', handleSeriesReload);
		socket.on('franchisesUpdate', handleFranchises);
		socket.on('recommendationsAdd', handleRecommendations);
		socket.on('jobUpdate', handleJob);
		socket.on('todoListUpdate', handleTodos);
		socket.on('reload', handleReload);
		socket.on('adminOverview', handleAdminOverview);
		socket.on('adminAccounts', handleAdminAccounts);
		socket.on('adminSubsystems', handleAdminSubsystems);
		socket.on('adminMovingItems', handleAdminMovingItems);
		socket.on('rmvc-recieve-action', handleRmVcAction);
		socket.on('rmvc-recieve-videoStateChange', handleRmVcState);
		socket.on('rmvc-get-videoState', handleRmVcGetState);
		socket.io.on('reconnect_attempt', reconnectAttempt);

		socket.connect();

		return () => {
			disposed = true;
			socket.io.off('reconnect_attempt', reconnectAttempt);
			socket.removeAllListeners();
			socket.disconnect();
			releaseClientSocket(socket);
			if (socketRef.current === socket) socketRef.current = null;
		};
	}, [authToken]);

	useEffect(() => {
		if (socketRef.current?.connected) {
			emitSocketEvent('state', { url: pathname || '/' });
		}
	}, [pathname]);
}
