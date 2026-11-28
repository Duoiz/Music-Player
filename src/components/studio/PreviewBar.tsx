import React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router, usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useThemeStore } from '../../stores/themeStore'
import { useStudioStore } from '../../stores/studioStore'

/** Shown while a skin from the Studio is being tried on around the app. */
export function PreviewBar() {
	const preview = useThemeStore((s) => s.previewTheme)
	const setPreview = useThemeStore((s) => s.setPreview)
	const save = useStudioStore((s) => s.save)
	const path = usePathname()
	const insets = useSafeAreaInsets()

	if (!preview || path === '/skin-creator') return null

	const button = (label: string, onPress: () => void, primary = false) => (
		<TouchableOpacity style={[styles.button, primary && styles.primary]} onPress={onPress}>
			<Text style={styles.buttonText}>{label}</Text>
		</TouchableOpacity>
	)

	return (
		<View style={[styles.bar, { top: insets.top + 4 }]}>
			<Text style={styles.title} numberOfLines={1}>
				Trying “{preview.name}”
			</Text>
			{button('Stop', () => setPreview(null))}
			{button('Edit', () => router.push('/skin-creator'))}
			{button('Keep', () => void save(), true)}
		</View>
	)
}

const styles = StyleSheet.create({
	bar: {
		position: 'absolute',
		left: 12,
		right: 12,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingLeft: 14,
		paddingRight: 6,
		paddingVertical: 6,
		borderRadius: 22,
		backgroundColor: 'rgba(14, 18, 30, 0.94)',
		borderWidth: 1,
		borderColor: 'rgba(255, 255, 255, 0.22)',
	},
	title: { flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
	button: {
		paddingHorizontal: 12,
		paddingVertical: 7,
		borderRadius: 14,
		backgroundColor: 'rgba(255, 255, 255, 0.12)',
	},
	primary: { backgroundColor: '#2563EB' },
	buttonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
})
