/**
 * Dims the screen around the target, rings it, and takes every touch that falls
 * outside it. Touches inside the hole go straight to the Studio underneath.
 */
import React, { useEffect, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
	Easing,
	cancelAnimation,
	useAnimatedStyle,
	useDerivedValue,
	useSharedValue,
	withRepeat,
	withSequence,
	withSpring,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { Canvas, DiffRect, rect, rrect } from '@shopify/react-native-skia'
import { STUDIO } from '../../studio/controls'
import { around, centreOf, type Rect } from './places'

const SPRING = { damping: 19, stiffness: 190, mass: 0.8 }
const CORNER = 18

interface Box {
	x: SharedValue<number>
	y: SharedValue<number>
	w: SharedValue<number>
	h: SharedValue<number>
	r: SharedValue<number>
}

/** shared values that spring to a rect, closing to a dot in the middle when there is none */
function useSpringBox(target: Rect | null, screen: Rect, round: boolean, still: boolean): Box {
	const to = target ?? { ...centreOf(screen), width: 0, height: 0 }
	const x = useSharedValue(to.x)
	const y = useSharedValue(to.y)
	const w = useSharedValue(to.width)
	const h = useSharedValue(to.height)
	const r = useSharedValue(CORNER)
	const radius = round
		? Math.min(to.width, to.height) / 2
		: Math.min(CORNER, to.width / 2, to.height / 2)

	useEffect(() => {
		const go = (value: number) => (still ? value : withSpring(value, SPRING))
		x.value = go(to.x)
		y.value = go(to.y)
		w.value = go(to.width)
		h.value = go(to.height)
		r.value = go(radius)
	}, [to.x, to.y, to.width, to.height, radius, still, x, y, w, h, r])

	return useMemo(() => ({ x, y, w, h, r }), [x, y, w, h, r])
}

export function Spotlight({
	screen,
	hole,
	ring,
	dest,
	open,
	round,
	dim,
	still,
	nudge,
	onMiss,
}: {
	screen: Rect
	/** undimmed and touchable */
	hole: Rect | null
	/** what the ring goes round */
	ring: Rect | null
	dest: Rect | null
	/** further areas that take touches without being lit */
	open: Rect[]
	round: boolean
	dim: number
	still: boolean
	/** changes each time the ring should call for attention */
	nudge: number
	onMiss: () => void
}) {
	const light = useSpringBox(hole, screen, round, still)
	const circle = useSpringBox(ring, screen, round, still)

	const outer = useMemo(
		() => rrect(rect(0, 0, screen.width, screen.height), 0, 0),
		[screen.width, screen.height],
	)
	const inner = useDerivedValue(() =>
		rrect(
			rect(
				light.x.value,
				light.y.value,
				Math.max(0.1, light.w.value),
				Math.max(0.1, light.h.value),
			),
			Math.max(0, light.r.value),
			Math.max(0, light.r.value),
		),
	)

	const blockers = around(screen, hole ? [hole, ...open] : open)

	return (
		<View style={StyleSheet.absoluteFill} pointerEvents="box-none">
			<View style={StyleSheet.absoluteFill} pointerEvents="none" collapsable={false}>
				<Canvas style={StyleSheet.absoluteFill}>
					<DiffRect outer={outer} inner={inner} color={`rgba(4, 7, 15, ${dim})`} />
				</Canvas>
			</View>

			{blockers.map((b, i) => (
				// the faint backing is what stops gestures from reaching the Studio
				<View
					key={i}
					collapsable={false}
					accessible={false}
					style={[styles.blocker, { left: b.x, top: b.y, width: b.width, height: b.height }]}
					onStartShouldSetResponder={() => true}
					onResponderRelease={onMiss}
				/>
			))}

			{dest && <Destination box={dest} still={still} />}
			{ring && <Ring box={circle} still={still} nudge={nudge} />}
		</View>
	)
}

function Ring({ box, still, nudge }: { box: Box; still: boolean; nudge: number }) {
	const pulse = useSharedValue(0)
	const bump = useSharedValue(0)

	useEffect(() => {
		if (still) {
			pulse.value = 0
			return
		}
		pulse.value = withRepeat(
			withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }),
			-1,
			false,
		)
		return () => cancelAnimation(pulse)
	}, [pulse, still])

	useEffect(() => {
		if (!nudge || still) return
		bump.value = withSequence(
			withTiming(1, { duration: 90 }),
			withSpring(0, { damping: 6, stiffness: 220 }),
		)
	}, [nudge, still, bump])

	// each style reads the box itself: a shared helper would hide those values from
	// Reanimated, and the ring would stay on the last target
	const solid = useAnimatedStyle(() => {
		const spread = 5 + bump.value * 9
		return {
			left: box.x.value - spread,
			top: box.y.value - spread,
			width: box.w.value + spread * 2,
			height: box.h.value + spread * 2,
			borderRadius: box.r.value + spread,
		}
	})
	const wave = useAnimatedStyle(() => {
		const spread = 5 + pulse.value * 20
		return {
			left: box.x.value - spread,
			top: box.y.value - spread,
			width: box.w.value + spread * 2,
			height: box.h.value + spread * 2,
			borderRadius: box.r.value + spread,
			opacity: still ? 0 : 0.85 * (1 - pulse.value),
		}
	})

	return (
		<>
			<Animated.View pointerEvents="none" style={[styles.ring, wave]} />
			<Animated.View pointerEvents="none" style={[styles.ring, styles.ringSolid, solid]} />
		</>
	)
}

/** the dotted frame showing where a dragged part belongs */
function Destination({ box, still }: { box: Rect; still: boolean }) {
	const glow = useSharedValue(1)

	useEffect(() => {
		if (still) return
		glow.value = withRepeat(withTiming(0.4, { duration: 800 }), -1, true)
		return () => cancelAnimation(glow)
	}, [glow, still])

	const style = useAnimatedStyle(() => ({ opacity: glow.value }))

	return (
		<Animated.View
			pointerEvents="none"
			style={[
				styles.dest,
				{ left: box.x, top: box.y, width: box.width, height: box.height },
				style,
			]}
		>
			<Text style={styles.destText}>Drop here</Text>
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	blocker: { position: 'absolute', backgroundColor: 'rgba(0, 0, 0, 0.004)' },
	ring: { position: 'absolute', borderWidth: 2, borderColor: STUDIO.accent },
	ringSolid: { borderWidth: 2.5, boxShadow: '0px 0px 18px rgba(56, 225, 255, 0.55)' },
	dest: {
		position: 'absolute',
		borderWidth: 2,
		borderStyle: 'dashed',
		borderColor: STUDIO.good,
		borderRadius: 12,
		backgroundColor: 'rgba(94, 230, 166, 0.12)',
		alignItems: 'center',
		justifyContent: 'center',
	},
	destText: { color: STUDIO.good, fontSize: 13, fontWeight: '800', letterSpacing: 1 },
})
