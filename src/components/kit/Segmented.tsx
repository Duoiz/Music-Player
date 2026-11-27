import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../ThemeProvider'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'

interface SegmentedProps<T extends string> {
	/** two or three choices */
	options: { id: T; label: string }[]
	value: T
	onChange: (id: T) => void
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
	const theme = useTheme()
	const haptic = useHapticFeedback()

	return (
		<View style={[styles.track, { backgroundColor: theme.colors.controlBackground, borderColor: theme.colors.divider }]}>
			{options.map((option) => {
				const active = option.id === value
				return (
					<Pressable
						key={option.id}
						accessibilityRole="tab"
						accessibilityState={{ selected: active }}
						style={[styles.segment, active && { backgroundColor: theme.colors.accentPrimary }]}
						onPress={() => {
							haptic.selection()
							onChange(option.id)
						}}
					>
						<Text
							numberOfLines={1}
							style={[
								styles.label,
								{ color: active ? theme.colors.textOnAccent : theme.colors.textPrimary },
								active && styles.activeLabel,
							]}
						>
							{option.label}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}

const styles = StyleSheet.create({
	track: { flexDirection: 'row', padding: 4, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
	segment: { flex: 1, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
	label: { fontSize: 14, fontWeight: '500' },
	activeLabel: { fontWeight: '700' },
})
