import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
	ActivityIndicator,
	Pressable,
	StyleProp,
	StyleSheet,
	Text,
	TextStyle,
	ViewStyle,
} from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
	title: string;
	onPress?: () => void;
	variant?: ButtonVariant;
	size?: ButtonSize;
	loading?: boolean;
	disabled?: boolean;
	icon?: IoniconName | ReactNode;
	style?: StyleProp<ViewStyle>;
	textStyle?: StyleProp<TextStyle>;
	fullWidth?: boolean;
	accessibilityLabel?: string;
}

const BACKGROUND: Record<ButtonVariant, string> = {
	primary: COLORS.accentDark,
	secondary: COLORS.surfaceRaised,
	outline: 'transparent',
	ghost: 'transparent',
	danger: COLORS.dangerSoft,
};

const BORDER: Record<ButtonVariant, string> = {
	primary: COLORS.accent,
	secondary: COLORS.borderStrong,
	outline: COLORS.borderStrong,
	ghost: 'transparent',
	danger: 'rgba(229, 9, 26, 0.45)',
};

const TEXT_COLOR: Record<ButtonVariant, string> = {
	primary: COLORS.white,
	secondary: COLORS.text,
	outline: COLORS.text,
	ghost: COLORS.textSecondary,
	danger: '#ff6b76',
};

const SIZES: Record<ButtonSize, { height: number; paddingHorizontal: number; fontSize: number; iconSize: number }> = {
	sm: { height: 36, paddingHorizontal: 12, fontSize: 13, iconSize: 16 },
	md: { height: 46, paddingHorizontal: 16, fontSize: 15, iconSize: 18 },
	lg: { height: 54, paddingHorizontal: 20, fontSize: 16, iconSize: 20 },
};

export function Button({
	title,
	onPress,
	variant = 'primary',
	size = 'md',
	loading = false,
	disabled = false,
	icon,
	style,
	textStyle,
	fullWidth = false,
	accessibilityLabel,
}: ButtonProps) {
	const sizeConfig = SIZES[size];
	const textColor = TEXT_COLOR[variant];
	const isDisabled = disabled || loading;

	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel ?? title}
			accessibilityState={{ disabled: isDisabled, busy: loading }}
			disabled={isDisabled}
			onPress={onPress}
			style={({ pressed }) => [
				styles.base,
				{
					backgroundColor: BACKGROUND[variant],
					borderColor: BORDER[variant],
					height: sizeConfig.height,
					paddingHorizontal: sizeConfig.paddingHorizontal,
				},
				fullWidth && styles.fullWidth,
				pressed && !isDisabled && styles.pressed,
				isDisabled && styles.disabled,
				style,
			]}
		>
			{loading ? (
				<ActivityIndicator color={textColor} size="small" />
			) : (
				<>
					{typeof icon === 'string' ? (
						<Ionicons
							name={icon as IoniconName}
							size={sizeConfig.iconSize}
							color={textColor}
							style={title ? { marginRight: 8 } : undefined}
						/>
					) : (
						icon
					)}
					{title ? (
						<Text
							numberOfLines={1}
							style={[
								styles.label,
								{ color: textColor, fontSize: sizeConfig.fontSize },
								textStyle,
							]}
						>
							{title}
						</Text>
					) : null}
				</>
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	base: {
		borderRadius: RADIUS.md,
		borderWidth: 1,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
	},
	fullWidth: {
		width: '100%',
	},
	pressed: {
		opacity: 0.78,
	},
	disabled: {
		opacity: 0.48,
	},
	label: {
		fontWeight: '700',
		letterSpacing: 0.2,
	},
});
