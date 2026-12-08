import React, { useEffect, useState } from 'react'
import { Stack, SplashScreen } from 'expo-router'
import TrackPlayer from 'react-native-track-player'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { StyleSheet, ActivityIndicator, View, Text, PermissionsAndroid, Platform } from 'react-native'
import { ThemeProvider } from '../src/components/ThemeProvider'
import { ThemedStatusBar } from '../src/components/ThemedStatusBar'
import { ThemeSafetyNet } from '../src/components/ThemeSafetyNet'
import { PreviewBar } from '../src/components/studio/PreviewBar'
import { setupTrackPlayer } from '../src/services/trackPlayerSetup'
import { PlaybackService } from '../src/services/trackPlayerService'
import { useTrackPlayerSync } from '../src/hooks/useTrackProgress'
import {
	useFonts,
	Orbitron_400Regular,
	Orbitron_600SemiBold,
	Orbitron_700Bold,
} from '@expo-google-fonts/orbitron'
import {
	Rajdhani_400Regular,
	Rajdhani_500Medium,
	Rajdhani_600SemiBold,
	Rajdhani_700Bold,
} from '@expo-google-fonts/rajdhani'

import { useThemeStore } from '../src/stores/themeStore'
import { pruneMissingDownloads } from '../src/services/downloadService'

// Prevent auto-hiding the splash screen until everything is ready
SplashScreen.preventAutoHideAsync()

// Register the playback service at the module level (runs once)
TrackPlayer.registerPlaybackService(() => PlaybackService)

/**
 * Inner component that syncs TrackPlayer state.
 * Must be inside ThemeProvider.
 */
function TrackPlayerSyncWrapper({ children }: { children: React.ReactNode }) {
	useTrackPlayerSync()
	return <>{children}</>
}

/**
 * Root layout — wraps the entire app with:
 * 1. GestureHandlerRootView (required for gesture-based components)
 * 2. ThemeProvider (provides active theme to all screens)
 * 3. TrackPlayer initialization
 * 4. Stack navigator (tabs + modal player + skin creator)
 */
export default function RootLayout() {
	const [isReady, setIsReady] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const [fontsLoaded] = useFonts({
		Orbitron_400Regular,
		Orbitron_600SemiBold,
		Orbitron_700Bold,
		Rajdhani_400Regular,
		Rajdhani_500Medium,
		Rajdhani_600SemiBold,
		Rajdhani_700Bold,
	})

	useEffect(() => {
		async function init() {
			try {
				if (Platform.OS === 'android' && Platform.Version >= 33) {
					await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
				}

				// Load user-created custom themes from AsyncStorage
				await useThemeStore.getState().loadCustomThemes()
				// Drop downloads whose files are gone; no need to wait for it
				pruneMissingDownloads()

				const success = await setupTrackPlayer()
				if (!success) {
					setError('Failed to initialize audio player')
				}
			} catch (err) {
				console.error('TrackPlayer init error:', err)
				setError('Failed to initialize audio player')
			} finally {
				setIsReady(true)
			}
		}
		init()
	}, [])

	useEffect(() => {
		if (isReady && fontsLoaded) {
			SplashScreen.hideAsync()
		}
	}, [isReady, fontsLoaded])

	if (!isReady || !fontsLoaded) {
		return (
			<View style={styles.loadingContainer}>
				<ActivityIndicator size="large" color="#00B050" />
				<Text style={styles.loadingText}>Loading player...</Text>
			</View>
		)
	}

	return (
		<GestureHandlerRootView style={styles.root}>
			<ThemeSafetyNet>
				<ThemeProvider>
					<TrackPlayerSyncWrapper>
						<ThemedStatusBar />
						<Stack
							screenOptions={{
								headerShown: false,
							}}
						>
							<Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
							<Stack.Screen
								name="player"
								options={{
									presentation: 'modal',
									animation: 'slide_from_bottom',
									gestureEnabled: true,
									fullScreenGestureEnabled: true,
								}}
							/>
							<Stack.Screen name="admin" options={{ animation: 'slide_from_right' }} />
							<Stack.Screen name="canvas-test" options={{ animation: 'slide_from_right' }} />
							<Stack.Screen
								name="skin-studio"
								// swiping would fight dragging parts around
								options={{ animation: 'fade', gestureEnabled: false }}
							/>
							<Stack.Screen name="skin-showcase" options={{ animation: 'fade', gestureEnabled: false }} />
							<Stack.Screen
								name="skin-creator"
								options={{
									presentation: 'modal',
									animation: 'slide_from_bottom',
									// swiping would fight the Studio's own sliders
									gestureEnabled: false,
								}}
							/>
						</Stack>
					</TrackPlayerSyncWrapper>
					<PreviewBar />
				</ThemeProvider>
			</ThemeSafetyNet>
		</GestureHandlerRootView>
	)
}


const styles = StyleSheet.create({
	root: {
		flex: 1,
	},
	loadingContainer: {
		flex: 1,
		justifyContent: 'center',
		alignItems: 'center',
		backgroundColor: '#87CEEB',
		gap: 16,
	},
	loadingText: {
		color: '#1a1a1a',
		fontSize: 16,
		fontWeight: '500',
	},
})
