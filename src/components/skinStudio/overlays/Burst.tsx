/** A small burst of colour for a save. */
import React, { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
	Easing,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { STUDIO } from '../../studio/controls'
import type { Metrics } from '../metrics'
import { useStudioUi } from '../ui'

const COLOURS = [STUDIO.accent, STUDIO.good, '#ff4fa3', '#ffd25e', '#a98bff']
const COUNT = 18

function Spark({ i, out, reach }: { i: number; out: SharedValue<number>; reach: number }) {
	const angle = (i / COUNT) * Math.PI * 2
	const far = reach * (0.6 + ((i * 7) % 5) / 10)
	const style = useAnimatedStyle(() => ({
		opacity: out.value >= 1 ? 0 : 1 - out.value * out.value,
		transform: [
			{ translateX: Math.cos(angle) * far * out.value },
			// the pieces sag as they slow down
			{ translateY: Math.sin(angle) * far * out.value + 70 * out.value * out.value },
			{ rotate: `${out.value * 320 + i * 20}deg` },
			{ scale: 1 - out.value * 0.5 },
		],
	}))
	return <Animated.View style={[styles.spark, { backgroundColor: COLOURS[i % COLOURS.length] }, style]} />
}

export function Burst({ m }: { m: Metrics }) {
	const burst = useStudioUi((s) => s.burst)
	const still = useReducedMotion()
	const out = useSharedValue(1)

	useEffect(() => {
		if (!burst || still) return
		out.value = 0
		out.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })
	}, [burst, still, out])

	if (!burst || still) return null
	return (
		<View pointerEvents="none" style={[styles.middle, { left: m.width / 2, top: m.height * 0.34 }]}>
			{Array.from({ length: COUNT }, (_, i) => (
				<Spark key={i} i={i} out={out} reach={m.width * 0.42} />
			))}
		</View>
	)
}

const styles = StyleSheet.create({
	middle: { position: 'absolute', width: 0, height: 0 },
	spark: { position: 'absolute', left: -6, top: -6, width: 12, height: 12, borderRadius: 3 },
})
