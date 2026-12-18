import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { Button } from '@/components/ui/Button';

interface ConfirmModalProps {
	visible: boolean;
	title: string;
	message: string;
	confirmLabel?: string;
	cancelLabel?: string;
	destructive?: boolean;
	loading?: boolean;
	error?: string;
	icon?: 'trash-outline' | 'log-out-outline' | 'alert-circle-outline' | 'help-circle-outline';
	onCancel: () => void;
	onConfirm: () => void;
}

export function ConfirmModal({
	visible,
	title,
	message,
	confirmLabel = 'Confirm',
	cancelLabel = 'Cancel',
	destructive = false,
	loading = false,
	error,
	icon = 'help-circle-outline',
	onCancel,
	onConfirm,
}: ConfirmModalProps) {
	return (
		<Modal
			visible={visible}
			transparent
			animationType="fade"
			statusBarTranslucent
			onRequestClose={() => {
				if (!loading) onCancel();
			}}
		>
			<View style={styles.overlay}>
				<Pressable
					style={StyleSheet.absoluteFill}
					accessibilityLabel="Close dialog"
					onPress={() => {
						if (!loading) onCancel();
					}}
				/>
				<View style={styles.card}>
					<View style={[styles.iconCircle, destructive && styles.iconCircleDanger]}>
						<Ionicons
							name={icon}
							size={26}
							color={destructive ? '#ff6b76' : COLORS.accent}
						/>
					</View>
					<Text style={styles.title}>{title}</Text>
					<Text style={styles.message}>{message}</Text>

					{error ? (
						<View style={styles.errorBanner}>
							<Ionicons name="alert-circle-outline" size={16} color="#ff6b76" />
							<Text style={styles.errorText}>{error}</Text>
						</View>
					) : null}

					<View style={styles.actions}>
						<Button
							title={cancelLabel}
							variant="outline"
							onPress={onCancel}
							disabled={loading}
							style={styles.action}
						/>
						<Button
							title={confirmLabel}
							variant={destructive ? 'danger' : 'primary'}
							loading={loading}
							onPress={onConfirm}
							style={styles.action}
						/>
					</View>
				</View>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	overlay: {
		flex: 1,
		backgroundColor: COLORS.backdrop,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 22,
	},
	card: {
		width: '100%',
		maxWidth: 380,
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 22,
		alignItems: 'center',
	},
	iconCircle: {
		width: 54,
		height: 54,
		borderRadius: 27,
		backgroundColor: COLORS.accentSoft,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 12,
	},
	iconCircleDanger: {
		backgroundColor: 'rgba(229, 9, 26, 0.2)',
	},
	title: {
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '800',
		textAlign: 'center',
	},
	message: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		lineHeight: 20,
		textAlign: 'center',
		marginTop: 8,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 7,
		backgroundColor: COLORS.accentSoft,
		borderRadius: RADIUS.sm,
		paddingHorizontal: 10,
		paddingVertical: 8,
		marginTop: 12,
		alignSelf: 'stretch',
	},
	errorText: {
		color: '#ff8a93',
		fontSize: 12.5,
		flex: 1,
		lineHeight: 17,
	},
	actions: {
		flexDirection: 'row',
		gap: 10,
		marginTop: 20,
		alignSelf: 'stretch',
	},
	action: {
		flex: 1,
	},
});
