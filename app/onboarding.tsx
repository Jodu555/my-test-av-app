import { Ionicons } from '@expo/vector-icons';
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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function OnboardingScreen() {
	const user = useStore((state) => state.user);
	const onboardingStepOne = useStore((state) => state.onboardingStepOne);
	const onboardingStepTwo = useStore((state) => state.onboardingStepTwo);
	const skipOnboarding = useStore((state) => state.skipOnboarding);
	const logout = useStore((state) => state.logout);

	const [step, setStep] = useState<1 | 2>(1);
	const [email, setEmail] = useState(
		user?.email && !user.email.toLowerCase().endsWith('@nil.com') ? user.email : '',
	);
	const [code, setCode] = useState('');
	const [loading, setLoading] = useState(false);
	const [skipping, setSkipping] = useState(false);
	const [error, setError] = useState('');

	const handleSendCode = async () => {
		if (loading) return;
		const trimmedEmail = email.trim();
		if (!EMAIL_PATTERN.test(trimmedEmail)) {
			setError('Enter a valid email address.');
			return;
		}
		setError('');
		setLoading(true);
		const result = await onboardingStepOne(trimmedEmail);
		setLoading(false);
		if (!result.ok) {
			setError(result.error || 'Could not send verification code.');
			return;
		}
		setEmail(trimmedEmail);
		setCode('');
		setStep(2);
	};

	const handleVerify = async () => {
		if (loading) return;
		const trimmedCode = code.trim();
		if (trimmedCode.length < 4 || trimmedCode.length > 6) {
			setError('Enter the 4 to 6 character verification code.');
			return;
		}
		setError('');
		setLoading(true);
		const result = await onboardingStepTwo(email.trim(), trimmedCode);
		setLoading(false);
		if (!result.ok) {
			setError(result.error || 'Verification failed.');
			return;
		}
	};

	const handleSkip = async () => {
		if (skipping || loading) return;
		setSkipping(true);
		await skipOnboarding();
		setSkipping(false);
	};

	const handleSignOut = async () => {
		if (loading) return;
		await logout();
	};

	return (
		<View style={styles.root}>
			<View style={styles.glow} pointerEvents="none" />
			<SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
				<KeyboardAvoidingView
					style={styles.flex}
					behavior={Platform.OS === 'ios' ? 'padding' : undefined}
				>
					<ScrollView
						contentContainerStyle={styles.scroll}
						keyboardShouldPersistTaps="handled"
						showsVerticalScrollIndicator={false}
					>
						<View style={styles.topRow}>
							<Text style={styles.brand}>
								Cine<Text style={styles.brandAccent}>Finn</Text>
							</Text>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel="Sign out"
								onPress={handleSignOut}
								hitSlop={8}
								style={styles.signOutButton}
							>
								<Ionicons name="log-out-outline" size={16} color={COLORS.mutedLight} />
								<Text style={styles.signOutText}>Sign out</Text>
							</Pressable>
						</View>

						<View style={styles.hero}>
							<View style={styles.iconCircle}>
								<Ionicons
									name={step === 1 ? 'mail-unread-outline' : 'shield-checkmark-outline'}
									size={32}
									color={COLORS.white}
								/>
							</View>
							<Text style={styles.title}>
								{step === 1 ? 'Verify your email' : 'Check your inbox'}
							</Text>
							<Text style={styles.description}>
								{step === 1
									? `Hi ${user?.username ?? 'there'}! Add your email address to activate your trial account and secure it for password recovery.`
									: `We sent a verification code to ${email}. Enter it below to finish activating your account.`}
							</Text>
						</View>

						<View style={styles.card}>
							{step === 1 ? (
								<>
									<TextField
										label="Email address"
										value={email}
										onChangeText={(value) => {
											setEmail(value);
											if (error) setError('');
										}}
										placeholder="you@example.com"
										keyboardType="email-address"
										autoCapitalize="none"
										autoCorrect={false}
										autoComplete="email"
										textContentType="emailAddress"
										editable={!loading}
										onSubmitEditing={handleSendCode}
										returnKeyType="send"
									/>
									{error ? (
										<View style={styles.errorBanner}>
											<Ionicons name="alert-circle-outline" size={18} color="#ff6b76" />
											<Text style={styles.errorText}>{error}</Text>
										</View>
									) : null}
									<Button
										title="Send verification code"
										icon="paper-plane-outline"
										size="lg"
										fullWidth
										loading={loading}
										onPress={handleSendCode}
									/>
								</>
							) : (
								<>
									<TextField
										label="Verification code"
										value={code}
										onChangeText={(value) => {
											setCode(value);
											if (error) setError('');
										}}
										placeholder="4–6 character code"
										keyboardType="number-pad"
										autoCapitalize="none"
										autoCorrect={false}
										autoComplete="one-time-code"
										textContentType="oneTimeCode"
										maxLength={6}
										editable={!loading}
										onSubmitEditing={handleVerify}
										returnKeyType="done"
									/>
									{error ? (
										<View style={styles.errorBanner}>
											<Ionicons name="alert-circle-outline" size={18} color="#ff6b76" />
											<Text style={styles.errorText}>{error}</Text>
										</View>
									) : null}
									<Button
										title="Verify email"
										icon="checkmark-circle-outline"
										size="lg"
										fullWidth
										loading={loading}
										onPress={handleVerify}
									/>
									<Button
										title="Use a different email"
										variant="ghost"
										size="sm"
										disabled={loading}
										onPress={() => {
											setStep(1);
											setCode('');
											setError('');
										}}
										style={styles.secondaryButton}
									/>
								</>
							)}

							<View style={styles.skipBox}>
								<View style={styles.skipTextRow}>
									<Ionicons name="time-outline" size={16} color={COLORS.mutedLight} />
									<Text style={styles.skipText}>
										You can skip verification for 24 hours if you cannot verify right now.
									</Text>
								</View>
								<Button
									title="Skip for 24 hours"
									variant="secondary"
									size="md"
									fullWidth
									loading={skipping}
									disabled={loading}
									onPress={handleSkip}
								/>
							</View>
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
		top: -110,
		left: -80,
		width: 270,
		height: 270,
		borderRadius: 135,
		backgroundColor: 'rgba(229, 9, 26, 0.13)',
	},
	scroll: {
		flexGrow: 1,
		paddingHorizontal: 20,
		paddingBottom: 28,
	},
	topRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingTop: 8,
		marginBottom: 28,
	},
	brand: {
		color: COLORS.text,
		fontSize: 20,
		fontWeight: '900',
		letterSpacing: -0.3,
	},
	brandAccent: {
		color: COLORS.accent,
	},
	signOutButton: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 5,
		paddingHorizontal: 10,
		paddingVertical: 6,
		borderRadius: RADIUS.pill,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
	},
	signOutText: {
		color: COLORS.mutedLight,
		fontSize: 12,
		fontWeight: '600',
	},
	hero: {
		alignItems: 'center',
		marginBottom: 24,
	},
	iconCircle: {
		width: 68,
		height: 68,
		borderRadius: 22,
		backgroundColor: COLORS.accent,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 16,
	},
	title: {
		color: COLORS.text,
		fontSize: 25,
		fontWeight: '800',
		textAlign: 'center',
	},
	description: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 21,
		textAlign: 'center',
		marginTop: 8,
		maxWidth: 340,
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
	secondaryButton: {
		marginTop: 8,
		alignSelf: 'center',
	},
	skipBox: {
		marginTop: 18,
		paddingTop: 16,
		borderTopWidth: 1,
		borderTopColor: COLORS.border,
	},
	skipTextRow: {
		flexDirection: 'row',
		alignItems: 'flex-start',
		gap: 8,
		marginBottom: 12,
	},
	skipText: {
		color: COLORS.mutedLight,
		fontSize: 12.5,
		lineHeight: 18,
		flex: 1,
	},
});
