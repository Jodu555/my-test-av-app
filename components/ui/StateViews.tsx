import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';
import { Button } from '@/components/ui/Button';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export function LoadingView({
	message = 'Loading…',
	compact = false,
}: {
	message?: string;
	compact?: boolean;
}) {
	return (
		<View style={[styles.container, compact && styles.containerCompact]}>
			<ActivityIndicator size="large" color={COLORS.accent} />
			{message ? <Text style={styles.message}>{message}</Text> : null}
		</View>
	);
}

export function ErrorView({
	title = 'Something went wrong',
	message,
	onRetry,
	compact = false,
}: {
	title?: string;
	message: string;
	onRetry?: () => void;
	compact?: boolean;
}) {
	return (
		<View style={[styles.container, compact && styles.containerCompact]}>
			<View style={[styles.iconCircle, { backgroundColor: COLORS.accentSoft }]}>
				<Ionicons name="alert-circle-outline" size={32} color="#ff6b76" />
			</View>
			<Text style={styles.title}>{title}</Text>
			<Text style={styles.description}>{message}</Text>
			{onRetry ? (
				<Button
					title="Try again"
					icon="refresh"
					variant="secondary"
					size="md"
					onPress={onRetry}
					style={styles.action}
				/>
			) : null}
		</View>
	);
}

export function EmptyState({
	icon = 'film-outline',
	title,
	description,
	actionLabel,
	onAction,
	actionIcon,
	children,
}: {
	icon?: IoniconName;
	title: string;
	description?: string;
	actionLabel?: string;
	onAction?: () => void;
	actionIcon?: IoniconName;
	children?: ReactNode;
}) {
	return (
		<View style={styles.container}>
			<View style={styles.iconCircle}>
				<Ionicons name={icon} size={32} color={COLORS.mutedLight} />
			</View>
			<Text style={styles.title}>{title}</Text>
			{description ? <Text style={styles.description}>{description}</Text> : null}
			{actionLabel && onAction ? (
				<Button
					title={actionLabel}
					icon={actionIcon}
					variant="primary"
					onPress={onAction}
					style={styles.action}
				/>
			) : null}
			{children}
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 32,
		paddingVertical: 40,
	},
	containerCompact: {
		flex: 0,
		paddingVertical: 28,
	},
	iconCircle: {
		width: 68,
		height: 68,
		borderRadius: RADIUS.pill,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 16,
	},
	title: {
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '700',
		textAlign: 'center',
		marginBottom: 8,
	},
	description: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 20,
		textAlign: 'center',
	},
	message: {
		color: COLORS.mutedLight,
		fontSize: 14,
		marginTop: 12,
	},
	action: {
		marginTop: 20,
		minWidth: 150,
	},
});
