/** One bento tile: a preview or an icon, a name, and a springy way in. */
import React, { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Animated, {
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withDelay,
	withRepeat,
	withSpring,
	withTiming,
} from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import { BOUNCE } from '../feel'
import type { TileSpec } from '../panels/common'

const PAD = 6

export function Tile({
	tile,
	width,
	height,
	index,
	onPress,
}: {
	tile: TileSpec
	width: number
	height: number
	/** its place in the grid, which staggers the entrance */
	index: number
	onPress: () => void
}) {
	const enter = useSharedValue(0)
	const squash = useSharedValue(1)
	const glow = useSharedValue(0)
	const still = useReducedMotion()
	const offered = tile.tone === 'offer'

	useEffect(() => {
		enter.value = withDelay(Math.min(index, 10) * 24, withSpring(1, BOUNCE))
	}, [enter, index])

	// a tile the walkthrough offers breathes, so the eye finds it
	useEffect(() => {
		if (!offered || still) return
		glow.value = withRepeat(withTiming(1, { duration: 750 }), -1, true)
	}, [glow, offered, still])

	const motion = useAnimatedStyle(() => ({
		opacity: Math.min(1, enter.value * 1.4),
		transform: [
			{ translateY: (1 - enter.value) * 18 },
			{ scale: (0.7 + enter.value * 0.3) * squash.value * (1 + glow.value * 0.025) },
		],
	}))

	const big = height >= 100
	const tiny = height < 62
	const ink = tile.tone === 'accent' ? STUDIO.onAccent : tile.tone === 'danger' ? STUDIO.danger : STUDIO.text
	const quiet = tile.tone === 'accent' ? STUDIO.onAccent : STUDIO.muted
	const showNote = !!tile.note && !tiny && (height >= 76 || !tile.art)
	// a narrow tile gives a long name a second line rather than cutting it short
	const wraps = width < 110 && height >= 100 && tile.label.length > 9
	const textHeight = (showNote ? 30 : 16) + (wraps ? 15 : 0)
	const artWidth = width - PAD * 2 - 2
	const artHeight = height - PAD * 2 - textHeight - 2
	const art = tile.art && artHeight > 14 ? tile.art(artWidth, artHeight) : null
	// a wide, flat tile reads better with its icon beside the words
	const row = !art && width > height * 2.1

	return (
		<Animated.View style={[styles.fill, motion]}>
			<Pressable
				onPress={onPress}
				onPressIn={() => {
					squash.value = withSpring(0.93, BOUNCE)
				}}
				onPressOut={() => {
					squash.value = withSpring(1, BOUNCE)
				}}
				accessibilityRole="button"
				accessibilityLabel={[tile.label, tile.note, tile.drill ? 'more choices' : ''].filter(Boolean).join(', ')}
				accessibilityState={{ selected: !!tile.on, disabled: !!tile.off }}
				style={[
					styles.tile,
					big && styles.big,
					row && styles.row,
					tile.tone === 'accent' && styles.accent,
					tile.tone === 'danger' && styles.danger,
					tile.on && styles.on,
					offered && styles.offer,
					tile.off && styles.off,
				]}
			>
				{art ? (
					<View style={styles.art} pointerEvents="none">
						{art}
					</View>
				) : tile.icon ? (
					<Ionicons name={tile.icon} size={big ? 30 : tiny ? 16 : 20} color={tile.tone === 'accent' ? ink : STUDIO.accent} />
				) : null}
				<View style={row ? styles.beside : styles.below}>
					<Text
						style={[styles.label, big && !wraps && styles.labelBig, { color: ink }]}
						numberOfLines={wraps ? 2 : 1}
					>
						{tile.label}
					</Text>
					{showNote && (
						<Text style={[styles.note, { color: quiet }]} numberOfLines={1}>
							{tile.note}
						</Text>
					)}
				</View>
				{tile.drill && (
					<View style={styles.chevron} pointerEvents="none">
						<Ionicons name="chevron-forward" size={12} color={quiet} />
					</View>
				)}
			</Pressable>
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	tile: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 3,
		padding: PAD,
		borderRadius: 18,
		borderWidth: 1.5,
		borderColor: 'transparent',
		backgroundColor: STUDIO.panelAlt,
		overflow: 'hidden',
	},
	big: { borderRadius: 24 },
	row: { flexDirection: 'row', gap: 8 },
	accent: { backgroundColor: STUDIO.accent },
	danger: { backgroundColor: 'rgba(255, 138, 138, 0.14)' },
	on: { borderColor: STUDIO.accent, backgroundColor: 'rgba(56, 225, 255, 0.18)' },
	offer: { borderColor: STUDIO.accent, borderWidth: 2.5, backgroundColor: 'rgba(56, 225, 255, 0.26)' },
	off: { opacity: 0.45 },
	art: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
	below: { alignItems: 'center', alignSelf: 'stretch' },
	beside: { flexShrink: 1 },
	label: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
	labelBig: { fontSize: 14 },
	note: { fontSize: 10, textAlign: 'center' },
	chevron: { position: 'absolute', top: 6, right: 6 },
})
