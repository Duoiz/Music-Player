import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { useSurfaces, useTheme } from './ThemeProvider'
import { withAlpha } from '../utils/color'

/**
 * A worn skin's material behind a surface's contents. Place it first inside the
 * surface; under a classic theme it draws nothing.
 */
export function Dressing({
	part,
	radius = 0,
	inset = 0,
	outlined = false,
	lit = false,
}: {
	part: 'card' | 'bar'
	/** corner radius, for surfaces that don't clip what is inside them */
	radius?: number
	/** space left above and below, to part rows that touch */
	inset?: number
	/** draws the card's edge itself */
	outlined?: boolean
	/** marks the row that is playing */
	lit?: boolean
}) {
	const surfaces = useSurfaces()
	const theme = useTheme()
	const [tall, setTall] = useState(false)
	if (!surfaces) return null

	const picture = part === 'card' && tall ? surfaces.panel : surfaces[part]

	return (
		<View
			pointerEvents="none"
			onLayout={(e) => {
				const { width, height } = e.nativeEvent.layout
				setTall(height > width * 0.7)
			}}
			style={[
				styles.fill,
				{ top: inset, bottom: inset, borderRadius: radius },
				outlined && {
					borderRadius: theme.metrics.borderRadiusSmall,
					borderWidth: theme.colors.cardBorderWidth,
					borderColor: lit ? theme.colors.accentPrimary : theme.colors.cardBorderColor,
				},
			]}
		>
			<Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="fill" />
			{lit && (
				<View
					style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.colors.accentPrimary, 0.18) }]}
				/>
			)}
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
})
