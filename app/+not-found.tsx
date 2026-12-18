import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { COLORS, RADIUS } from '@/constants/theme';

export default function NotFoundScreen() {
	const router = useRouter();

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
				<View style={styles.card}>
					<View style={styles.iconCircle}>
						<Ionicons name="film-outline" size={32} color={COLORS.accent} />
					</View>
					<Text style={styles.code}>404</Text>
					<Text style={styles.title}>This screen does not exist</Text>
					<Text style={styles.description}>
						The page you were looking for could not be found. Head back home and keep
						watching.
					</Text>
					<Button
						title="Back to Home"
						icon="home-outline"
						variant="primary"
						onPress={() => router.replace('/')}
						style={styles.button}
					/>
				</View>
			</SafeAreaView>
		</View>
	);

}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: COLORS.bg,
	},
	safe: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 24,
	},
	card: {
		width: '100%',
		maxWidth: 420,
		alignItems: 'center',
		paddingHorizontal: 24,
		paddingVertical: 30,
		borderRadius: RADIUS.xl,
		backgroundColor: COLORS.surface,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	iconCircle: {
		width: 70,
		height: 70,
		borderRadius: 35,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: COLORS.accentSoft,
		marginBottom: 16,
	},
	code: {
		color: COLORS.accent,
		fontSize: 13,
		fontWeight: '800',
		letterSpacing: 1.5,
		marginBottom: 6,
	},
	title: {
		color: COLORS.text,
		fontSize: 21,
		fontWeight: '800',
		textAlign: 'center',
	},
	description: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		lineHeight: 20,
		textAlign: 'center',
		marginTop: 8,
	},
	button: {
		marginTop: 22,
		alignSelf: 'stretch',
	},
});
