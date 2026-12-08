/** The skin, filling the screen as the player shows it, and everything done to it by touch. */
import React, { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { SkinCanvas } from '../../../canvas/SkinCanvas'
import type { CanvasSkin } from '../../../canvas/types'
import { usePlayerStore } from '../../../stores/playerStore'
import { STUDIO } from '../../studio/controls'
import type { Metrics } from '../metrics'
import { describe } from '../selection'
import { useStudioUi } from '../ui'
import { Outline } from './Outline'
import { useEditGestures } from './useEditGestures'
import { useGuideBoxes } from './useGuideBoxes'
import { useTestGestures } from './useTestGestures'
import { useCanvasView } from './view'

function Ripple({ at }: { at: SharedValue<{ x: number; y: number; grow: number }> }) {
	const style = useAnimatedStyle(() => ({
		opacity: 1 - at.value.grow,
		transform: [
			{ translateX: at.value.x - 30 },
			{ translateY: at.value.y - 30 },
			{ scale: 0.3 + at.value.grow * 1.4 },
		],
	}))
	return <Animated.View pointerEvents="none" style={[styles.ripple, style]} />
}

export function Stage({
	skin,
	m,
	origin,
	active,
}: {
	skin: CanvasSkin
	m: Metrics
	origin: { x: number; y: number }
	/** false while another screen covers the Studio */
	active: boolean
}) {
	const test = useStudioUi((s) => s.test)
	const selection = useStudioUi((s) => s.selection)
	const hasSong = usePlayerStore((s) => !!s.currentTrack)

	const view = useCanvasView(m)
	const edit = useEditGestures(m, view)
	const trial = useTestGestures(view)
	useGuideBoxes(skin, m, view.goal, origin)

	const picked = useMemo(() => describe(skin, selection), [skin, selection])

	return (
		<View style={StyleSheet.absoluteFill}>
			<Animated.View style={[styles.canvas, { width: m.width, height: m.height }, view.style]}>
				<SkinCanvas
					skin={skin}
					width={m.width}
					height={m.height}
					source={hasSong ? 'live' : 'demo'}
					active={active}
					editing
					adjust={edit.adjust}
				/>
				{!test && picked && <Outline picked={picked} m={m} zoom={view.goal.s} adjust={edit.adjust} />}
			</Animated.View>
			{/* a fresh detector for each mode; the canvas underneath stays as it is */}
			<GestureDetector key={test ? 'test' : 'edit'} gesture={test ? trial.gesture : edit.gesture}>
				<View
					style={StyleSheet.absoluteFill}
					collapsable={false}
					accessible
					accessibilityLabel={
						test
							? `${skin.name}, test drive. Touch its buttons to use the player.`
							: `${skin.name}. Tap a part to pick it. The layers button lists every part.`
					}
				/>
			</GestureDetector>
			{test && <Ripple at={trial.ripple} />}
		</View>
	)
}

const styles = StyleSheet.create({
	canvas: { position: 'absolute', left: 0, top: 0 },
	ripple: {
		position: 'absolute',
		left: 0,
		top: 0,
		width: 60,
		height: 60,
		borderRadius: 30,
		borderWidth: 3,
		borderColor: STUDIO.accent,
	},
})
