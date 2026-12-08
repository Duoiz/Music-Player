/** A short note at the top of the screen that leaves on its own. */
import React, { useEffect } from 'react'
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import { BOUNCE } from '../feel'
import type { Metrics } from '../metrics'
import { useStudioUi } from '../ui'

function Note({ text }: { text: string }) {
	const enter = useSharedValue(0)
	useEffect(() => {
		enter.value = withSpring(1, BOUNCE)
		AccessibilityInfo.announceForAccessibility(text)
	}, [enter, text])
	const style = useAnimatedStyle(() => ({
		opacity: enter.value,
		transform: [{ translateY: (1 - enter.value) * -20 }, { scale: 0.85 + enter.value * 0.15 }],
	}))
	return (
		<Animated.View style={[styles.note, style]}>
			<Text style={styles.text} numberOfLines={2}>
				{text}
			</Text>
		</Animated.View>
	)
}

export function Toast({ m }: { m: Metrics }) {
	const toast = useStudioUi((s) => s.toast)

	useEffect(() => {
		if (!toast) return
		const timer = setTimeout(() => useStudioUi.getState().hush(), 2600)
		return () => clearTimeout(timer)
	}, [toast])

	if (!toast) return null
	// kept between the two columns of bubbles
	const side = m.bubble + 18
	return (
		<View
			pointerEvents="none"
			style={[styles.row, { top: m.insets.top + 8, left: side, right: side }]}
		>
			<Note key={toast.key} text={toast.text} />
		</View>
	)
}

const styles = StyleSheet.create({
	row: { position: 'absolute', alignItems: 'center' },
	note: {
		paddingHorizontal: 14,
		paddingVertical: 8,
		borderRadius: 18,
		backgroundColor: 'rgba(10, 15, 29, 0.94)',
		borderWidth: 1,
		borderColor: STUDIO.border,
	},
	text: { color: STUDIO.text, fontSize: 12.5, fontWeight: '600', textAlign: 'center' },
})
