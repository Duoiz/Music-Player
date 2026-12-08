/**
 * What the Studio is showing right now: the open panel, the picked part, test
 * mode and the small overlays. Nothing here is saved; the skin itself lives in
 * the canvas skin store.
 */
import { create } from 'zustand'
import type { CanvasLayer } from '../../canvas/types'
import { useGuideStore } from '../../stores/guideStore'
import type { PickRequest } from '../studio/controls'
import { emit } from './guide'

/** the bubbles that open a panel */
export type PanelId = 'ready' | 'add' | 'paint' | 'shape' | 'motion' | 'layers' | 'save'

export interface Selection {
	/** the layer that was touched */
	anchor: string
	/** true when everything grouped with it is picked too */
	whole: boolean
}

export interface TextRequest {
	title: string
	value: string
	max: number
	onChange: (value: string) => void
}

interface StudioUi {
	panel: PanelId | null
	/** how far into the panel's categories we are; the last one is shown */
	trail: string[]
	page: number
	/** the property whose slider is showing */
	prop: string | null
	selection: Selection | null
	/** goes up when the canvas should move to show the picked part */
	focus: number
	/** painting changes every piece of a group, not just its body */
	allPieces: boolean
	test: boolean
	picker: (PickRequest & { key: number }) | null
	typing: TextRequest | null
	toast: { key: number; text: string } | null
	/** goes up to celebrate a save */
	burst: number
	/** a copied look, ready to paste */
	clip: Partial<CanvasLayer> | null

	reset: () => void
	openPanel: (panel: PanelId | null) => void
	go: (view: string) => void
	back: () => void
	setPage: (page: number) => void
	setProp: (prop: string | null) => void
	/** `still` leaves the canvas where it is, as during a drag */
	select: (selection: Selection | null, options?: { still?: boolean }) => void
	toggleAllPieces: () => void
	setTest: (on: boolean) => void
	pickColour: (request: PickRequest | null) => void
	typeText: (request: TextRequest | null) => void
	say: (text: string) => void
	hush: () => void
	celebrate: () => void
	copyLook: (look: Partial<CanvasLayer>) => void
}

const FRESH = {
	panel: null,
	trail: [],
	page: 0,
	prop: null,
	selection: null,
	focus: 0,
	allPieces: false,
	test: false,
	picker: null,
	typing: null,
	toast: null,
	burst: 0,
}

let counter = 0

export const useStudioUi = create<StudioUi>()((set, get) => ({
	...FRESH,
	clip: null,

	reset: () => set(FRESH),

	openPanel: (panel) => {
		const was = get().panel
		if (was === panel) return
		set({ panel, trail: [], page: 0, prop: null, picker: null, typing: null, focus: get().focus + 1 })
		if (was) emit({ type: 'bubble', id: was, open: false })
		if (panel) emit({ type: 'bubble', id: panel, open: true })
	},

	go: (view) => set({ trail: [...get().trail, view], page: 0, prop: null }),
	back: () => set({ trail: get().trail.slice(0, -1), page: 0, prop: null }),
	setPage: (page) => set({ page, prop: null }),
	setProp: (prop) => set({ prop }),

	select: (selection, options = {}) => {
		const { panel, focus, trail } = get()
		// these two panels describe one part, so a new pick starts them over
		const restart = panel === 'shape' || panel === 'layers'
		set({
			selection,
			focus: options.still ? focus : focus + 1,
			prop: null,
			trail: restart ? [] : trail,
			...(restart ? { page: 0 } : {}),
		})
	},

	toggleAllPieces: () => set({ allPieces: !get().allPieces }),

	setTest: (on) => {
		if (get().test === on) return
		if (on) get().openPanel(null)
		set({ test: on, selection: on ? null : get().selection })
		emit({ type: 'test', on })
	},

	pickColour: (request) => set({ picker: request ? { ...request, key: ++counter } : null }),
	typeText: (typing) => set({ typing }),
	say: (text) => {
		// the walkthrough does the talking while it leads
		if (!useGuideStore.getState().running) set({ toast: { key: ++counter, text } })
	},
	hush: () => set({ toast: null }),
	celebrate: () => set({ burst: get().burst + 1 }),
	copyLook: (clip) => set({ clip }),
}))
