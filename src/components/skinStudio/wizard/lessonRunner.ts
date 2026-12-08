/**
 * Runs the lesson: listens to the Studio, keeps the draft on the right stage,
 * remembers how far it got and saves the finished skin.
 */
import { useEffect, useState } from 'react'
import * as Haptics from 'expo-haptics'
import type { CanvasSkin } from '../../../canvas/types'
import { readyRef, useCanvasSkinStore } from '../../../stores/canvasSkinStore'
import {
	RIGHT_BUBBLES,
	useGuideStore,
	type BubbleId,
	type StudioEvent,
} from '../../../stores/guideStore'
import { FRESH_MEMORY, type Memory } from './coach'
import { glide } from './glide'
import { GROUP, LAST_STEP, STEPS, stageAt } from './lesson'

export type Mode = 'loading' | 'doing' | 'settling' | 'cheer' | 'done'

export interface LessonState {
	index: number
	mode: Mode
	memory: Memory
	/** picked up part way through */
	resumed: boolean
	savedId: string | null
	/** false when there was no room to keep the skin */
	kept: boolean
}

const START: LessonState = {
	index: 0,
	mode: 'loading',
	memory: FRESH_MEMORY,
	resumed: false,
	savedId: null,
	kept: true,
}

const CHEER_MS = 1150
const CHEER_STILL_MS = 850
/** quiet time after the last drag or pinch report before the part settles */
const SETTLE_AFTER = 350

type Timer = ReturnType<typeof setTimeout>

const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
const success = () =>
	Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})

/** puts the draft on a stage, keeping track of which saved skin it belongs to */
function rebuild(skin: CanvasSkin) {
	const store = useCanvasSkinStore.getState()
	if (store.draft) store.apply(() => skin)
	else store.open(skin)
}

/** the lesson itself, with no screen of its own */
export function createRunner(target: CanvasSkin, publish: (state: LessonState) => void) {
	let state = START
	let still = false
	let finished = false
	const timers = new Set<Timer>()
	let settleTimer: Timer | null = null
	let restoreTimer: Timer | null = null
	let stopGlide: (() => void) | null = null
	let stopWaiting: (() => void) | null = null

	const set = (patch: Partial<LessonState>) => {
		state = { ...state, ...patch }
		publish(state)
	}
	const remember = (patch: Partial<Memory>) => set({ memory: { ...state.memory, ...patch } })

	const later = (run: () => void, ms: number): Timer => {
		const timer = setTimeout(() => {
			timers.delete(timer)
			run()
		}, ms)
		timers.add(timer)
		return timer
	}
	const cancel = (timer: Timer | null) => {
		if (!timer) return
		clearTimeout(timer)
		timers.delete(timer)
	}
	const dropGestureTimers = () => {
		cancel(settleTimer)
		cancel(restoreTimer)
		settleTimer = null
		restoreTimer = null
	}

	const finish = () => {
		if (state.mode === 'done' || state.mode === 'loading' || state.mode === 'cheer') return
		dropGestureTimers()
		rebuild(stageAt(target, LAST_STEP + 1))
		const id = useCanvasSkinStore.getState().save()
		success()
		set({ mode: 'done', savedId: id ?? readyRef('hifi'), kept: !!id })
	}

	const complete = () => {
		if (state.mode !== 'doing' && state.mode !== 'settling') return
		const next = state.index + 1
		if (next > LAST_STEP) return finish()
		dropGestureTimers()
		set({ mode: 'cheer' })
		success()
		// remembered now, so leaving during the cheer resumes at the next step
		useCanvasSkinStore.getState().setTutorialStep(next)
		// a moment later, after the Studio has made its own change
		later(() => rebuild(stageAt(target, next)), 160)
		later(
			() =>
				set({
					index: next,
					mode: 'doing',
					resumed: false,
					memory: { ...state.memory, picked: false, played: false },
				}),
			still ? CHEER_STILL_MS : CHEER_MS,
		)
	}

	const settle = () => {
		if (state.mode !== 'doing') return
		dropGestureTimers()
		set({ mode: 'settling' })
		stopGlide = glide(stageAt(target, state.index + 1), still, complete)
	}

	const gesture = (event: Extract<StudioEvent, { type: 'moved' | 'resized' }>) => {
		if (state.mode !== 'doing') return
		const { kind } = STEPS[state.index]
		const wanted =
			(kind === 'drag' && event.type === 'moved' && event.group === GROUP.gauges) ||
			(kind === 'pinch' && event.type === 'resized' && event.group === GROUP.volume)
		if (wanted) {
			dropGestureTimers()
			settleTimer = later(settle, SETTLE_AFTER)
		} else if (!settleTimer) {
			// something moved that should not have: put it back
			cancel(restoreTimer)
			const index = state.index
			restoreTimer = later(() => {
				restoreTimer = null
				rebuild(stageAt(target, index))
			}, 600)
		}
	}

	const hear = (event: StudioEvent) => {
		const step = STEPS[state.index]
		const { memory, mode } = state
		switch (event.type) {
			case 'bubble': {
				const panels: Memory['panels'] = { ...memory.panels }
				// one panel at a time
				if (event.open) for (const id of Object.keys(panels) as BubbleId[]) panels[id] = false
				panels[event.id] = event.open
				remember({ panels })
				break
			}
			case 'select':
				if (event.group === step.pick && !memory.picked) {
					tap()
					remember({ picked: true })
				}
				break
			case 'tile':
				if (mode === 'doing' && event.bubble === step.bubble && event.value === step.tile?.value) {
					// nothing more to point at while the Studio makes its change
					set({ mode: 'settling' })
					later(step.kind === 'save' ? finish : complete, 90)
				}
				break
			case 'moved':
			case 'resized':
				gesture(event)
				break
			case 'test': {
				const panels = { ...memory.panels }
				if (event.on) for (const id of RIGHT_BUBBLES) panels[id] = false
				remember({ testing: event.on, panels })
				if (!event.on && step.kind === 'test' && memory.played) complete()
				break
			}
			case 'control':
				if (step.kind === 'test' && event.action === 'play' && mode === 'doing' && !memory.played) {
					tap()
					remember({ played: true })
				}
				break
			case 'saved':
				if (step.kind === 'save' && mode === 'doing') later(finish, 90)
				break
		}
	}

	const open = () => {
		const store = useCanvasSkinStore.getState()
		const index = Math.max(0, Math.min(LAST_STEP, Math.round(store.tutorialStep) || 0))
		useGuideStore.getState().start(hear)
		store.open(stageAt(target, index), null)
		store.setTutorialStep(index)
		set({ ...START, index, mode: 'doing', resumed: index > 0 })
	}

	return {
		setStill(value: boolean) {
			still = value
		},
		begin() {
			finished = false
			state = START
			// a short wait lets the Studio finish its own opening first
			const soon = () => later(open, 60)
			if (useCanvasSkinStore.persist.hasHydrated()) soon()
			else stopWaiting = useCanvasSkinStore.persist.onFinishHydration(soon)
		},
		/** the walkthrough is going away */
		leave() {
			stopWaiting?.()
			stopGlide?.()
			timers.forEach(clearTimeout)
			timers.clear()
			settleTimer = null
			restoreTimer = null
			// leaving from the last celebration still counts as finished
			if (state.mode === 'done' && !finished) useCanvasSkinStore.getState().finishTutorial()
			useGuideStore.getState().stop()
		},
		/** the button on the opening card */
		start() {
			if (state.mode !== 'doing' || state.index !== 0) return
			tap()
			useCanvasSkinStore.getState().setTutorialStep(1)
			rebuild(stageAt(target, 1))
			set({ index: 1 })
		},
		doItForMe() {
			if (state.mode !== 'doing') return
			const { kind } = STEPS[state.index]
			if (kind === 'drag' || kind === 'pinch') settle()
			else if (kind === 'save') finish()
			// while testing, first move on to the way out
			else if (kind === 'test' && state.memory.testing && !state.memory.played)
				remember({ played: true })
			else complete()
		},
		close(onFinished: (savedId: string) => void) {
			const { savedId } = state
			if (!savedId || finished) return
			finished = true
			useCanvasSkinStore.getState().finishTutorial()
			onFinished(savedId)
		},
	}
}

export function useLesson(target: CanvasSkin, still: boolean) {
	const [state, setState] = useState(START)
	const [runner] = useState(() => createRunner(target, setState))

	useEffect(() => {
		runner.setStill(still)
	}, [runner, still])

	useEffect(() => {
		runner.begin()
		return () => runner.leave()
	}, [runner])

	return { state, runner }
}
