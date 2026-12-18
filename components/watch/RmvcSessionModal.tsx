import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
	ActivityIndicator,
	Modal,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { COLORS, RADIUS } from '@/constants/theme';
import useStore from '@/hooks/useStore';
import { formatDateTime } from '@/lib/format';
import {
	clearActiveRmvcSession,
	getActiveRmvcSession,
	setActiveRmvcSession,
} from '@/lib/rmvcSession';
import { subscribeSocketBus } from '@/lib/socketBus';
import { emitSocketEvent, getActiveSocket } from '@/lib/socketClient';

interface ActionRecord {
	action: string;
	time: number;
}

export function RmvcSessionModal({
	visible,
	onClose,
}: {
	visible: boolean;
	onClose: () => void;
}) {
	const [sessionID, setSessionID] = useState<string | null>(
		getActiveRmvcSession(),
	);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [actions, setActions] = useState<ActionRecord[]>([]);
	const activeSessionRef = useRef<string | null>(getActiveRmvcSession());
	const connected = useStore((state) => state.socketStatus === 'connected');
	const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		if (connected || (!activeSessionRef.current && !pending.current)) return;
		if (pending.current) clearTimeout(pending.current);
		pending.current = null;
		activeSessionRef.current = null;
		clearActiveRmvcSession();
		setSessionID(null);
		setLoading(false);
		setError('Connection lost. Start a new session when live sync reconnects.');
	}, [connected]);

	useEffect(() => {
		const unsubscribe = subscribeSocketBus('rmvc-action', (payload) => {
			if (!activeSessionRef.current || typeof payload !== 'string') return;
			setActions((current) => [
				...current.slice(-39),
				{ action: payload, time: Date.now() },
			]);
		});
		return unsubscribe;
	}, []);

	useEffect(() => {
		return () => {
			if (activeSessionRef.current || pending.current) {
				if (pending.current) clearTimeout(pending.current);
				pending.current = null;
				emitSocketEvent('rmvc-destroySession');
				clearActiveRmvcSession();
				activeSessionRef.current = null;
			}
		};
	}, []);

	const startSession = () => {
		if (loading) return;
		setError('');
		const socket = getActiveSocket();
		if (!socket?.connected) {
			setError('Live sync is not connected. Wait for the connection and try again.');
			return;
		}
		setLoading(true);
		const timeout = setTimeout(() => {
			pending.current = null;
			emitSocketEvent('rmvc-destroySession');
			setLoading(false);
			setError('The server did not respond to the session request.');
		}, 8000);
		pending.current = timeout;
		try {
			socket.emit('rmvc-createSession', (id) => {
				if (pending.current !== timeout) return;
				pending.current = null;
				clearTimeout(timeout);
				setLoading(false);
				if (!id) {
					setError('The server did not return a session code.');
					return;
				}
				activeSessionRef.current = id;
				setActiveRmvcSession(id);
				setSessionID(id);
				setActions([]);
			});
		} catch {
			pending.current = null;
			clearTimeout(timeout);
			setLoading(false);
			setError('Could not start the remote control session.');
		}
	};

	const stopSession = () => {
		emitSocketEvent('rmvc-destroySession');
		activeSessionRef.current = null;
		clearActiveRmvcSession();
		setSessionID(null);
		setActions([]);
		setError('');
	};

	return (
		<Modal
			visible={visible}
			animationType="slide"
			presentationStyle="pageSheet"
			onRequestClose={onClose}
		>
			<View style={styles.root}>
				<SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
					<View style={styles.header}>
						<Pressable
							accessibilityRole="button"
							accessibilityLabel="Close remote control"
							onPress={onClose}
							style={styles.closeButton}
						>
							<Ionicons name="chevron-down" size={24} color={COLORS.text} />
						</Pressable>
						<Text style={styles.headerTitle}>Remote Video Control</Text>
						<View style={styles.headerSpacer} />
					</View>

					<ScrollView
						contentContainerStyle={styles.content}
						showsVerticalScrollIndicator={false}
					>
						<View style={styles.heroCard}>
							<View style={styles.heroIcon}>
								<Ionicons
									name="game-controller-outline"
									size={25}
									color={COLORS.accent}
								/>
							</View>
							<Text style={styles.heroTitle}>
								Control this player from another device
							</Text>
							<Text style={styles.heroText}>
								Start a session on this device, then open Tools → Remote
								video control on the other device and enter the code below.
							</Text>
						</View>

						{error ? (
							<View style={styles.errorBanner}>
								<Ionicons
									name="alert-circle-outline"
									size={17}
									color="#ff6b76"
								/>
								<Text style={styles.errorText}>{error}</Text>
							</View>
						) : null}

						{loading ? (
							<View style={styles.loadingBox}>
								<ActivityIndicator color={COLORS.accent} />
								<Text style={styles.loadingText}>Starting session…</Text>
							</View>
						) : !sessionID ? (
							<Button
								title="Start RMVC session"
								icon="radio-button-on-outline"
								variant="primary"
								size="lg"
								fullWidth
								onPress={startSession}
							/>
						) : (
							<>
								<View style={styles.codeCard}>
									<Text style={styles.codeLabel}>Session code</Text>
									<Text style={styles.codeValue}>{sessionID}</Text>
									<Text style={styles.codeHint}>
										Enter this code on the remote control screen.
									</Text>
								</View>

								<View style={styles.stepsCard}>
									<Text style={styles.stepsTitle}>How to connect</Text>
									{[
										'On the other device open Tools → Remote video control.',
										'Enter the session code shown above.',
										'Tap Connect and control playback remotely.',
									].map((step, index) => (
										<View key={step} style={styles.stepRow}>
											<View style={styles.stepNumber}>
												<Text style={styles.stepNumberText}>
													{index + 1}
												</Text>
											</View>
											<Text style={styles.stepText}>{step}</Text>
										</View>
									))}
								</View>

								<View style={styles.actionsHeader}>
									<Text style={styles.actionsTitle}>Received actions</Text>
									<Text style={styles.actionsCount}>
										{actions.length}
									</Text>
								</View>
								{actions.length === 0 ? (
									<View style={styles.emptyActions}>
										<Ionicons
											name="pulse-outline"
											size={22}
											color={COLORS.muted}
										/>
										<Text style={styles.emptyActionsText}>
											Remote actions will appear here as they arrive.
										</Text>
									</View>
								) : (
									<View style={styles.actionList}>
										{[...actions].reverse().map((record, index) => (
											<View
												key={`${record.time}-${index}`}
												style={styles.actionRow}
											>
												<View style={styles.actionDot} />
												<Text style={styles.actionName}>
													{record.action}
												</Text>
												<Text style={styles.actionTime}>
													{formatDateTime(record.time)}
												</Text>
											</View>
										))}
									</View>
								)}

								<Button
									title="Stop session"
									icon="stop-circle-outline"
									variant="danger"
									size="lg"
									fullWidth
									onPress={stopSession}
									style={styles.stopButton}
								/>
							</>
						)}
					</ScrollView>
				</SafeAreaView>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: COLORS.bg },
	flex: { flex: 1 },
	header: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		height: 52,
		paddingHorizontal: 10,
		borderBottomWidth: 1,
		borderBottomColor: COLORS.border,
	},
	closeButton: {
		width: 42,
		height: 42,
		alignItems: 'center',
		justifyContent: 'center',
	},
	headerTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '800' },
	headerSpacer: { width: 42 },
	content: { padding: 18, paddingBottom: 40 },
	heroCard: {
		alignItems: 'center',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 20,
	},
	heroIcon: {
		width: 52,
		height: 52,
		borderRadius: 17,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 12,
	},
	heroTitle: {
		color: COLORS.text,
		fontSize: 17,
		fontWeight: '800',
		textAlign: 'center',
	},
	heroText: {
		color: COLORS.mutedLight,
		fontSize: 13,
		lineHeight: 19,
		textAlign: 'center',
		marginTop: 7,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		borderColor: 'rgba(255,107,118,0.3)',
		padding: 11,
		marginTop: 12,
	},
	errorText: { color: '#ff9aa2', fontSize: 12.5, flex: 1 },
	loadingBox: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 9,
		paddingVertical: 26,
	},
	loadingText: { color: COLORS.mutedLight, fontSize: 13 },
	codeCard: {
		alignItems: 'center',
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: 'rgba(229,9,26,0.35)',
		padding: 20,
		marginTop: 14,
	},
	codeLabel: {
		color: COLORS.mutedLight,
		fontSize: 11,
		fontWeight: '800',
		letterSpacing: 1,
		textTransform: 'uppercase',
	},
	codeValue: {
		color: COLORS.text,
		fontSize: 42,
		fontWeight: '900',
		letterSpacing: 6,
		marginVertical: 8,
	},
	codeHint: { color: COLORS.mutedLight, fontSize: 12, textAlign: 'center' },
	stepsCard: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 15,
		marginTop: 12,
	},
	stepsTitle: {
		color: COLORS.text,
		fontSize: 13.5,
		fontWeight: '800',
		marginBottom: 10,
	},
	stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginBottom: 9 },
	stepNumber: {
		width: 21,
		height: 21,
		borderRadius: 11,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
	},
	stepNumberText: { color: COLORS.accent, fontSize: 10.5, fontWeight: '800' },
	stepText: { color: COLORS.textSecondary, fontSize: 12.5, lineHeight: 18, flex: 1 },
	actionsHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginTop: 18,
		marginBottom: 8,
	},
	actionsTitle: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
	actionsCount: { color: COLORS.muted, fontSize: 12, fontWeight: '700' },
	emptyActions: {
		alignItems: 'center',
		gap: 7,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 20,
	},
	emptyActionsText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		textAlign: 'center',
	},
	actionList: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.lg,
		borderWidth: 1,
		borderColor: COLORS.border,
		overflow: 'hidden',
	},
	actionRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 9,
		paddingHorizontal: 12,
		paddingVertical: 10,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: COLORS.border,
	},
	actionDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: COLORS.accent,
	},
	actionName: { color: COLORS.text, fontSize: 12.5, fontWeight: '700', flex: 1 },
	actionTime: { color: COLORS.muted, fontSize: 11 },
	stopButton: { marginTop: 18 },
});
