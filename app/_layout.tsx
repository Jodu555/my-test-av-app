import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { AppTabBar } from '@/components/AppTabBar';
import { GlobalBanner } from '@/components/GlobalBanner';
import { GlobalSearchModal } from '@/components/GlobalSearch';
import { COLORS } from '@/constants/theme';
import { useAppSocket } from '@/hooks/useAppSocket';
import useStore, { userRequiresOnboarding } from '@/hooks/useStore';

const navigationTheme = {
	...DarkTheme,
	colors: {
		...DarkTheme.colors,
		primary: COLORS.accent,
		background: COLORS.bg,
		card: COLORS.bg,
		text: COLORS.text,
		border: COLORS.border,
		notification: COLORS.accent,
	},
};

export default function RootLayout() {
	const authReady = useStore((state) => state.authReady);
	const authToken = useStore((state) => state.authToken);
	const user = useStore((state) => state.user);
	const onboardingSkipUntil = useStore((state) => state.onboardingSkipUntil);
	const fullscreenRoute = useStore((state) => state.fullscreenRoute);
	const initAuth = useStore((state) => state.initAuth);
	const fetchHealth = useStore((state) => state.fetchHealth);
	const fetchAuthInfo = useStore((state) => state.fetchAuthInfo);

	useAppSocket();

	useEffect(() => {
		initAuth();
	}, [initAuth]);

	useEffect(() => {
		if (!authReady) return;
		void fetchHealth();
		const healthTimer = setInterval(() => {
			void fetchHealth();
		}, 5 * 60 * 1000);
		return () => clearInterval(healthTimer);
	}, [authReady, authToken, fetchHealth]);

	useEffect(() => {
		if (!authReady || !authToken) return;
		// Keep account settings/status in sync with server-side changes.
		const authTimer = setInterval(() => {
			void fetchAuthInfo();
		}, 60 * 1000);
		return () => clearInterval(authTimer);
	}, [authReady, authToken, fetchAuthInfo]);

	if (!authReady) {
		return (
			<View style={styles.splash}>
				<ActivityIndicator size="large" color={COLORS.accent} />
			</View>
		);
	}

	const loggedIn = Boolean(authToken && user);
	const onboarding = loggedIn && userRequiresOnboarding(user, onboardingSkipUntil);
	const canBrowse = loggedIn && !onboarding;

	return (
		<SafeAreaProvider>
			<ThemeProvider value={navigationTheme}>
				<StatusBar style="light" hidden={!!fullscreenRoute} />
				<GlobalBanner hidden={!!fullscreenRoute} />
				{canBrowse && <GlobalSearchModal />}
				<Stack
					screenOptions={{
						headerShown: false,
						orientation: 'portrait',
						contentStyle: { backgroundColor: COLORS.bg },
						animation: 'slide_from_right',
					}}
				>
					<Stack.Protected guard={!loggedIn}>
						<Stack.Screen name="login" options={{ animation: 'fade' }} />
						<Stack.Screen name="register" />
						<Stack.Screen name="forgot-password" />
					</Stack.Protected>
					<Stack.Protected guard={onboarding}>
						<Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
					</Stack.Protected>
					<Stack.Protected guard={canBrowse}>
						<Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
						<Stack.Screen name="watch/[uuid]" options={({ route }) => {
							const fullscreen = route.key === fullscreenRoute;
							return {
								orientation: fullscreen ? 'landscape' : 'portrait',
								navigationBarHidden: fullscreen,
								gestureEnabled: !fullscreen,
							};
						}} />
						<Stack.Screen name="playlist/[uuid]" />
						<Stack.Screen name="franchise/[slug]" />
						<Stack.Screen name="history" />
						<Stack.Screen name="news" />
						<Stack.Screen name="list" />
						<Stack.Screen name="staff/index" />
						<Stack.Screen name="staff/admin" />
						<Stack.Screen name="staff/todo" />
						<Stack.Screen name="staff/anidb" />
						<Stack.Screen name="staff/calendar" />
						<Stack.Screen name="staff/rmvc" />
						<Stack.Screen name="+not-found" />
					</Stack.Protected>
				</Stack>
				{canBrowse && <AppTabBar hidden={!!fullscreenRoute} />}
			</ThemeProvider>
		</SafeAreaProvider>
	);
}

const styles = StyleSheet.create({
	splash: {
		flex: 1,
		backgroundColor: COLORS.bg,
		alignItems: 'center',
		justifyContent: 'center',
	},
});
