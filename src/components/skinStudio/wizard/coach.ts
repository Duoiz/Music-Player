/**
 * Decides what to point at right now. Pure: the same step, memory and screen
 * boxes always give the same answer, so the pointer follows whatever the Studio
 * is showing instead of assuming each tap went as planned.
 */
import { CANVAS, type CanvasSkin } from '../../../canvas/types'
import type { BubbleId } from '../../../stores/guideStore'
import { biggestShape, focusOf, type Phase, type Step } from './lesson'
import { centreOf, clip, designBox, grow, holds, onCanvas, pad, type Rect } from './places'

/** what the Studio has reported since the lesson started */
export interface Memory {
	/** the step's part has been picked on the canvas */
	picked: boolean
	/** play was pressed while testing */
	played: boolean
	testing: boolean
	/** which bubble panels are open, as far as the Studio has said */
	panels: Partial<Record<BubbleId, boolean>>
}

export const FRESH_MEMORY: Memory = { picked: false, played: false, testing: false, panels: {} }

export interface Coach {
	phase: Phase
	say: string
	gesture: 'none' | 'tap' | 'drag' | 'pinch'
	/** what the ring and the hand point at */
	spot: Rect | null
	/** the only part of the screen that takes touches */
	hole: Rect | null
	/** where a dragged part should end up */
	dest: Rect | null
	/** where the dragging finger takes hold, when that is not the middle of the spot */
	grip: { x: number; y: number } | null
	round: boolean
	/** how dark the rest of the screen gets */
	dim: number
	/** guide ids the Studio may act on */
	allowed: string[]
}

/** leaving is always possible */
export const ALWAYS_ALLOWED = ['bubble:close']

export const IDLE_COACH: Coach = {
	phase: 'wait',
	say: '',
	gesture: 'none',
	spot: null,
	hole: null,
	dest: null,
	grip: null,
	round: false,
	dim: 0.55,
	allowed: ALWAYS_ALLOWED,
}

/** the box of a registered target, if it is on screen */
export type Find = (id: string) => Rect | null

export function coachFor({
	step,
	stage,
	next,
	memory,
	find,
	screen,
}: {
	step: Step
	/** the skin on screen, and the one this step leads to */
	stage: CanvasSkin
	next: CanvasSkin
	memory: Memory
	find: Find
	screen: Rect
}): Coach {
	const make = (phase: Phase, rest: Partial<Coach>, ids: string[] = []): Coach => ({
		...IDLE_COACH,
		phase,
		say: step.say[phase] ?? '',
		...rest,
		allowed: [...ALWAYS_ALLOWED, ...ids],
	})
	const tapOn = (phase: Phase, id: string, ids: string[], rest: Partial<Coach> = {}): Coach => {
		const spot = find(id)
		const round = id.startsWith('bubble:')
		return make(
			phase,
			{ spot, hole: spot && pad(spot, 6), gesture: 'tap', round, dim: 0.72, ...rest },
			ids,
		)
	}

	if (step.kind === 'start') return make('intro', { dim: 0.82 })
	// building is impossible in test mode, so any other step leaves it first
	if (memory.testing && step.kind !== 'test')
		return tapOn('exit', 'bubble:test', ['bubble:test'], {
			say: 'Tap the Test bubble to go back to building.',
		})

	const shown = find('canvas')
	// places can only be worked out while the whole design surface is in view
	const canvas =
		shown && Math.abs(shown.width / shown.height - CANVAS.width / CANVAS.height) < 0.02
			? shown
			: null
	const focus = focusOf(step, stage)
	const names = [
		...new Set(stage.layers.filter((l) => l.group === step.pick).map((l) => l.name ?? '')),
	]
	// only these parts may be handled: allowing 'canvas' would let any part be dragged away
	const partIds = step.pick ? [`part:${step.pick}`, ...names.map((n) => `part:${n}`)] : []

	/** where the step's part is: worked out from the canvas, checked against what the Studio registered */
	const partSpot = (): Rect | null => {
		const box = designBox(focus)
		const worked = canvas && box ? onCanvas(box, canvas) : null
		const registered = partIds.map(find).find(Boolean) ?? null
		if (worked && (!registered || holds(pad(registered, 12), centreOf(worked)))) return worked
		return registered
	}

	/** an open panel would cover the canvas, so it is closed first */
	const closing = (): Coach | null => {
		const open = (Object.keys(memory.panels) as BubbleId[]).find(
			(id) => id !== 'test' && memory.panels[id],
		)
		if (!open || !find(`bubble:${open}`)) return null
		return tapOn('close', `bubble:${open}`, [`bubble:${open}`], {
			say: 'Tap this bubble to close its panel.',
		})
	}

	if (step.kind === 'drag') {
		const shut = closing()
		if (shut) return shut
		const spot = partSpot()
		const end = designBox(focusOf(step, next))
		const dest = canvas && end ? onCanvas(end, canvas) : null
		// the middle of the group may be a gap, so the finger starts on its biggest piece
		const handle = biggestShape(focus)
		const held = canvas && handle ? designBox([{ ...handle, repeat: '' }]) : null
		const grip = held && canvas ? centreOf(onCanvas(held, canvas)) : null
		return make(
			'drag',
			{ spot, hole: spot && pad(spot, 8), dest, grip, gesture: 'drag', dim: 0.45 },
			partIds,
		)
	}

	if (step.kind === 'pinch') {
		const shut = closing()
		if (shut) return shut
		const spot = partSpot()
		// two fingers need room, and both have to land on the canvas
		const room = spot && clip(grow(pad(spot, 16), 250, 250), shown ?? screen)
		const phase = memory.picked ? 'pinch' : 'pick'
		return make(
			phase,
			{ spot, hole: room, gesture: memory.picked ? 'pinch' : 'tap', dim: 0.55 },
			partIds,
		)
	}

	if (step.kind === 'test') {
		if (memory.played) return tapOn('exit', 'bubble:test', ['bubble:test'], { dim: 0.55 })
		if (!memory.testing) return tapOn('enter', 'bubble:test', ['bubble:test'])
		const spot = partSpot() ?? shown
		const bank = find(`part:${step.pick}`)
		const hole = spot && bank && holds(bank, centreOf(spot)) ? bank : spot
		return make('play', { spot, hole: hole && pad(hole, 8), gesture: 'tap', dim: 0.4 }, partIds)
	}

	// the steps that go through a bubble to a tile
	const bubble = `bubble:${step.bubble}`
	const tile = `tile:${step.bubble}:${step.tile?.value}`
	const open = step.bubble ? memory.panels[step.bubble] : undefined

	if (open !== false && find(tile)) return tapOn('tile', tile, [tile, bubble])
	// the panel is on its way in
	if (open) return make('tile', { hole: find(bubble), dim: 0.72 }, [tile, bubble])

	if (step.pick && !memory.picked) {
		const shut = closing()
		if (shut) return shut
		const spot = partSpot()
		return make('pick', { spot, hole: spot && pad(spot, 6), gesture: 'tap', dim: 0.62 }, partIds)
	}

	return tapOn('open', bubble, [bubble, ...partIds])
}
