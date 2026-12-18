import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/theme';

interface StackHeaderProps {
	title?: string;
	onBack?: () => void;
	right?: ReactNode;
	transparent?: boolean;
	showBack?: boolean;
}

export function StackHeader({
	title,
	onBack,
	right,
	transparent = false,
	showBack = true,
}: StackHeaderProps) {
	const router = useRouter();

	return (
		<SafeAreaView
			edges={['top']}
			style={[styles.safeArea, transparent && styles.safeAreaTransparent]}
		>
			<View style={styles.row}>
				{showBack ? (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel="Go back"
						hitSlop={8}
						onPress={() => {
							if (onBack) onBack();
							else if (router.canGoBack()) router.back();
							else router.replace('/');
						}}
						style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
					>
						<Ionicons name="chevron-back" size={26} color={COLORS.text} />
					</Pressable>
				) : (
					<View style={styles.leftSpacer} />
				)}
				<Text style={styles.title} numberOfLines={1}>
					{title ?? ''}
				</Text>
				<View style={styles.right}>{right}</View>
			</View>
		</SafeAreaView>
	);
}

const styles = StyleSheet.create({
	safeArea: {
		backgroundColor: COLORS.bg,
		zIndex: 10,
	},
	safeAreaTransparent: {
		backgroundColor: 'transparent',
	},
	row: {
		height: 52,
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 10,
	},
	backButton: {
		width: 42,
		height: 42,
		borderRadius: 21,
		alignItems: 'center',
		justifyContent: 'center',
	},
	pressed: {
		opacity: 0.6,
		backgroundColor: COLORS.surfaceAlt,
	},
	leftSpacer: {
		width: 42,
	},
	title: {
		flex: 1,
		color: COLORS.text,
		fontSize: 18,
		fontWeight: '700',
		marginHorizontal: 4,
	},
	right: {
		minWidth: 42,
		alignItems: 'flex-end',
		justifyContent: 'center',
		flexDirection: 'row',
		gap: 8,
	},
});
