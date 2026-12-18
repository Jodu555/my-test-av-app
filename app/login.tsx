import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import useStore from '@/hooks/useStore';

export default function LoginScreen() {
	const router = useRouter();
	const login = useStore((state) => state.login);
	const authLoading = useStore((state) => state.authLoading);

	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');

	const handleSubmit = async () => {
		if (authLoading) return;
		if (!/^[a-zA-Z0-9]{3,20}$/.test(username.trim())) {
			setError('Username must be 3–20 letters or numbers.');
			return;
		}
		if (password.trim().length < 3 || password.length > 50) {
			setError('Password must be between 3 and 50 characters.');
			return;
		}
		setError('');
		const result = await login(username, password);
		if (!result.ok) {
			setError(result.error || 'Login failed.');
		}
	};

	return (
		<View style={styles.root}>
			<View style={styles.glow} pointerEvents="none" />
			<SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
				<KeyboardAvoidingView
					style={styles.flex}
					behavior={Platform.OS === 'ios' ? 'padding' : undefined}
				>
					<ScrollView
						contentContainerStyle={styles.scroll}
						keyboardShouldPersistTaps="handled"
						showsVerticalScrollIndicator={false}
					>
						<View style={styles.hero}>
							<View style={styles.logoBox}>
								<Ionicons name="film" size={34} color={COLORS.white} />
							</View>
							<Text style={styles.brand}>
								Cine<Text style={styles.brandAccent}>Finn</Text>
							</Text>
							<Text style={styles.tagline}>
								Anime, movies and more — continue right where you left off.
							</Text>
						</View>

						<View style={styles.card}>
							<Text style={styles.cardTitle}>Welcome back</Text>
							<Text style={styles.cardSubtitle}>Sign in to your CineFinn account</Text>

							<TextField
								label="Username"
								value={username}
								onChangeText={(value) => {
									setUsername(value);
									if (error) setError('');
								}}
								placeholder="Your username"
								autoCapitalize="none"
								autoCorrect={false}
								autoComplete="username"
								textContentType="username"
								returnKeyType="next"
								editable={!authLoading}
							/>

							<TextField
								label="Password"
								value={password}
								onChangeText={(value) => {
									setPassword(value);
									if (error) setError('');
								}}
								placeholder="Your password"
								secureTextEntry
								autoCapitalize="none"
								autoCorrect={false}
								autoComplete="password"
								textContentType="password"
								returnKeyType="go"
								onSubmitEditing={handleSubmit}
								editable={!authLoading}
							/>

							{error ? (
								<View style={styles.errorBanner}>
									<Ionicons name="alert-circle-outline" size={18} color="#ff6b76" />
									<Text style={styles.errorText}>{error}</Text>
								</View>
							) : null}

							<Button
								title="Sign in"
								icon="log-in-outline"
								size="lg"
								fullWidth
								loading={authLoading}
								onPress={handleSubmit}
								style={styles.submitButton}
							/>

							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Forgot password"
								hitSlop={8}
								onPress={() => router.push('/forgot-password')}
								style={styles.forgotButton}
							>
								<Text style={styles.forgotText}>Forgot password?</Text>
							</Pressable>
						</View>

						<View style={styles.footer}>
							<Text style={styles.footerText}>New to CineFinn?</Text>
							<Button
								title="Create an account"
								icon="person-add-outline"
								variant="outline"
								fullWidth
								onPress={() => router.push('/register')}
							/>
						</View>
					</ScrollView>
				</KeyboardAvoidingView>
			</SafeAreaView>
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: COLORS.bg,
	},
	flex: {
		flex: 1,
	},
	glow: {
		position: 'absolute',
		top: -90,
		right: -70,
		width: 250,
		height: 250,
		borderRadius: 125,
		backgroundColor: 'rgba(229, 9, 26, 0.14)',
	},
	safe: {
		flex: 1,
	},
	scroll: {
		flexGrow: 1,
		paddingHorizontal: 20,
		paddingTop: 36,
		paddingBottom: 24,
	},
	hero: {
		alignItems: 'center',
		marginBottom: 28,
	},
	logoBox: {
		width: 72,
		height: 72,
		borderRadius: 22,
		backgroundColor: COLORS.accent,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 14,
		shadowColor: COLORS.accent,
		shadowOpacity: 0.45,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 8 },
		elevation: 7,
	},
	brand: {
		color: COLORS.text,
		fontSize: 34,
		fontWeight: '900',
		letterSpacing: -0.6,
	},
	brandAccent: {
		color: COLORS.accent,
	},
	tagline: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		lineHeight: 20,
		textAlign: 'center',
		marginTop: 8,
		maxWidth: 290,
	},
	card: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 20,
	},
	cardTitle: {
		color: COLORS.text,
		fontSize: 21,
		fontWeight: '800',
	},
	cardSubtitle: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		marginTop: 4,
		marginBottom: 20,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.accentSoft,
		borderRadius: RADIUS.sm,
		paddingHorizontal: 11,
		paddingVertical: 9,
		marginBottom: 14,
	},
	errorText: {
		color: '#ff8a93',
		fontSize: 13,
		flex: 1,
		lineHeight: 18,
	},
	submitButton: {
		marginTop: 2,
	},
	forgotButton: {
		alignSelf: 'center',
		marginTop: 16,
		paddingVertical: 4,
	},
	forgotText: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
		fontWeight: '600',
	},
	footer: {
		marginTop: 24,
		alignItems: 'center',
	},
	footerText: {
		color: COLORS.muted,
		fontSize: 13,
		marginBottom: 10,
	},
});
