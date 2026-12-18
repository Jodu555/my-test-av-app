import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';

import { StackHeader } from '@/components/StackHeader';
import { Button } from '@/components/ui/Button';
import { API_URL } from '@/constants/config';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import type { ClientSocket } from '@/lib/socketClient';

const controls = [
	['play', 'Play', 'play'], ['pause', 'Pause', 'pause'],
	['backward', 'Back 5s', 'play-back'], ['forward', 'Ahead 5s', 'play-forward'],
	['prevEp', 'Previous', 'play-skip-back'], ['nextEp', 'Next', 'play-skip-forward'],
	['volDown', 'Quieter', 'volume-low'], ['volHigh', 'Louder', 'volume-high'],
] as const;

export default function RemoteControl() {
	const user = useStore((state) => state.user);
	const focused = useIsFocused();
	const socket = useRef<ClientSocket | null>(null);
	const [code, setCode] = useState('');
	const [session, setSession] = useState('');
	const [connected, setConnected] = useState(false);
	const [playing, setPlaying] = useState<boolean | null>(null);
	const [error, setError] = useState('');
	const [lastAction, setLastAction] = useState('');

	useEffect(() => {
		setConnected(false);
		setPlaying(null);
		setLastAction('');
		if (!session || !focused || !user?.UUID) return;
		// The emitter receives only the paired player's state, even across accounts.
		const remote: ClientSocket = io(API_URL, {
			auth: { type: 'rmvcEmitter' }, forceNew: true, autoConnect: false,
			transports: ['websocket'], timeout: 8000, reconnectionDelayMax: 5000,
		});
		socket.current = remote;
		remote.on('connect', () => {
			setError('');
			const connectionID = remote.id;
			remote.timeout(8000).emit('rmvc-connect', { rmvcID: session }, (err, reply) => {
				if (socket.current !== remote || remote.id !== connectionID) return;
				if (err || !reply?.status) {
					setError(err ? 'Pairing timed out. Try again.' : 'Session not found. Check the code on the player.');
					setSession('');
				} else setConnected(true);
			});
		});
		remote.on('disconnect', () => {
			setConnected(false);
			setPlaying(null);
			setError('Connection lost. Reconnecting…');
		});
		remote.on('connect_error', (err) => setError(`Could not connect: ${err.message}. Retrying…`));
		remote.on('rmvc-recieve-videoStateChange', (state) => {
			setPlaying(typeof state === 'boolean' ? state : state.isPlaying ?? null);
		});
		remote.connect();
		return () => {
			socket.current = null;
			remote.removeAllListeners();
			remote.disconnect();
		};
	}, [session, focused, user?.UUID]);

	return (
		<SafeAreaView style={styles.page} edges={['bottom']}>
			<StackHeader title="Remote video control" />
			<ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
				<Text style={styles.title}>{session ? `Session ${session}` : 'Pair a player'}</Text>
				{!session ? <>
					<Text style={styles.text}>Open the controller icon below the video on the other device. Start a session and enter its code here.</Text>
					<TextInput style={styles.input} placeholder="Session code" placeholderTextColor={COLORS.muted}
						accessibilityLabel="Session code" keyboardType="number-pad" value={code}
						maxLength={5} onChangeText={(text) => setCode(text.replace(/\D/g, ''))} />
					<Button title="Connect" disabled={!code || !user} onPress={() => { setError(''); setSession(code); }} />
				</> : <>
					<Text style={styles.text} accessibilityLiveRegion="polite">
						{!connected ? 'Connecting…' : playing === null ? 'Paired' : playing ? 'Playing' : 'Paused'}
					</Text>
					<View style={styles.grid}>
						{controls.map(([action, label, icon]) => (
							<Button key={action} title={label} icon={icon} style={styles.control}
								size="lg" variant={action === 'play' || action === 'pause' ? 'primary' : 'secondary'}
								disabled={!connected} onPress={() => {
									if (!socket.current?.connected) return;
									socket.current.emit('rmvc-send-action', { rmvcID: session, action });
									setLastAction(action);
								}} />
						))}
					</View>
					<Button variant="outline" title={connected ? 'Disconnect' : 'Cancel'}
						onPress={() => { setError(''); setSession(''); }} />
				</>}
				{error ? <Text style={{ color: COLORS.warning }}>{error}</Text> : null}
				{user?.settings.developerMode.value ? <Text selectable style={styles.text}>
					{JSON.stringify({ socket: socket.current?.id, connected, playing, lastAction }, null, 2)}
				</Text> : null}
			</ScrollView>
		</SafeAreaView>
	);
}

const styles = StyleSheet.create({
	page: { flex: 1, backgroundColor: COLORS.bg },
	content: { alignSelf: 'center', width: '100%', maxWidth: 520, padding: 20, gap: 18 },
	title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
	text: { color: COLORS.textSecondary, lineHeight: 21 },
	input: { color: COLORS.text, backgroundColor: COLORS.surface, fontSize: 23, letterSpacing: 3,
		borderRadius: RADIUS.md, padding: 15, textAlign: 'center' },
	grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
	control: { flexGrow: 1, flexBasis: '45%' },
});
