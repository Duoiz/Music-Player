import React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useThemeStore } from '../stores/themeStore'
import { useCanvasSkinStore } from '../stores/canvasSkinStore'
import { DEFAULT_THEME_ID } from '../themes'
import { logFailure } from '../stores/apiLogStore'

interface State {
	failed: boolean
	/** the skin that was abandoned, for the message */
	removed: string | null
}

/**
 * Last line of defence: if a custom skin ever makes the app fail to draw, switch
 * back to the default theme and carry on instead of staying broken.
 */
export class ThemeSafetyNet extends React.Component<{ children: React.ReactNode }, State> {
	state: State = { failed: false, removed: null }

	static getDerivedStateFromError(): Partial<State> {
		return { failed: true }
	}

	componentDidCatch(error: Error) {
		logFailure('storage', error)
		// a layered skin is taken off first; the classic player takes over
		const layered = useCanvasSkinStore.getState()
		if (layered.activeRef) {
			layered.wear(null)
			this.setState({ failed: false, removed: 'Your layered skin' })
			return
		}
		const store = useThemeStore.getState()
		const onCustom = store.previewTheme !== null || store.activeThemeId !== DEFAULT_THEME_ID
		if (!onCustom) return
		const name = store.getActiveTheme().name
		store.resetToSafeTheme()
		this.setState({ failed: false, removed: name })
	}

	render() {
		const { failed, removed } = this.state
		if (failed) {
			return (
				<View style={styles.screen}>
					<Text style={styles.title}>Something went wrong</Text>
					<Text style={styles.body}>The screen could not be drawn.</Text>
					<TouchableOpacity style={styles.button} onPress={() => this.setState({ failed: false })}>
						<Text style={styles.buttonText}>Try again</Text>
					</TouchableOpacity>
				</View>
			)
		}
		return (
			<View style={styles.fill}>
				{this.props.children}
				{removed !== null && (
					<TouchableOpacity style={styles.notice} onPress={() => this.setState({ removed: null })}>
						<Text style={styles.noticeText}>
							“{removed}” could not be drawn, so the default theme is on. Your skins are still saved. Tap to dismiss.
						</Text>
					</TouchableOpacity>
				)}
			</View>
		)
	}
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, backgroundColor: '#10131C' },
	title: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
	body: { color: '#BDC2D0', fontSize: 14, textAlign: 'center' },
	button: { marginTop: 8, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14, backgroundColor: '#2563EB' },
	buttonText: { color: '#FFFFFF', fontWeight: '700' },
	notice: { position: 'absolute', left: 16, right: 16, top: 48, padding: 14, borderRadius: 14, backgroundColor: '#1F2433' },
	noticeText: { color: '#FFFFFF', fontSize: 13, lineHeight: 18 },
})
