import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useTheme } from '../ThemeProvider'

interface WheelCardProps {
	title: string
	subtitle?: string
	/** shown on the right, such as a duration or a count */
	meta?: string
	artwork?: string
	icon?: keyof typeof Ionicons.glyphMap
	focused: boolean
	/** highlights the song that is playing */
	active?: boolean
	badge?: keyof typeof Ionicons.glyphMap
}

/** One slot of a wheel: picture, two lines of text and a short note. */
export function WheelCard({ title, subtitle, meta, artwork, icon = 'musical-note', focused, active, badge }: WheelCardProps) {
	const theme = useTheme()
	const background = focused ? theme.colors.controlBackgroundActive : theme.colors.controlBackground

	return (
		<View
			style={[
				styles.card,
				{
					backgroundColor: background,
					borderColor: focused ? theme.colors.accentPrimary : theme.colors.divider,
					borderRadius: theme.metrics.borderRadiusMedium,
				},
			]}
		>
			<View style={[styles.art, { backgroundColor: `${theme.colors.accentPrimary}22` }]}>
				{artwork ? (
					<Image source={{ uri: artwork }} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={artwork} />
				) : (
					<Ionicons name={icon} size={24} color={theme.colors.accentPrimary} />
				)}
				{active && (
					<View style={styles.playing}>
						<Ionicons name="volume-high" size={22} color="#FFFFFF" />
					</View>
				)}
			</View>
			<View style={styles.text}>
				<Text
					numberOfLines={1}
					style={[styles.title, { color: active ? theme.colors.accentPrimary : theme.colors.textPrimary }]}
				>
					{title}
				</Text>
				{!!subtitle && (
					<Text numberOfLines={1} style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
						{subtitle}
					</Text>
				)}
			</View>
			{badge && <Ionicons name={badge} size={16} color={theme.colors.accentPrimary} />}
			{!!meta && <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>{meta}</Text>}
		</View>
	)
}

const styles = StyleSheet.create({
	card: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderWidth: 1 },
	art: { width: 56, height: 56, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
	playing: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
	text: { flex: 1, gap: 3 },
	title: { fontSize: 16, fontWeight: '700' },
	subtitle: { fontSize: 13 },
	meta: { fontSize: 12, fontVariant: ['tabular-nums'] },
})
