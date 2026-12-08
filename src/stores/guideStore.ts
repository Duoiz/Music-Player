/**
 * The contract between the Studio and the walkthrough that leads it.
 *
 * The Studio (a) wraps everything that can be pointed at in <GuideTarget id>,
 * (b) asks `guideAllows(id)` before acting on a touch, (c) shows the tiles in
 * `offer` when their bubble is open, and (d) reports what happened with `emit`.
 * The walkthrough sets the rules and listens. Outside a walkthrough everything
 * is allowed and emit does nothing anyone needs to care about.
 *
 * Target ids:
 *   bubble:<BubbleId>        a side bubble
 *   tile:<BubbleId>:<value>  a tile inside that bubble's panel
 *   canvas                   the skin itself
 *   part:<group or layer name>  a part on the canvas (the Studio registers its box)
 */
import { create } from 'zustand'
import type { CanvasLayer } from '../canvas/types'

export const LEFT_BUBBLES = ['close', 'undo', 'redo', 'test', 'save'] as const
export const RIGHT_BUBBLES = ['ready', 'add', 'paint', 'shape', 'motion', 'layers'] as const
export type BubbleId = (typeof LEFT_BUBBLES)[number] | (typeof RIGHT_BUBBLES)[number]

export interface GuideRect {
	/** window coordinates */
	x: number
	y: number
	width: number
	height: number
}

/** a tile only the walkthrough offers, shown at the top of a bubble's panel */
export interface OfferedTile {
	/** its target id is tile:<bubble>:<value> */
	value: string
	label: string
	/** added on top of the draft when chosen */
	add?: Partial<CanvasLayer>[]
	/** applied to every layer named in `to` when chosen */
	patch?: { to: string[]; change: Partial<CanvasLayer> }
}

export type StudioEvent =
	| { type: 'bubble'; id: BubbleId; open: boolean }
	| { type: 'tile'; bubble: BubbleId; value: string }
	| { type: 'select'; group: string; name: string }
	| { type: 'moved'; group: string; name: string; x: number; y: number }
	| { type: 'resized'; group: string; name: string; scale: number }
	| { type: 'test'; on: boolean }
	/** a control on the skin was used while testing it */
	| { type: 'control'; action: CanvasLayer['action'] }
	| { type: 'saved'; id: string }

interface GuideState {
	running: boolean
	/** target ids that may be touched; null means everything */
	allowed: string[] | null
	offer: { bubble: BubbleId; tiles: OfferedTile[] } | null
	targets: Record<string, GuideRect>
	listener: ((event: StudioEvent) => void) | null

	start: (listener: (event: StudioEvent) => void) => void
	stop: () => void
	setStep: (rules: { allowed: string[]; offer?: GuideState['offer'] }) => void
	register: (id: string, rect: GuideRect | null) => void
	emit: (event: StudioEvent) => void
}

export const useGuideStore = create<GuideState>()((set, get) => ({
	running: false,
	allowed: null,
	offer: null,
	targets: {},
	listener: null,

	start: (listener) => set({ running: true, listener, allowed: [], offer: null }),
	stop: () => set({ running: false, listener: null, allowed: null, offer: null }),
	setStep: ({ allowed, offer = null }) => set({ allowed, offer }),
	register: (id, rect) => {
		const targets = { ...get().targets }
		const old = targets[id]
		if (!rect) {
			if (!old) return
			delete targets[id]
		} else {
			if (old && old.x === rect.x && old.y === rect.y && old.width === rect.width && old.height === rect.height)
				return
			targets[id] = rect
		}
		set({ targets })
	},
	emit: (event) => get().listener?.(event),
}))

export const guideAllows = (id: string): boolean => {
	const { allowed } = useGuideStore.getState()
	return allowed === null || allowed.includes(id)
}
