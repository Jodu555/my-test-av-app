import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS } from '@/constants/theme';
import { StackHeader } from '@/components/StackHeader';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { apiRequest, getErrorMessage } from '@/lib/api';

type Stage = 1 | 2 | 3 | 4;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
	const router = useRouter();
	const [stage, setStage] = useState<Stage>(1);
	const [email, setEmail] = useState('');
	const [token, setToken] = useState('');
	const [newPassword, setNewPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');

	const handleStageOne = async () => {
		if (loading) return;
		const trimmedEmail = email.trim();
		if (!EMAIL_PATTERN.test(trimmedEmail)) {
			setError('Enter a valid email address.');
			return;
		}
		setError('');
		setLoading(true);
		try {
			await apiRequest('/auth/forgotPassword', {
				method: 'POST',
				body: { email: trimmedEmail },
			});
			setEmail(trimmedEmail);
			setStage(2);
		} catch (err) {
			setError(getErrorMessage(err, 'Could not send a reset code.'));
		} finally {
			setLoading(false);
		}
	};

	const handleStageTwo = async () => {
		if (loading) return;
		const trimmedToken = token.trim();
		if (trimmedToken.length < 5 || trimmedToken.length > 15) {
			setError('Reset tokens are 5 to 15 characters long.');
			return;
		}
		setError('');
		setLoading(true);
		try {
			await apiRequest('/auth/forgotPassword', {
				method: 'PUT',
				body: { email: email.trim(), token: trimmedToken },
			});
			setToken(trimmedToken);
			setStage(3);
		} catch (err) {
			setError(getErrorMessage(err, 'Invalid or expired reset token.'));
		} finally {
			setLoading(false);
		}
	};

	const handleStageThree = async () => {
		if (loading) return;
		const passwordLength = newPassword.trim().length;
		if (passwordLength < 3 || newPassword.length > 50) {
			setError('Password must be between 3 and 50 characters.');
			return;
		}
		if (newPassword !== confirmPassword) {
			setError('Passwords do not match.');
			return;
		}
		setError('');
		setLoading(true);
		try {
			await apiRequest('/auth/forgotPassword', {
				method: 'PATCH',
				body: { email: email.trim(), token: token.trim(), newPassword },
			});
			setStage(4);
		} catch (err) {
			setError(getErrorMessage(err, 'Could not reset your password.'));
		} finally {
			setLoading(false);
		}
	};

	const restart = () => {
		setStage(1);
		setToken('');
		setNewPassword('');
		setConfirmPassword('');
		setError('');
	};

	const stepNumber = stage === 4 ? 3 : stage;
	const stepTitle =
		stage === 1
			? 'Request a reset code'
			: stage === 2
				? 'Enter your reset code'
				: stage === 3
					? 'Choose a new password'
					: 'Password updated';
	const stepDescription =
		stage === 1
			? 'Enter the email address connected to your account and we will send you a reset code.'
			: stage === 2
				? `Enter the 6-digit code sent to ${email}. The code is valid for 24 hours.`
				: stage === 3
					? 'Pick a new password for your account. You will be able to sign in with it right away.'
					: 'Your password has been reset successfully. You can now sign in with your new password.';

	const iconName =
		stage === 1
			? 'mail-outline'
			: stage === 2
				? 'key-outline'
				: stage === 3
					? 'lock-closed-outline'
					: 'checkmark-circle-outline';

	return (
		<View style={styles.root}>
			<SafeAreaView style={styles.flex} edges={['bottom']}>
				<StackHeader title="Reset password" onBack={() => router.replace('/login')} />
				<KeyboardAvoidingView
					style={styles.flex}
					behavior={Platform.OS === 'ios' ? 'padding' : undefined}
				>
					<ScrollView
						contentContainerStyle={styles.scroll}
						keyboardShouldPersistTaps="handled"
						showsVerticalScrollIndicator={false}
					>
						<View style={styles.stepper}>
							{[1, 2, 3].map((step) => {
								const done = stepNumber > step || stage === 4;
								const active = stepNumber === step && stage !== 4;
								return (
									<View key={step} style={styles.stepperItem}>
										<View
											style={[
												styles.stepCircle,
												active && styles.stepCircleActive,
												done && styles.stepCircleDone,
											]}
										>
											{done ? (
												<Ionicons name="checkmark" size={15} color={COLORS.white} />
											) : (
												<Text
													style={[
														styles.stepNumber,
														active && styles.stepNumberActive,
													]}
												>
													{step}
												</Text>
											)}
										</View>
										{step < 3 ? (
											<View
												style={[
													styles.stepLine,
													stepNumber > step && styles.stepLineDone,
												]}
											/>
										) : null}
									</View>
								);
							})}
						</View>

						<View style={styles.card}>
							<View style={[styles.iconCircle, stage === 4 && styles.iconCircleSuccess]}>
								<Ionicons
									name={iconName}
									size={30}
									color={stage === 4 ? COLORS.success : COLORS.white}
								/>
							</View>
							<Text style={styles.title}>{stepTitle}</Text>
							<Text style={styles.description}>{stepDescription}</Text>

							{stage === 1 ? (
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
										onSubmitEditing={handleStageOne}
										returnKeyType="send"
									/>
									{error ? <ErrorBanner message={error} /> : null}
									<Button
										title="Send reset code"
										icon="paper-plane-outline"
										size="lg"
										fullWidth
										loading={loading}
										onPress={handleStageOne}
									/>
								</>
							) : null}

							{stage === 2 ? (
								<>
									<TextField
										label="Reset code"
										value={token}
										onChangeText={(value) => {
											setToken(value);
											if (error) setError('');
										}}
										placeholder="Code from your email"
										keyboardType="number-pad"
										autoCapitalize="none"
										autoCorrect={false}
										maxLength={15}
										editable={!loading}
										onSubmitEditing={handleStageTwo}
										returnKeyType="next"
									/>
									{error ? <ErrorBanner message={error} /> : null}
									<Button
										title="Verify code"
										icon="checkmark-outline"
										size="lg"
										fullWidth
										loading={loading}
										onPress={handleStageTwo}
									/>
									<View style={styles.linkRow}>
										<Button
											title="Use a different email"
											variant="ghost"
											size="sm"
											onPress={restart}
											disabled={loading}
										/>
										<Button
											title="Resend code"
											variant="ghost"
											size="sm"
											disabled={loading}
											onPress={handleStageOne}
										/>
									</View>
								</>
							) : null}

							{stage === 3 ? (
								<>
									<TextField
										label="New password"
										value={newPassword}
										onChangeText={(value) => {
											setNewPassword(value);
											if (error) setError('');
										}}
										placeholder="At least 3 characters"
										secureTextEntry
										autoCapitalize="none"
										autoCorrect={false}
										autoComplete="new-password"
										editable={!loading}
									/>
									<TextField
										label="Confirm new password"
										value={confirmPassword}
										onChangeText={(value) => {
											setConfirmPassword(value);
											if (error) setError('');
										}}
										placeholder="Repeat the new password"
										secureTextEntry
										autoCapitalize="none"
										autoCorrect={false}
										autoComplete="new-password"
										editable={!loading}
										onSubmitEditing={handleStageThree}
										returnKeyType="done"
									/>
									{error ? <ErrorBanner message={error} /> : null}
									<Button
										title="Update password"
										icon="save-outline"
										size="lg"
										fullWidth
										loading={loading}
										onPress={handleStageThree}
									/>
									<View style={styles.linkRow}>
										<Button
											title="Start over"
											variant="ghost"
											size="sm"
											onPress={restart}
											disabled={loading}
										/>
									</View>
								</>
							) : null}

							{stage === 4 ? (
								<Button
									title="Back to sign in"
									icon="log-in-outline"
									size="lg"
									fullWidth
									onPress={() => router.replace('/login')}
									style={styles.successButton}
								/>
							) : null}
						</View>
					</ScrollView>
				</KeyboardAvoidingView>
			</SafeAreaView>
		</View>
	);
}

function ErrorBanner({ message }: { message: string }) {
	return (
		<View style={styles.errorBanner}>
			<Ionicons name="alert-circle-outline" size={18} color="#ff6b76" />
			<Text style={styles.errorText}>{message}</Text>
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
	stepper: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 24,
		paddingHorizontal: 16,
	},
	stepperItem: {
		flexDirection: 'row',
		alignItems: 'center',
		flex: 1,
		maxWidth: 150,
	},
	stepCircle: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: COLORS.surfaceAlt,
		borderWidth: 1,
		borderColor: COLORS.border,
		alignItems: 'center',
		justifyContent: 'center',
	},
	stepCircleActive: {
		backgroundColor: COLORS.accent,
		borderColor: COLORS.accent,
	},
	stepCircleDone: {
		backgroundColor: COLORS.success,
		borderColor: COLORS.success,
	},
	stepNumber: {
		color: COLORS.muted,
		fontSize: 12.5,
		fontWeight: '700',
	},
	stepNumberActive: {
		color: COLORS.white,
	},
	stepLine: {
		flex: 1,
		height: 2,
		backgroundColor: COLORS.surfaceRaised,
		marginHorizontal: 6,
	},
	stepLineDone: {
		backgroundColor: COLORS.success,
	},
	card: {
		backgroundColor: COLORS.surface,
		borderRadius: RADIUS.xl,
		borderWidth: 1,
		borderColor: COLORS.border,
		padding: 20,
	},
	iconCircle: {
		width: 60,
		height: 60,
		borderRadius: 30,
		backgroundColor: COLORS.accent,
		alignItems: 'center',
		justifyContent: 'center',
		marginBottom: 16,
	},
	iconCircleSuccess: {
		backgroundColor: COLORS.successSoft,
	},
	title: {
		color: COLORS.text,
		fontSize: 21,
		fontWeight: '800',
	},
	description: {
		color: COLORS.mutedLight,
		fontSize: 14,
		lineHeight: 21,
		marginTop: 8,
		marginBottom: 20,
	},
	errorBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		backgroundColor: COLORS.dangerSoft,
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
	linkRow: {
		flexDirection: 'row',
		justifyContent: 'center',
		alignItems: 'center',
		gap: 4,
		marginTop: 10,
		flexWrap: 'wrap',
	},
	successButton: {
		marginTop: 4,
	},
});
