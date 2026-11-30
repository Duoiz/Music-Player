import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { ResolvedTheme, ThemeStyle } from '../types'
import { cloneTheme, editTheme, isThemeShaped, normalizeTheme } from '../utils/themeSchema'
import { useThemeStore } from './themeStore'

const HISTORY_LIMIT = 60
/** edits of the same thing this close together count as one step */
const MERGE_MS = 900

interface StudioStore {
	/** the skin on the bench; saved as it changes so nothing is lost */
	draft: ResolvedTheme | null
	/** the saved skin being changed, or null when this will be a new one */
	editingId: string | null
	/** the draft as it was opened, to tell whether anything changed */
	opened: string
	past: ResolvedTheme[]
	future: ResolvedTheme[]
	lastKey: string
	lastAt: number

	open: (theme: ThemeStyle, editingId: string | null) => void
	/** Like open, but leaves unsaved work alone. Says whether it opened. */
	openIfUnchanged: (theme: ThemeStyle, editingId: string | null) => boolean
	/** Replaces the draft with `next(draft)` as one undoable step. */
	apply: (key: string, next: (draft: ResolvedTheme) => ThemeStyle) => void
	/** Changes parts of the draft; the result is validated. */
	edit: (key: string, change: (draft: ResolvedTheme) => void) => void
	undo: () => void
	redo: () => void
	/** Saves the draft to the skin list, makes it active and clears the bench. */
	save: () => Promise<ResolvedTheme | null>
	discard: () => void
}

const empty = { draft: null, editingId: null, opened: '', past: [], future: [], lastKey: '', lastAt: 0 }

export const useStudioStore = create<StudioStore>()(
	persist(
		(set, get) => ({
			...empty,

			open: (theme, editingId) => {
				const draft = cloneTheme(normalizeTheme(theme))
				set({ ...empty, draft, editingId, opened: JSON.stringify(draft) })
			},

			openIfUnchanged: (theme, editingId) => {
				if (draftHasChanges(get())) return false
				get().open(theme, editingId)
				return true
			},

			apply: (key, next) => {
				const { draft, past, lastKey, lastAt } = get()
				if (!draft) return
				const result = normalizeTheme(next(draft))
				const now = Date.now()
				const merge = key === lastKey && now - lastAt < MERGE_MS
				set({
					draft: result,
					past: merge ? past : [...past, draft].slice(-HISTORY_LIMIT),
					future: [],
					lastKey: key,
					lastAt: now,
				})
			},

			edit: (key, change) => get().apply(key, (draft) => editTheme(draft, change)),

			undo: () => {
				const { draft, past, future } = get()
				if (!draft || past.length === 0) return
				set({ draft: past[past.length - 1], past: past.slice(0, -1), future: [draft, ...future], lastKey: '' })
			},

			redo: () => {
				const { draft, past, future } = get()
				if (!draft || future.length === 0) return
				set({ draft: future[0], past: [...past, draft], future: future.slice(1), lastKey: '' })
			},

			save: async () => {
				const { draft, editingId } = get()
				if (!draft) return null
				const themes = useThemeStore.getState()
				const updating = editingId !== null && themes.customThemes.some((t) => t.id === editingId)
				let saved: ResolvedTheme
				if (updating) {
					saved = await themes.updateCustomTheme({ ...draft, id: editingId })
				} else {
					saved = await themes.addCustomTheme({ ...draft, createdAt: Date.now() })
				}
				useThemeStore.getState().setTheme(saved.id)
				set(empty)
				return saved
			},

			discard: () => set(empty),
		}),
		{
			name: 'studio-draft-storage',
			storage: createJSONStorage(() => AsyncStorage),
			// undo history is only kept while the app is open
			partialize: (s) => ({ draft: s.draft, editingId: s.editingId, opened: s.opened }),
			merge: (persisted, current) => {
				const saved = (persisted ?? {}) as Partial<StudioStore>
				if (!isThemeShaped(saved.draft)) return current
				return {
					...current,
					draft: normalizeTheme(saved.draft),
					editingId: typeof saved.editingId === 'string' ? saved.editingId : null,
					opened: typeof saved.opened === 'string' ? saved.opened : '',
				}
			},
		}
	)
)

export const draftHasChanges = (s: Pick<StudioStore, 'draft' | 'opened'>) =>
	s.draft !== null && JSON.stringify(s.draft) !== s.opened

/** A new, unsaved skin based on an existing one. */
export function remixOf(source: ThemeStyle, author: string): ThemeStyle {
	const parent = normalizeTheme(source)
	return {
		...cloneTheme(parent),
		id: `custom-${Date.now()}`,
		name: `${parent.name} Remix`.slice(0, 60),
		author: author.trim() || 'You',
		description: `Made from ${parent.name}`,
		baseThemeId: parent.baseThemeId ?? parent.id,
		forkedFrom: { id: parent.id, name: parent.name, author: parent.author },
		isCustom: true,
		isPremium: false,
		createdAt: Date.now(),
	}
}
