import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
	Pressable,
	StyleProp,
	StyleSheet,
	Text,
	TextInput,
	TextInputProps,
	TextStyle,
	View,
	ViewStyle,
} from 'react-native';

import { COLORS, RADIUS } from '@/constants/theme';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
	label?: string;
	error?: string;
	hint?: string;
	containerStyle?: StyleProp<ViewStyle>;
	inputStyle?: StyleProp<TextStyle>;
}

export function TextField({
	label,
	error,
	hint,
	containerStyle,
	inputStyle,
	secureTextEntry,
	multiline,
	editable = true,
	onFocus,
	onBlur,
	...props
}: TextFieldProps) {
	const [focused, setFocused] = useState(false);
	const [hideSecure, setHideSecure] = useState(true);

	return (
		<View style={[styles.container, containerStyle]}>
			{label ? <Text style={styles.label}>{label}</Text> : null}
			<View
				style={[
					styles.inputWrap,
					multiline && styles.inputWrapMultiline,
					focused && styles.inputWrapFocused,
					!!error && styles.inputWrapError,
					!editable && styles.inputWrapDisabled,
				]}
			>
				<TextInput
					{...props}
					editable={editable}
					multiline={multiline}
					secureTextEntry={secureTextEntry ? hideSecure : false}
					placeholderTextColor={COLORS.muted}
					selectionColor={COLORS.accent}
					onFocus={(event) => {
						setFocused(true);
						onFocus?.(event);
					}}
					onBlur={(event) => {
						setFocused(false);
						onBlur?.(event);
					}}
					style={[
						styles.input,
						multiline && styles.inputMultiline,
						inputStyle,
					]}
				/>
				{secureTextEntry ? (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={hideSecure ? 'Show password' : 'Hide password'}
						hitSlop={10}
						onPress={() => setHideSecure((value) => !value)}
						style={styles.trailing}
					>
						<Ionicons
							name={hideSecure ? 'eye-outline' : 'eye-off-outline'}
							size={20}
							color={COLORS.mutedLight}
						/>
					</Pressable>
				) : null}
			</View>
			{error ? (
				<Text style={styles.error}>{error}</Text>
			) : hint ? (
				<Text style={styles.hint}>{hint}</Text>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		marginBottom: 14,
	},
	label: {
		color: COLORS.textSecondary,
		fontSize: 13,
		fontWeight: '600',
		marginBottom: 7,
		letterSpacing: 0.2,
	},
	inputWrap: {
		backgroundColor: COLORS.surfaceAlt,
		borderColor: COLORS.border,
		borderRadius: RADIUS.md,
		borderWidth: 1,
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 14,
		minHeight: 48,
	},
	inputWrapMultiline: {
		alignItems: 'flex-start',
	},
	inputWrapFocused: {
		borderColor: COLORS.accent,
		backgroundColor: COLORS.surface,
	},
	inputWrapError: {
		borderColor: '#ff6b76',
	},
	inputWrapDisabled: {
		opacity: 0.6,
	},
	input: {
		flex: 1,
		color: COLORS.text,
		fontSize: 15,
		paddingVertical: 10,
	},
	inputMultiline: {
		minHeight: 94,
		textAlignVertical: 'top',
		paddingTop: 12,
	},
	trailing: {
		paddingLeft: 10,
		paddingVertical: 8,
	},
	hint: {
		color: COLORS.muted,
		fontSize: 12,
		marginTop: 6,
		lineHeight: 17,
	},
	error: {
		color: '#ff6b76',
		fontSize: 12,
		marginTop: 6,
		lineHeight: 17,
	},
});
