import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTheme } from '../ThemeProvider'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'

export interface Choice<T extends string> {
	id: T
	label: string
	icon: keyof typeof Ionicons.glyphMap
	hint?: string
}

interface ChoiceRowProps<T extends string> {
	/** up to three */
	choices: Choice<T>[]
	value?: T | null
	onSelect: (id: T) => void
	/** stack the cards vertically with room for a hint */
	stacked?: boolean
}

/** Three large buttons: the standard way to pick between a few things. */
export function ChoiceRow<T extends string>({ choices, value, onSelect, stacked = false }: ChoiceRowProps<T>) {
	const theme = useTheme()
	const haptic = useHapticFeedback()

	return (
		<View style={stacked ? styles.column : styles.row}>
			{choices.slice(0, 3).map((choice) => {
				const active = choice.id === value
				const foreground = active ? theme.colors.textOnAccent : theme.colors.textPrimary
				return (
					<Pressable
						key={choice.id}
						accessibilityRole="button"
						accessibilityState={{ selected: active }}
						style={({ pressed }) => [
							stacked ? styles.wide : styles.tall,
							{
								backgroundColor: active ? theme.colors.accentPrimary : theme.colors.controlBackground,
								borderColor: active ? theme.colors.accentPrimary : theme.colors.divider,
								borderRadius: theme.metrics.borderRadiusMedium,
								opacity: pressed ? 0.75 : 1,
							},
						]}
						onPress={() => {
							haptic.selection()
							onSelect(choice.id)
						}}
					>
						<Ionicons name={choice.icon} size={stacked ? 28 : 22} color={foreground} />
						<View style={stacked ? styles.wideText : styles.tallText}>
							<Text numberOfLines={1} style={[styles.label, { color: foreground }]}>
								{choice.label}
							</Text>
							{!!choice.hint && (
								<Text
									numberOfLines={2}
									style={[styles.hint, { color: active ? theme.colors.textOnAccent : theme.colors.textSecondary }]}
								>
									{choice.hint}
								</Text>
							)}
						</View>
					</Pressable>
				)
			})}
		</View>
	)
}

const styles = StyleSheet.create({
	row: { flexDirection: 'row', gap: 10 },
	column: { gap: 12 },
	tall: { flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8, borderWidth: 1 },
	wide: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, borderWidth: 1 },
	tallText: { alignItems: 'center' },
	wideText: { flex: 1, gap: 2 },
	label: { fontSize: 15, fontWeight: '700' },
	hint: { fontSize: 12 },
})
