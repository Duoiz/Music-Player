/** The pulsing frame around the picked part. It follows a drag on the UI thread. */
import React, { useEffect, useMemo } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
	Easing,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withRepeat,
	withTiming,
	type SharedValue,
} from 'react-native-reanimated'
import { designTransform, type DesignTransform, type LayerAdjust } from '../../../canvas/contract'
import { layerBoxes, type Box } from '../../../canvas/hit'
import { STUDIO } from '../../studio/controls'
import type { Metrics } from '../metrics'
import { areaOf, type Picked } from '../selection'

/** more copies than this are framed as one */
const MOST_FRAMES = 8
const PAD = 4

interface Frame extends Box {
	id: string
}

function framesFor(picked: Picked): Frame[] {
	const id = picked.anchor.id
	if (!picked.whole) {
		const boxes = layerBoxes(picked.anchor)
		if (boxes.length <= MOST_FRAMES) return boxes.map((b) => ({ ...b, id }))
	}
	const area = areaOf(picked.layers)
	// one frame for them all, following any piece that moves
	const mover = picked.layers.find((l) => !l.lock)?.id ?? id
	return area ? [{ ...area, r: 0, id: mover }] : []
}

function Ring({
	frame,
	t,
	line,
	pulse,
	adjust,
}: {
	frame: Frame
	t: DesignTransform
	line: number
	pulse: SharedValue<number>
	adjust: SharedValue<LayerAdjust>
}) {
	const width = frame.w * t.scale + PAD * 2
	const height = frame.h * t.scale + PAD * 2

	const style = useAnimatedStyle(() => {
		const a = adjust.value
		const moving = a.ids.indexOf(frame.id) >= 0
		const turn = moving ? (a.rotate * Math.PI) / 180 : 0
		const grow = moving ? a.scale : 1
		const px = moving ? frame.x - a.cx : 0
		const py = moving ? frame.y - a.cy : 0
		const x = moving ? a.cx + (px * Math.cos(turn) - py * Math.sin(turn)) * grow + a.dx : frame.x
		const y = moving ? a.cy + (px * Math.sin(turn) + py * Math.cos(turn)) * grow + a.dy : frame.y
		return {
			opacity: 0.6 + pulse.value * 0.4,
			transform: [
				{ translateX: (x - frame.x) * t.scale },
				{ translateY: (y - frame.y) * t.scale },
				{ rotate: `${frame.r + (moving ? a.rotate : 0)}deg` },
				{ scale: grow * (1 + pulse.value * 0.025) },
			],
		}
	})

	return (
		<Animated.View
			style={[
				styles.ring,
				{
					left: t.offsetX + frame.x * t.scale - width / 2,
					top: t.offsetY + frame.y * t.scale - height / 2,
					width,
					height,
					borderWidth: line,
					borderRadius: Math.min(14, height / 3),
				},
				style,
			]}
		/>
	)
}

export function Outline({
	picked,
	m,
	zoom,
	adjust,
}: {
	picked: Picked
	m: Metrics
	/** the canvas scale, so the line keeps its thickness */
	zoom: number
	adjust: SharedValue<LayerAdjust>
}) {
	const t = useMemo(() => designTransform(m.width, m.height), [m])
	const frames = useMemo(() => framesFor(picked), [picked])
	const still = useReducedMotion()
	const pulse = useSharedValue(1)

	useEffect(() => {
		if (still) return
		pulse.value = 0
		pulse.value = withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true)
	}, [pulse, still, picked.anchor.id, picked.whole])

	return (
		<Animated.View style={StyleSheet.absoluteFill} pointerEvents="none">
			{frames.map((frame, i) => (
				<Ring
					key={`${frame.id}-${i}`}
					frame={frame}
					t={t}
					line={2 / Math.max(0.3, zoom)}
					pulse={pulse}
					adjust={adjust}
				/>
			))}
		</Animated.View>
	)
}

const styles = StyleSheet.create({
	ring: {
		position: 'absolute',
		borderColor: STUDIO.accent,
		boxShadow: '0px 0px 8px 1px rgba(0, 0, 0, 0.55)',
	},
})
