/**
 * Layered skins: the saved ones, the one being worn, the Studio's draft with its
 * history, and how far the first-time walkthrough has got.
 */
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { hasPlayControl } from '../canvas/edit'
import { BLANK_SKIN, readySkin } from '../canvas/library'
import { sanitizeSkin } from '../canvas/sanitize'
import type { CanvasSkin } from '../canvas/types'

const MAX_SAVED = 24
const MAX_HISTORY = 60
/** edits with the same key closer together than this undo as one */
const COALESCE_MS = 700

export interface SavedSkin {
	id: string
	skin: CanvasSkin
	updatedAt: number
}

/** a saved skin's id, or `ready:<id>` for a ready-made one */
export type SkinRef = string

export const readyRef = (id: string): SkinRef => `ready:${id}`

interface CanvasSkinState {
	saved: SavedSkin[]
	/** the skin the player wears; null means the classic player */
	activeRef: SkinRef | null

	draft: CanvasSkin | null
	/** the saved skin the draft overwrites on save, if any */
	draftId: string | null
	dirty: boolean
	past: CanvasSkin[]
	future: CanvasSkin[]

	tutorialDone: boolean
	tutorialStep: number

	/** starts editing a copy; draftId is set only for one of your saved skins */
	open: (skin: CanvasSkin, draftId?: string | null) => void
	/** one change to the draft; changes sharing a key in quick succession undo together */
	apply: (change: (draft: CanvasSkin) => CanvasSkin, key?: string) => void
	undo: () => void
	redo: () => void
	rename: (name: string) => void
	/** saves the draft and returns its id; null when there is nothing to save or no room */
	save: () => string | null
	remove: (id: string) => void
	/** false when the skin is missing or has no play control */
	wear: (ref: SkinRef | null) => boolean
	setTutorialStep: (step: number) => void
	finishTutorial: () => void
}

export function findSkin(saved: SavedSkin[], ref: SkinRef | null): CanvasSkin | null {
	if (!ref) return null
	if (ref.startsWith('ready:')) return readySkin(ref.slice(6))?.skin ?? null
	return saved.find((s) => s.id === ref)?.skin ?? null
}

const copyOf = (skin: CanvasSkin): CanvasSkin => sanitizeSkin(JSON.parse(JSON.stringify(skin)))

let lastEdit = { key: '', at: 0 }

export const useCanvasSkinStore = create<CanvasSkinState>()(
	persist(
		(set, get) => ({
			saved: [],
			activeRef: null,
			draft: null,
			draftId: null,
			dirty: false,
			past: [],
			future: [],
			tutorialDone: false,
			tutorialStep: 0,

			open: (skin, draftId = null) => {
				lastEdit = { key: '', at: 0 }
				set({ draft: copyOf(skin), draftId, dirty: false, past: [], future: [] })
			},

			apply: (change, key = '') => {
				const { draft, past } = get()
				if (!draft) return
				const next = change(draft)
				if (next === draft) return
				const now = Date.now()
				const together = !!key && key === lastEdit.key && now - lastEdit.at < COALESCE_MS
				lastEdit = { key, at: now }
				set({
					draft: next,
					dirty: true,
					past: together ? past : [...past, draft].slice(-MAX_HISTORY),
					future: [],
				})
			},

			undo: () => {
				const { draft, past, future } = get()
				if (!draft || past.length === 0) return
				lastEdit = { key: '', at: 0 }
				set({ draft: past[past.length - 1], past: past.slice(0, -1), future: [draft, ...future], dirty: true })
			},

			redo: () => {
				const { draft, past, future } = get()
				if (!draft || future.length === 0) return
				lastEdit = { key: '', at: 0 }
				set({ draft: future[0], past: [...past, draft], future: future.slice(1), dirty: true })
			},

			rename: (name) => get().apply((d) => ({ ...d, name: name.slice(0, 32) }), 'name'),

			save: () => {
				const { draft, draftId, saved, activeRef } = get()
				if (!draft) return null
				const existing = saved.some((s) => s.id === draftId)
				if (!existing && saved.length >= MAX_SAVED) return null
				const id = existing ? (draftId as string) : `skin-${Date.now().toString(36)}`
				const entry = { id, skin: copyOf(draft), updatedAt: Date.now() }
				set({
					saved: existing ? saved.map((s) => (s.id === id ? entry : s)) : [entry, ...saved],
					draftId: id,
					dirty: false,
					// a worn skin that lost its play control stops being worn
					activeRef: activeRef === id && !hasPlayControl(entry.skin) ? null : activeRef,
				})
				return id
			},

			remove: (id) => {
				const { saved, activeRef, draftId } = get()
				set({
					saved: saved.filter((s) => s.id !== id),
					activeRef: activeRef === id ? null : activeRef,
					draftId: draftId === id ? null : draftId,
				})
			},

			wear: (ref) => {
				if (ref === null) {
					set({ activeRef: null })
					return true
				}
				const skin = findSkin(get().saved, ref)
				if (!skin || !hasPlayControl(skin)) return false
				set({ activeRef: ref })
				return true
			},

			setTutorialStep: (tutorialStep) => set({ tutorialStep }),
			finishTutorial: () => set({ tutorialDone: true, tutorialStep: 0 }),
		}),
		{
			name: 'canvas-skins-v1',
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				saved: s.saved,
				activeRef: s.activeRef,
				draft: s.draft,
				draftId: s.draftId,
				dirty: s.dirty,
				tutorialDone: s.tutorialDone,
				tutorialStep: s.tutorialStep,
			}),
			// stored skins are repaired as they are read; unreadable ones are dropped
			merge: (stored, current) => {
				const s = (stored ?? {}) as Partial<CanvasSkinState>
				const safe = (skin: unknown) => {
					try {
						return sanitizeSkin(skin)
					} catch {
						return null
					}
				}
				const saved = (Array.isArray(s.saved) ? s.saved : []).flatMap((entry) => {
					const skin = safe(entry?.skin)
					return skin && typeof entry.id === 'string' ? [{ ...entry, skin }] : []
				})
				return {
					...current,
					...s,
					saved,
					draft: s.draft ? safe(s.draft) : null,
					activeRef: findSkin(saved, s.activeRef ?? null) ? (s.activeRef as string) : null,
				}
			},
		}
	)
)

/** the skin the player should wear right now, or null for the classic player */
export const useWornSkin = () => useCanvasSkinStore((s) => findSkin(s.saved, s.activeRef))

export { BLANK_SKIN }
