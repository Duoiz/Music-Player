/**
 * The now playing screen when a layered skin is worn: the skin fills the screen,
 * its buttons and sliders drive the player, and each has a label for screen readers.
 */
import React, { useCallback, useMemo, useRef } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { StatusBar } from 'expo-status-bar'
import { SkinCanvas } from '../../canvas/SkinCanvas'
import { designTransform, toDesign } from '../../canvas/contract'
import { controlValue, hitTest, layerBoxes, type Hit } from '../../canvas/hit'
import { ACTIONS, CANVAS, type ActionName, type CanvasSkin } from '../../canvas/types'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { usePlayerStore } from '../../stores/playerStore'
import { PlaybackNotice } from '../PlaybackNotice'
import { luminance } from '../../utils/color'
import { isKnob, runControl, turnedValue } from './controls'

const SLIDERS: ActionName[] = ['seek', 'volume']
/** how often a dragged volume is passed on, in ms */
const VOLUME_EVERY = 60

const labelOf = (action: ActionName) => ACTIONS.find(([value]) => value === action)?.[1] ?? action

export function CanvasPlayer({
	skin,
	onClose,
	onEdit,
}: {
	skin: CanvasSkin
	onClose: () => void
	onEdit: () => void
}) {
	const { width, height } = useWindowDimensions()
	const insets = useSafeAreaInsets()
	const haptic = useHapticFeedback()
	const transform = useMemo(() => designTransform(width, height), [width, height])

	/** the slider under the finger, the value it was last dragged to and, for a knob, where it began */
	const held = useRef<{ hit: Hit; value: number; sentAt: number; from: number | null } | null>(null)

	const hitAt = useCallback(
		(x: number, y: number) => {
			const point = toDesign(transform, x, y)
			return { point, hit: hitTest(skin, point.x, point.y, { actionsOnly: true }) }
		},
		[skin, transform]
	)

	const gesture = useMemo(() => {
		/** where the finger is along a held slider, even once it has left it */
		const valueAt = (hit: Hit, x: number, y: number) => {
			const point = toDesign(transform, x, y)
			return controlValue(hit, point.x, point.y)
		}
		// callbacks touch React state and the player, so they run on the JS thread
		const drag = Gesture.Pan()
			.runOnJS(true)
			.minDistance(4)
			.onBegin((e) => {
				const { hit } = hitAt(e.x, e.y)
				if (!hit || !SLIDERS.includes(hit.layer.action)) {
					held.current = null
					return
				}
				const from = isKnob(skin, hit) ? usePlayerStore.getState().volume : null
				held.current = { hit, value: from ?? valueAt(hit, e.x, e.y), sentAt: 0, from }
			})
			.onUpdate((e) => {
				const slider = held.current
				if (!slider) return
				slider.value =
					slider.from === null
						? valueAt(slider.hit, e.x, e.y)
						: turnedValue(slider.from, e.translationX / transform.scale, e.translationY / transform.scale)
				// seeking waits for the finger to lift; volume follows it
				if (slider.hit.layer.action === 'volume' && Date.now() - slider.sentAt > VOLUME_EVERY) {
					slider.sentAt = Date.now()
					runControl('volume', slider.value, onClose)
				}
			})
			.onEnd(() => {
				const slider = held.current
				if (slider) runControl(slider.hit.layer.action, slider.value, onClose)
			})
			.onFinalize(() => {
				held.current = null
			})
		const tap = Gesture.Tap()
			.runOnJS(true)
			.maxDuration(600)
			.onEnd((e, success) => {
				if (!success) return
				const { hit } = hitAt(e.x, e.y)
				if (!hit) return
				// a tap must not make a knob jump
				if (isKnob(skin, hit)) return
				const action = hit.layer.action
				if (!SLIDERS.includes(action)) haptic.light()
				runControl(action, controlValue(hit), onClose)
			})
		return Gesture.Race(drag, tap)
	}, [skin, hitAt, transform, onClose, haptic])

	/** one invisible, labelled target per button so a screen reader can find them */
	const spoken = useMemo(() => {
		const seen = new Map<ActionName, { x: number; y: number; w: number; h: number }>()
		for (const layer of skin.layers) {
			const action = layer.action
			if (!action || layer.hide) continue
			for (const box of layerBoxes(layer)) {
				const known = seen.get(action)
				// the largest part that does the job stands for it
				if (!known || box.w * box.h > known.w * known.h) seen.set(action, box)
			}
		}
		return [...seen.entries()]
	}, [skin])

	const canClose = spoken.some(([action]) => action === 'themes')

	/** a screen reader moves a slider a tenth at a time */
	const step = (action: ActionName, by: number) => {
		const { volume, position, duration } = usePlayerStore.getState()
		const now = action === 'volume' ? volume : duration > 0 ? position / duration : 0
		runControl(action, now + by, onClose)
	}

	return (
		<View style={styles.screen}>
			{/* the clock and battery must show against the skin */}
			<StatusBar style={luminance(skin.bg.c1 ?? '#05070c') > 0.4 ? 'dark' : 'light'} />
			<GestureDetector gesture={gesture}>
				<View style={StyleSheet.absoluteFill} collapsable={false}>
					<SkinCanvas skin={skin} width={width} height={height} source="live" />
					{spoken.map(([action, box]) => {
						const w = Math.min(box.w, CANVAS.width) * transform.scale
						const h = Math.min(box.h, CANVAS.height) * transform.scale
						return (
							<View
								key={action}
								accessible
								accessibilityRole={SLIDERS.includes(action) ? 'adjustable' : 'button'}
								accessibilityLabel={labelOf(action)}
								accessibilityActions={
									SLIDERS.includes(action) ? [{ name: 'increment' }, { name: 'decrement' }] : undefined
								}
								onAccessibilityAction={(e) => step(action, e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)}
								onAccessibilityTap={SLIDERS.includes(action) ? undefined : () => runControl(action, 0, onClose)}
								pointerEvents="none"
								style={{
									position: 'absolute',
									left: transform.offsetX + box.x * transform.scale - w / 2,
									top: transform.offsetY + box.y * transform.scale - h / 2,
									width: w,
									height: h,
								}}
							/>
						)
					})}
				</View>
			</GestureDetector>

			<View style={[styles.corner, { top: insets.top + 8 }]}>
				<Pressable onPress={onEdit} style={styles.bubble} accessibilityRole="button" accessibilityLabel="Edit this skin">
					<Ionicons name="color-wand" size={18} color="#ffffff" />
				</Pressable>
				{!canClose && (
					<Pressable
						onPress={onClose}
						style={styles.bubble}
						accessibilityRole="button"
						accessibilityLabel="Close player"
					>
						<Ionicons name="chevron-down" size={20} color="#ffffff" />
					</Pressable>
				)}
			</View>
			<PlaybackNotice />
		</View>
	)
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: '#05070c' },
	corner: { position: 'absolute', right: 10, gap: 8 },
	bubble: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(8,12,22,0.55)',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.22)',
	},
})
