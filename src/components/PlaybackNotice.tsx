import React, { useEffect } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSheetColors } from './useSheetColors'
import { usePlayerStore } from '../stores/playerStore'

const VISIBLE_MS = 6000

/** A short, plain message when playback fails. The details go to the admin log. */
export function PlaybackNotice() {
	const colors = useSheetColors()
	const message = usePlayerStore((s) => s.playbackError)
	const dismiss = usePlayerStore((s) => s.dismissError)

	useEffect(() => {
		if (!message) return
		const timer = setTimeout(dismiss, VISIBLE_MS)
		return () => clearTimeout(timer)
	}, [message, dismiss])

	if (!message) return null

	return (
		<Pressable
			accessibilityRole="alert"
			accessibilityHint="Tap to dismiss"
			onPress={dismiss}
			style={[styles.notice, { backgroundColor: colors.surface, borderColor: colors.border }]}
		>
			<Ionicons name="alert-circle" size={20} color={colors.accent} />
			<Text numberOfLines={2} style={[styles.text, { color: colors.text }]}>
				{message}
			</Text>
		</Pressable>
	)
}

const styles = StyleSheet.create({
	notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: 1, marginBottom: 8 },
	text: { flex: 1, fontSize: 13, fontWeight: '600' },
})
