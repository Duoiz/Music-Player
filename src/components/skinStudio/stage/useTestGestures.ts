/** Test drive: the skin's buttons and sliders work the real player. */
import { useCallback, useMemo, useRef } from 'react'
import { Gesture } from 'react-native-gesture-handler'
import { useSharedValue, withTiming } from 'react-native-reanimated'
import { controlValue, hitTest, type Hit } from '../../../canvas/hit'
import type { ActionName } from '../../../canvas/types'
import { usePlayerStore } from '../../../stores/playerStore'
import { isKnob, runControl, turnedValue } from '../../canvasPlayer/controls'
import { draftNow, shownPlaying } from '../actions'
import { buzz } from '../feel'
import { emit, partAllowed } from '../guide'
import { useStudioUi } from '../ui'
import type { CanvasView } from './view'

const SLIDERS: ActionName[] = ['seek', 'volume']
/** how often a dragged slider is passed on, in ms */
const EVERY = { seek: 160, volume: 60 }
const NEEDS_SONG: ActionName[] = ['play', 'next', 'prev', 'seek']

export function useTestGestures(view: CanvasView) {
	/** the slider under the finger; a knob also remembers where it and the finger began */
	const held = useRef<{
		hit: Hit
		value: number
		sentAt: number
		from: { volume: number; x: number; y: number } | null
	} | null>(null)
	/** a ring that grows where the skin was touched */
	const ripple = useSharedValue({ x: 0, y: 0, grow: 1 })
	const { toDesign } = view

	const hitAt = useCallback(
		(x: number, y: number) => {
			const skin = draftNow()
			if (!skin) return null
			const point = toDesign(x, y)
			const hit = hitTest(skin, point.x, point.y, { actionsOnly: true, playing: shownPlaying() })
			return hit && partAllowed(hit.layer.group, hit.layer.name) ? hit : null
		},
		[toDesign]
	)

	/** where the finger is along a held slider, even once it has left it */
	const valueAt = useCallback(
		(hit: Hit, x: number, y: number) => {
			const point = toDesign(x, y)
			return controlValue(hit, point.x, point.y)
		},
		[toDesign]
	)

	const send = useCallback((action: ActionName, value: number) => {
		const { say } = useStudioUi.getState()
		runControl(action, value, () => say('In the player, this closes the screen.'))
	}, [])

	/** a finished use of a control */
	const used = useCallback((action: ActionName) => {
		if (NEEDS_SONG.includes(action) && !usePlayerStore.getState().currentTrack)
			useStudioUi.getState().say('Play a song first to hear this one.')
		emit({ type: 'control', action })
	}, [])

	const touch = useCallback(
		(x: number, y: number) => {
			ripple.value = { x, y, grow: 0 }
			ripple.value = withTiming({ x, y, grow: 1 }, { duration: 420 })
		},
		[ripple]
	)

	const gesture = useMemo(() => {
		const drag = Gesture.Pan()
			.runOnJS(true)
			.minDistance(4)
			.onBegin((e) => {
				const hit = hitAt(e.x, e.y)
				const skin = draftNow()
				if (!hit || !skin || !SLIDERS.includes(hit.layer.action)) {
					held.current = null
					return
				}
				const volume = usePlayerStore.getState().volume
				const from = isKnob(skin, hit) ? { volume, ...toDesign(e.x, e.y) } : null
				held.current = { hit, value: from ? volume : valueAt(hit, e.x, e.y), sentAt: 0, from }
			})
			.onStart((e) => {
				if (held.current) touch(e.x, e.y)
			})
			.onUpdate((e) => {
				const slider = held.current
				if (!slider) return
				if (slider.from) {
					const at = toDesign(e.x, e.y)
					slider.value = turnedValue(slider.from.volume, at.x - slider.from.x, at.y - slider.from.y)
				} else slider.value = valueAt(slider.hit, e.x, e.y)
				const action = slider.hit.layer.action as 'seek' | 'volume'
				if (Date.now() - slider.sentAt < EVERY[action]) return
				slider.sentAt = Date.now()
				send(action, slider.value)
			})
			.onEnd(() => {
				const slider = held.current
				if (!slider) return
				send(slider.hit.layer.action, slider.value)
				buzz.tick()
				used(slider.hit.layer.action)
			})
			.onFinalize(() => {
				held.current = null
			})
		const press = Gesture.Tap()
			.runOnJS(true)
			.maxDuration(600)
			.onEnd((e, success) => {
				if (!success) return
				const hit = hitAt(e.x, e.y)
				if (!hit) return
				touch(e.x, e.y)
				buzz.pop()
				// a tap must not make a knob jump
				const skin = draftNow()
				if (!skin || !isKnob(skin, hit)) send(hit.layer.action, controlValue(hit))
				used(hit.layer.action)
			})
		return Gesture.Race(drag, press)
	}, [toDesign, hitAt, valueAt, send, used, touch])

	return { gesture, ripple }
}
