/** One burst of paper from a point. It plays once when mounted and never takes touches. */
import React, { useEffect, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
	Easing,
	useAnimatedStyle,
	useSharedValue,
	withDelay,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'

const COLOURS = [STUDIO.accent, STUDIO.good, '#FFD166', '#FF7AA8', '#B78CFF', '#FFFFFF']
/** spreads the pieces evenly without looking regular */
const GOLDEN = 2.39996

interface PieceSpec {
	angle: number
	reach: number
	size: number
	spin: number
	colour: string
}

export function Confetti({
	x,
	y,
	count = 24,
	reach = 150,
	duration = 950,
	delay = 0,
}: {
	x: number
	y: number
	count?: number
	reach?: number
	duration?: number
	delay?: number
}) {
	const t = useSharedValue(0)

	useEffect(() => {
		t.value = withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.quad) }))
	}, [t, delay, duration])

	const pieces = useMemo<PieceSpec[]>(
		() =>
			Array.from({ length: count }, (_, i) => ({
				angle: i * GOLDEN,
				reach: reach * (0.45 + ((i * 7) % 11) / 18),
				size: 6 + (i % 4) * 2,
				spin: (i % 2 ? 1 : -1) * (180 + ((i * 37) % 360)),
				colour: COLOURS[i % COLOURS.length],
			})),
		[count, reach],
	)

	return (
		<View
			pointerEvents="none"
			style={StyleSheet.absoluteFill}
			importantForAccessibility="no-hide-descendants"
		>
			{pieces.map((piece, i) => (
				<Piece key={i} t={t} x={x} y={y} piece={piece} />
			))}
		</View>
	)
}

function Piece({
	t,
	x,
	y,
	piece,
}: {
	t: SharedValue<number>
	x: number
	y: number
	piece: PieceSpec
}) {
	const style = useAnimatedStyle(() => {
		const k = t.value
		return {
			// unseen before the burst starts and after it has fallen
			opacity: k <= 0 || k >= 1 ? 0 : k < 0.65 ? 1 : (1 - k) / 0.35,
			transform: [
				{ translateX: x + Math.cos(piece.angle) * piece.reach * k },
				{ translateY: y + Math.sin(piece.angle) * piece.reach * k + 110 * k * k },
				{ rotate: `${piece.spin * k}deg` },
				{ scale: 1 - 0.35 * k },
			],
		}
	})

	return (
		<Animated.View
			style={[
				styles.piece,
				{ width: piece.size, height: piece.size * 0.6, backgroundColor: piece.colour },
				style,
			]}
		/>
	)
}

const styles = StyleSheet.create({
	piece: { position: 'absolute', left: 0, top: 0, borderRadius: 2 },
})
