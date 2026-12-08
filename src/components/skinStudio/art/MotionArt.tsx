/** A little shape that acts out each kind of movement, so no words are needed. */
import React, { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
	Easing,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withRepeat,
	withTiming,
} from 'react-native-reanimated'
import type { ReactName } from '../../../canvas/types'
import { STUDIO } from '../../studio/controls'

export const MotionArt = React.memo(function MotionArt({ react, size }: { react: ReactName; size: number }) {
	const t = useSharedValue(0)
	const still = useReducedMotion()
	const side = Math.max(10, Math.min(34, size * 0.7))

	useEffect(() => {
		if (still || !react) return
		t.value = 0
		t.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.linear }), -1, false)
	}, [t, still, react])

	const style = useAnimatedStyle(() => {
		const p = t.value
		const wave = Math.sin(p * Math.PI * 2)
		const beat = Math.abs(Math.sin(p * Math.PI * 2))
		let x = 0
		let y = 0
		let turn = 0
		let grow = 1
		let width = side
		let opacity = 1
		if (react === 'spin') turn = p * 360
		else if (react === 'turn') turn = wave * 130
		else if (react === 'slide') x = wave * side * 0.6
		else if (react === 'fill') width = side * (0.15 + 0.85 * p)
		else if (react === 'pulse') grow = 0.75 + beat * 0.4
		else if (react === 'flicker') opacity = Math.floor(p * 14) % 3 ? 1 : 0.35
		else if (react === 'bob') y = wave * side * 0.28
		else if (react === 'sway') turn = wave * 18
		else if (react === 'shake') x = Math.sin(p * Math.PI * 18) * side * 0.14
		else if (react === 'blink') opacity = p < 0.5 ? 1 : 0.1
		return {
			width,
			opacity,
			transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }, { scale: grow }],
		}
	})

	// lighting up is shown as a halo swelling behind the shape
	const halo = useAnimatedStyle(() => {
		const beat = Math.abs(Math.sin(t.value * Math.PI * 2))
		return { opacity: beat * 0.45, transform: [{ scale: 1 + beat * 0.5 }] }
	})
	const outline = { width: side, height: side, borderRadius: side * 0.28 }

	return (
		<View style={[styles.box, { height: Math.max(side, size) }]}>
			{react === 'glow' && <Animated.View style={[styles.halo, outline, halo]} />}
			<Animated.View style={[styles.shape, outline, style]}>
				<View style={styles.notch} />
			</Animated.View>
		</View>
	)
})

const styles = StyleSheet.create({
	box: { alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
	shape: { backgroundColor: STUDIO.accent, alignItems: 'center' },
	halo: { position: 'absolute', backgroundColor: STUDIO.accent },
	// shows which way is up while it turns
	notch: { width: 3, height: '35%', marginTop: '12%', borderRadius: 2, backgroundColor: STUDIO.onAccent },
})
