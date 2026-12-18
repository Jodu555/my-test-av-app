import { io, type Socket } from 'socket.io-client';

import { API_URL } from '@/constants/config';
import type {
	AdminAccount,
	AdminOverview,
	FranchiseDataExtended,
	FrontendSeries,
	JobRecord,
	SettingsObject,
	TodoItem,
	WatchHistory,
} from '@/types';

export type SocketStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';

export interface ClientSocketServerEvents {
	settingsUpdate: (settings: SettingsObject) => void;
	watchListUpdate: (history: WatchHistory[]) => void;
	seriesReload: (series: FrontendSeries[]) => void;
	franchisesUpdate: (franchises: FranchiseDataExtended[]) => void;
	recommendationsAdd: (payload: unknown) => void;
	jobUpdate: (job: JobRecord) => void;
	todoListUpdate: (todos: TodoItem[]) => void;
	reload: () => void;
	adminOverview: (overview: AdminOverview) => void;
	adminAccounts: (accounts: AdminAccount[]) => void;
	adminSubsystems: (payload: unknown[]) => void;
	adminMovingItems: (payload: unknown[]) => void;
	'rmvc-recieve-action': (action: string) => void;
	'rmvc-recieve-videoStateChange': (state: { isPlaying?: boolean } | boolean) => void;
	'rmvc-get-videoState': () => void;
	connect: () => void;
	disconnect: (reason?: string) => void;
	connect_error: (error: Error) => void;
}

export interface ClientSocketClientEvents {
	state: (payload: { url: string }) => void;
	updateTime: (payload: { watchableUUID: string; time: number }) => void;
	updateSettings: (settings: SettingsObject) => void;
	resetSettings: () => void;
	'rmvc-createSession': (callback: (sessionID: string) => void) => void;
	'rmvc-destroySession': () => void;
	'rmvc-connect': (
		payload: { rmvcID: string },
		callback: (response: { status: boolean }) => void,
	) => void;
	'rmvc-send-videoStateChange': (payload: { isPlaying: boolean }) => void;
	'rmvc-send-action': (payload: { rmvcID: string; action: string }) => void;
}

export type ClientSocket = Socket<ClientSocketServerEvents, ClientSocketClientEvents>;

let activeSocket: ClientSocket | null = null;
let socketUniqueID = '';
let pendingSettings: SettingsObject | null = null;
let pendingReset = false;

export function getSocketUniqueID(): string {
	if (!socketUniqueID) {
		socketUniqueID = `${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
	}
	return socketUniqueID;
}

export function createClientSocket(token: string): ClientSocket {
	const socket = io(API_URL, {
		transports: ['websocket'],
		forceNew: true,
		autoConnect: false,
		reconnection: true,
		reconnectionAttempts: Infinity,
		reconnectionDelay: 1000,
		reconnectionDelayMax: 5000,
		timeout: 8000,
		auth: {
			type: 'client',
			authToken: token,
			uniqueID: getSocketUniqueID(),
		},
	}) as ClientSocket;
	activeSocket = socket;
	return socket;
}

export function getActiveSocket(): ClientSocket | null {
	return activeSocket;
}

export function releaseClientSocket(socket: ClientSocket): void {
	if (activeSocket !== socket) return;
	activeSocket = null;
	clearPendingSocketState();
	socketUniqueID = '';
}

export function getPendingSettings(): SettingsObject | null {
	return pendingSettings;
}

export function isSocketConnected(): boolean {
	return Boolean(activeSocket?.connected);
}

export function emitSocketEvent<K extends keyof ClientSocketClientEvents>(
	event: K,
	...args: Parameters<ClientSocketClientEvents[K]>
): boolean {
	const socket = activeSocket;
	if (!socket?.connected) return false;
	(socket.emit as (name: string, ...rest: unknown[]) => void)(event, ...args);
	return true;
}

export function queueSettingsUpdate(settings: SettingsObject, reset: boolean): boolean {
	pendingSettings = settings;
	pendingReset = reset;
	if (activeSocket?.connected) {
		pendingSettings = null;
		pendingReset = false;
		if (reset) emitSocketEvent('resetSettings');
		emitSocketEvent('updateSettings', settings);
		return true;
	}
	return false;
}

export function flushPendingSocketState(): void {
	if (!activeSocket?.connected) return;
	if (pendingSettings) {
		const settings = pendingSettings;
		const reset = pendingReset;
		pendingSettings = null;
		pendingReset = false;
		if (reset) emitSocketEvent('resetSettings');
		emitSocketEvent('updateSettings', settings);
	}
}

export function clearPendingSocketState(): void {
	pendingSettings = null;
	pendingReset = false;
}

export function reconnectActiveSocket(): void {
	const socket = activeSocket;
	if (!socket || socket.connected) return;
	socket.connect();
}



