import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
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
import { StackHeader } from '@/components/StackHeader';
import { Button } from '@/components/ui/Button';
import { ErrorView, LoadingView } from '@/components/ui/StateViews';
import { TextField } from '@/components/ui/TextField';
import useStore from '@/hooks/useStore';

export default function RegisterScreen() {
	const router = useRouter();
	const register = useStore((state) => state.register);
	const checkRegisterEnabled = useStore((state) => state.checkRegisterEnabled);
	const registerEnabled = useStore((state) => state.registerEnabled);
	const registerEnabledError = useStore((state) => state.registerEnabledError);
	const authLoading = useStore((state) => state.authLoading);

	const [checking, setChecking] = useState(true);
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [registrationToken, setRegistrationToken] = useState('');
	const [error, setError] = useState('');

	useFocusEffect(useCallback(() => {
		let active = true;
		setChecking(true);
		checkRegisterEnabled().finally(() => {
			if (active) setChecking(false);
		});
		const timer = setInterval(() => { void checkRegisterEnabled(); }, 30_000);
		return () => {
			active = false;
			clearInterval(timer);
		};
	}, [checkRegisterEnabled]));

	const handleRetryCheck = () => {
		if (checking) return;
		setChecking(true);
		void checkRegisterEnabled().finally(() => setChecking(false));
	};

	const handleSubmit = async () => {
		if (authLoading) return;
		const trimmedUsername = username.trim();
		const trimmedToken = registrationToken.trim();

		if (trimmedUsername.length < 3 || trimmedUsername.length > 20) {
			setError('Username must be between 3 and 20 characters.');
			return;
		}
		if (!/^[a-zA-Z0-9]+$/.test(trimmedUsername)) {
			setError('Username may only contain letters and numbers.');
			return;
		}
		const passwordLength = password.trim().length;
		if (passwordLength < 3 || password.length > 50) {
			setError('Password must be between 3 and 50 characters.');
			return;
		}
		if (password !== confirmPassword) {
			setError('Passwords do not match.');
			return;
		}
		if (trimmedToken.length < 5 || trimmedToken.length > 15) {
			setError('Registration token must be between 5 and 15 characters.');
			return;
		}

		setError('');
		const result = await register(trimmedUsername, password, trimmedToken);
		if (!result.ok) {
			setError(result.error || 'Registration failed.');
		}
	};

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader title="Create account" />
				<KeyboardAvoidingView
					style={styles.flex}
					behavior={Platform.OS === 'ios' ? 'padding' : undefined}
				>
					{checking ? (
						<LoadingView message="Checking registration availability…" />
					) : registerEnabled === null ? (
						<View style={styles.closedWrap}>
							<ErrorView
								compact
								title="Could not check registration"
								message={
									registerEnabledError ||
									'Registration availability could not be determined. Check your connection and try again.'
								}
								onRetry={handleRetryCheck}
							/>
						</View>
					) : registerEnabled === false ? (
						<View style={styles.closedWrap}>
							<View style={styles.closedIcon}>
								<Ionicons name="lock-closed-outline" size={34} color={COLORS.mutedLight} />
							</View>
							<Text style={styles.closedTitle}>Registration is closed</Text>
							<Text style={styles.closedText}>
								New accounts are currently disabled on this server. Ask an administrator
								for access or sign in with an existing account.
							</Text>
							<Button
								title="Back to sign in"
								icon="arrow-back-outline"
								variant="secondary"
								onPress={() => router.replace('/login')}
								style={styles.closedButton}
							/>
						</View>
					) : (
						<ScrollView
							contentContainerStyle={styles.scroll}
							keyboardShouldPersistTaps="handled"
							showsVerticalScrollIndicator={false}
						>
							<View style={styles.intro}>
								<Text style={styles.introTitle}>Join CineFinn</Text>
								<Text style={styles.introText}>
									Create your account with a registration token from an administrator.
								</Text>
							</View>

							<View style={styles.card}>
								<TextField
									label="Username"
									value={username}
									onChangeText={(value) => {
										setUsername(value);
										if (error) setError('');
									}}
									placeholder="3–20 letters or numbers"
									autoCapitalize="none"
									autoCorrect={false}
									autoComplete="username-new"
									maxLength={24}
									editable={!authLoading}
									hint="Only letters and numbers, no spaces."
								/>

								<TextField
									label="Password"
									value={password}
									onChangeText={(value) => {
										setPassword(value);
										if (error) setError('');
									}}
									placeholder="At least 3 characters"
									secureTextEntry
									autoCapitalize="none"
									autoCorrect={false}
									autoComplete="new-password"
									editable={!authLoading}
								/>

								<TextField
									label="Confirm password"
									value={confirmPassword}
									onChangeText={(value) => {
										setConfirmPassword(value);
										if (error) setError('');
									}}
									placeholder="Repeat your password"
									secureTextEntry
									autoCapitalize="none"
									autoCorrect={false}
									autoComplete="new-password"
									editable={!authLoading}
								/>

								<TextField
									label="Registration token"
									value={registrationToken}
									onChangeText={(value) => {
										setRegistrationToken(value);
										if (error) setError('');
									}}
									placeholder="5–15 characters"
									autoCapitalize="none"
									autoCorrect={false}
									maxLength={20}
									editable={!authLoading}
									hint="Provided by the server administrator."
									onSubmitEditing={handleSubmit}
									returnKeyType="go"
								/>

								{error ? (
									<View style={styles.errorBanner}>
										<Ionicons name="alert-circle-outline" size={18} color="#ff6b76" />
										<Text style={styles.errorText}>{error}</Text>
									</View>
								) : null}

								<Button
									title="Create account"
									icon="person-add-outline"
									size="lg"
									fullWidth
									loading={authLoading}
									onPress={handleSubmit}
								/>
							</View>

							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Back to sign in"
								onPress={() => router.replace('/login')}
								style={styles.signInRow}
								hitSlop={8}
							>
								<Text style={styles.signInText}>
									Already have an account?{' '}
									<Text style={styles.signInLink}>Sign in</Text>
								</Text>
							</Pressable>
						</ScrollView>
					)}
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
	scroll: {
		paddingHorizontal: 20,
		paddingTop: 12,
		paddingBottom: 32,
	},
	intro: {
		marginBottom: 18,
	},
	introTitle: {
		color: COLORS.text,
		fontSize: 26,
		fontWeight: '800',
	},
	introText: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 20,
		marginTop: 6,
	},
	card: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 18,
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
	signInRow: {
		alignItems: 'center',
		marginTop: 20,
		paddingVertical: 6,
	},
	signInText: {
		color: COLORS.mutedLight,
		fontSize: 13.5,
	},
	signInLink: {
		color: COLORS.white,
		fontWeight: '700',
	},
	closedWrap: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 32,
	},
	closedIcon: {
		width: 74,
		height: 74,
		borderRadius: 37,
		backgroundColor: COLORS.surfaceAlt,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 16,
	},
	closedTitle: {
		color: COLORS.text,
		fontSize: 20,
		fontWeight: '800',
		marginBottom: 8,
		textAlign: 'center',
	},
	closedText: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 21,
		textAlign: 'center',
	},
	closedButton: {
		marginTop: 22,
		minWidth: 180,
	},
});
