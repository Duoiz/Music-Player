import React from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTheme } from '../ThemeProvider'
import { GlassCard } from '../GlassCard'

interface EmptyStateProps {
	icon: keyof typeof Ionicons.glyphMap
	title: string
	message?: string
	busy?: boolean
	actionLabel?: string
	onAction?: () => void
}

/** Used for empty lists, progress and problems, so they all read the same way. */
export function EmptyState({ icon, title, message, busy, actionLabel, onAction }: EmptyStateProps) {
	const theme = useTheme()

	return (
		<View style={styles.fill}>
			<GlassCard intensity="light">
				<View style={styles.content}>
					{busy ? (
						<ActivityIndicator size="large" color={theme.colors.accentPrimary} />
					) : (
						<Ionicons name={icon} size={44} color={theme.colors.accentPrimary} />
					)}
					<Text style={[styles.title, { color: theme.colors.textPrimary }]}>{title}</Text>
					{!!message && <Text style={[styles.message, { color: theme.colors.textSecondary }]}>{message}</Text>}
					{!!actionLabel && !!onAction && (
						<Pressable
							accessibilityRole="button"
							onPress={onAction}
							style={[styles.button, { backgroundColor: theme.colors.accentPrimary }]}
						>
							<Text style={[styles.buttonText, { color: theme.colors.textOnAccent }]}>{actionLabel}</Text>
						</Pressable>
					)}
				</View>
			</GlassCard>
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, justifyContent: 'center' },
	content: { alignItems: 'center', gap: 10 },
	title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
	message: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
	button: { marginTop: 6, minHeight: 44, paddingHorizontal: 28, borderRadius: 22, justifyContent: 'center' },
	buttonText: { fontSize: 15, fontWeight: '700' },
})
