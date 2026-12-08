/**
 * Handling parts with the fingers: tap to pick, drag to move, pinch to resize,
 * two fingers to turn. The skin is only changed when the fingers lift; until
 * then the canvas shows the change through `adjust`, on the UI thread.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Gesture } from 'react-native-gesture-handler'
import { runOnJS, useAnimatedReaction, useSharedValue } from 'react-native-reanimated'
import { NO_ADJUST, designTransform, type LayerAdjust } from '../../../canvas/contract'
import { transformLayers } from '../../../canvas/edit'
import { hitTest } from '../../../canvas/hit'
import { CANVAS } from '../../../canvas/types'
import { useCanvasSkinStore } from '../../../stores/canvasSkinStore'
import { change, draftNow, shownPlaying } from '../actions'
import { buzz } from '../feel'
import { emit, guideAllows, partAllowed } from '../guide'
import type { Metrics } from '../metrics'
import { areaOf, describe, groupPick, pickAt } from '../selection'
import { useStudioUi, type Selection } from '../ui'
import type { CanvasView } from './view'

interface Move {
	dx: number
	dy: number
	scale: number
	rotate: number
}

interface Target {
	ids: string[]
	cx: number
	cy: number
}

interface Held extends Target {
	group: string
	name: string
}

const STILL: Move = { dx: 0, dy: 0, scale: 1, rotate: 0 }
const NOTHING: Target = { ids: [], cx: 0, cy: 0 }
/** two fingers wobble; a turn only starts past this many degrees */
const TURN_SLACK = 8

/** keeps the middle of a moved part on the canvas, so it can't be lost */
function keepOnCanvas(move: Move, cx: number, cy: number): Move {
	'worklet'
	return {
		scale: move.scale,
		rotate: move.rotate,
		dx: Math.max(Math.min(0, -cx), Math.min(Math.max(0, CANVAS.width - cx), move.dx)),
		dy: Math.max(Math.min(0, -cy), Math.min(Math.max(0, CANVAS.height - cy), move.dy)),
	}
}

export function useEditGestures(m: Metrics, view: CanvasView) {
	const adjust = useSharedValue<LayerAdjust>(NO_ADJUST)
	const target = useSharedValue<Target>(NOTHING)
	const move = useSharedValue<Move>(STILL)
	/** pan, pinch and turn that are running now */
	const running = useSharedValue(0)
	/** where a pinch or turn picked up from, when one restarts mid-gesture */
	const base = useSharedValue({ scale: 1, rotate: 0 })

	const held = useRef<Held | null>(null)
	const settling = useRef(false)
	const draft = useCanvasSkinStore((s) => s.draft)

	// the preview stays up until the canvas has the committed skin
	useEffect(() => {
		if (!settling.current) return
		settling.current = false
		adjust.value = NO_ADJUST
	}, [draft, adjust])

	useAnimatedReaction(
		() => ({ to: target.value, by: move.value }),
		({ to, by }) => {
			if (!to.ids.length) return
			const kept = keepOnCanvas(by, to.cx, to.cy)
			adjust.value = { ids: to.ids, ...kept, cx: to.cx, cy: to.cy }
		}
	)

	// switching to test drive and back drops any gesture that was cut off
	const test = useStudioUi((s) => s.test)
	useEffect(() => {
		held.current = null
		running.value = 0
		target.value = NOTHING
		adjust.value = NO_ADJUST
	}, [test, running, target, adjust])

	const { toDesign } = view
	const unit = useMemo(() => designTransform(m.width, m.height).scale, [m])

	/** decides what the fingers are holding; called as each gesture starts */
	const grab = useCallback(
		(x: number, y: number, drag: boolean) => {
			if (held.current) return
			const skin = draftNow()
			if (!skin) return
			const ui = useStudioUi.getState()
			const point = toDesign(x, y)
			const hit = hitTest(skin, point.x, point.y, { playing: shownPlaying() })
			const now = describe(skin, ui.selection)
			const area = now ? areaOf(now.layers) : null
			const onPick =
				!!area && Math.abs(point.x - area.x) <= area.w / 2 + 10 && Math.abs(point.y - area.y) <= area.h / 2 + 10

			/** true when there is a part to handle and the walkthrough lets it be */
			const usable = (choice: Selection | null) => {
				const part = describe(skin, choice)
				return !!part && partAllowed(part.group, part.name)
			}
			const under = !hit
				? null
				: now?.ids.includes(hit.layer.id)
					? ui.selection
					: groupPick(skin, hit.layer.id)
			// one finger takes what it lands on; two work on the pick, wherever they are.
			// Each falls back on the other when its first choice is missing or off limits,
			// and a drag on empty space away from the pick moves nothing.
			const choices = drag ? [under, onPick ? ui.selection : null] : [ui.selection, under]
			const selection = choices.find(usable) ?? null

			const picked = describe(skin, selection)
			if (!picked) return
			const loose = picked.layers.filter((l) => !l.lock)
			const bounds = areaOf(loose)
			if (!bounds) {
				ui.say(`${picked.label} is locked. Unlock it under Layers.`)
				buzz.no()
				return
			}
			if (selection !== ui.selection) {
				ui.select(selection, { still: true })
				emit({ type: 'select', group: picked.group, name: picked.name })
			}
			buzz.grab()
			const next = { ids: loose.map((l) => l.id), cx: bounds.x, cy: bounds.y }
			held.current = { ...next, group: picked.group, name: picked.name }
			target.value = next
		},
		[toDesign, target]
	)

	const commit = useCallback(
		(final: Move) => {
			const part = held.current
			held.current = null
			target.value = NOTHING
			const by = part ? keepOnCanvas(final, part.cx, part.cy) : STILL
			const moved = Math.abs(by.dx) > 0.5 || Math.abs(by.dy) > 0.5 || Math.abs(by.rotate) > 0.5
			const sized = Math.abs(by.scale - 1) > 0.01
			if (!part || (!moved && !sized)) {
				adjust.value = NO_ADJUST
				return
			}
			settling.current = true
			change((skin) => transformLayers(skin, part.ids, { ...by, cx: part.cx, cy: part.cy }))
			buzz.pop()

			const after = draftNow()
			const only = part.ids.length === 1 ? after?.layers.find((l) => l.id === part.ids[0]) : null
			const { group, name } = part
			if (moved)
				emit({
					type: 'moved',
					group,
					name,
					x: only?.x ?? part.cx + by.dx,
					y: only?.y ?? part.cy + by.dy,
				})
			if (sized) emit({ type: 'resized', group, name, scale: by.scale })
		},
		[adjust, target]
	)

	const tap = useCallback(
		(x: number, y: number) => {
			const skin = draftNow()
			if (!skin) return
			const ui = useStudioUi.getState()
			const point = toDesign(x, y)
			const hit = hitTest(skin, point.x, point.y, { playing: shownPlaying() })
			if (hit) {
				const selection = pickAt(skin, hit.layer.id, ui.selection)
				const picked = describe(skin, selection)
				if (!picked || !partAllowed(picked.group, picked.name)) return
				buzz.tick()
				ui.select(selection)
				emit({ type: 'select', group: picked.group, name: picked.name })
				if (picked.whole) ui.say(`${picked.label} · tap again for one piece`)
				else ui.say(picked.label)
				return
			}
			if (!guideAllows('canvas')) return
			// the first tap on empty space lets go, the next one closes the panel
			if (describe(skin, ui.selection)) {
				buzz.tick()
				ui.select(null)
				if (ui.panel === 'paint') ui.say('Painting the background')
			} else ui.openPanel(null)
		},
		[toDesign]
	)

	const gesture = useMemo(() => {
		const start = () => {
			'worklet'
			if (running.value === 0) move.value = STILL
			running.value += 1
		}
		const end = () => {
			'worklet'
			running.value = Math.max(0, running.value - 1)
			if (running.value === 0) runOnJS(commit)(move.value)
		}

		const pan = Gesture.Pan()
			.minDistance(8)
			.onStart((e) => {
				start()
				runOnJS(grab)(e.x - e.translationX, e.y - e.translationY, e.numberOfPointers < 2)
			})
			.onUpdate((e) => {
				const per = unit * view.s.value
				move.value = {
					scale: move.value.scale,
					rotate: move.value.rotate,
					dx: e.translationX / per,
					dy: e.translationY / per,
				}
			})
			.onEnd(end)

		const pinch = Gesture.Pinch()
			.onStart((e) => {
				start()
				base.value = { scale: move.value.scale, rotate: base.value.rotate }
				runOnJS(grab)(e.focalX, e.focalY, false)
			})
			.onUpdate((e) => {
				move.value = {
					dx: move.value.dx,
					dy: move.value.dy,
					rotate: move.value.rotate,
					scale: Math.max(0.2, Math.min(5, base.value.scale * e.scale)),
				}
			})
			.onEnd(end)

		const turn = Gesture.Rotation()
			.onStart((e) => {
				start()
				base.value = { scale: base.value.scale, rotate: move.value.rotate }
				runOnJS(grab)(e.anchorX, e.anchorY, false)
			})
			.onUpdate((e) => {
				const degrees = (e.rotation * 180) / Math.PI
				const past = Math.sign(degrees) * Math.max(0, Math.abs(degrees) - TURN_SLACK)
				move.value = {
					dx: move.value.dx,
					dy: move.value.dy,
					scale: move.value.scale,
					rotate: base.value.rotate + past,
				}
			})
			.onEnd(end)

		const press = Gesture.Tap()
			.maxDistance(10)
			.onEnd((e, success) => {
				if (success) runOnJS(tap)(e.x, e.y)
			})

		return Gesture.Race(press, Gesture.Simultaneous(pan, pinch, turn))
	}, [grab, commit, tap, unit, view.s, running, move, base])

	return { gesture, adjust }
}
