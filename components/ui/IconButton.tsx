import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import {
	ActivityIndicator,
	Pressable,
	StyleProp,
	StyleSheet,
	ViewStyle,
} from 'react-native';

import { COLORS } from '@/constants/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
export type IconButtonVariant = 'surface' | 'ghost' | 'accent' | 'danger' | 'outline';

interface IconButtonProps {
	name: IoniconName;
	onPress?: () => void;
	size?: number;
	containerSize?: number;
	variant?: IconButtonVariant;
	color?: string;
	disabled?: boolean;
	loading?: boolean;
	accessibilityLabel: string;
	style?: StyleProp<ViewStyle>;
	hitSlop?: number;
}

const BACKGROUND: Record<IconButtonVariant, string> = {
	surface: 'rgba(16, 21, 34, 0.86)',
	ghost: 'transparent',
	accent: COLORS.accent,
	danger: COLORS.dangerSoft,
	outline: COLORS.surfaceRaised,
};

const BORDER: Record<IconButtonVariant, string> = {
	surface: COLORS.border,
	ghost: 'transparent',
	accent: COLORS.accent,
	danger: 'rgba(229, 9, 26, 0.4)',
	outline: COLORS.borderStrong,
};

export function IconButton({
	name,
	onPress,
	size = 20,
	containerSize = 40,
	variant = 'surface',
	color,
	disabled = false,
	loading = false,
	accessibilityLabel,
	style,
	hitSlop = 6,
}: IconButtonProps) {
	const isDisabled = disabled || loading;
	const iconColor =
		color ??
		(variant === 'accent'
			? COLORS.white
			: variant === 'danger'
				? '#ff6b76'
				: variant === 'ghost'
					? COLORS.textSecondary
					: COLORS.text);

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			accessibilityState={{ disabled: isDisabled, busy: loading }}
			disabled={isDisabled}
			hitSlop={hitSlop}
			onPress={onPress}
			style={({ pressed }) => [
				styles.base,
				{
					width: containerSize,
					height: containerSize,
					borderRadius: containerSize / 2,
					backgroundColor: BACKGROUND[variant],
					borderColor: BORDER[variant],
				},
				pressed && !isDisabled && styles.pressed,
				isDisabled && styles.disabled,
				style,
			]}
		>
			{loading ? (
				<ActivityIndicator size="small" color={iconColor} />
			) : (
				<Ionicons name={name} size={size} color={iconColor} />
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	base: {
		alignItems: 'center',
		justifyContent: 'center',
		borderWidth: 1,
	},
	pressed: {
		opacity: 0.72,
	},
	disabled: {
		opacity: 0.45,
	},
});
