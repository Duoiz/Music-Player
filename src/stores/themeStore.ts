import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { ResolvedTheme, ThemeStyle } from '../types'
import { allThemes, getThemeById, DEFAULT_THEME_ID } from '../themes'
import { isThemeShaped, normalizeTheme } from '../utils/themeSchema'
import { logFailure } from './apiLogStore'

const CUSTOM_THEMES_STORAGE_KEY = '@music_player_custom_themes_v1'
/** where unreadable skin data is set aside, so saving can't destroy it */
const BROKEN_THEMES_BACKUP_KEY = '@music_player_custom_themes_backup'

interface ThemeStore {
	// State
	activeThemeId: string
	isPremiumUser: boolean
	unlockedPremiumThemes: string[]
	customThemes: ThemeStyle[]
	/** a skin being tried on from the Studio; shown everywhere but not saved */
	previewTheme: ThemeStyle | null

	// Computed
	getActiveTheme: () => ThemeStyle
	getAllThemes: () => ThemeStyle[]
	isThemeUnlocked: (themeId: string) => boolean

	// Actions
	setTheme: (themeId: string) => void
	setPreview: (theme: ThemeStyle | null) => void
	/** Leaves whatever theme is showing for the default one. */
	resetToSafeTheme: () => void
	unlockPremium: () => void
	unlockTheme: (themeId: string) => void
	loadCustomThemes: () => Promise<void>
	addCustomTheme: (theme: ThemeStyle) => Promise<ResolvedTheme>
	updateCustomTheme: (theme: ThemeStyle) => Promise<ResolvedTheme>
	deleteCustomTheme: (themeId: string) => Promise<void>
}

async function saveCustomThemes(themes: ThemeStyle[]) {
	try {
		await AsyncStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(themes))
	} catch (err) {
		logFailure('storage', err)
	}
}

export const useThemeStore = create<ThemeStore>()(
	persist(
		(set, get) => ({
			activeThemeId: DEFAULT_THEME_ID,
			isPremiumUser: false,
			unlockedPremiumThemes: [],
			customThemes: [],
			previewTheme: null,

			getActiveTheme: () => {
				const preview = get().previewTheme
				if (preview) return preview
				const activeId = get().activeThemeId
				const custom = get().customThemes.find((t) => t.id === activeId)
				if (custom) return custom
				return getThemeById(activeId)
			},

			getAllThemes: () => {
				return [...allThemes, ...get().customThemes]
			},

			isThemeUnlocked: (themeId: string) => {
				const isCustom = get().customThemes.some((t) => t.id === themeId)
				if (isCustom) return true // User-created skins are always unlocked
				const theme = getThemeById(themeId)
				if (!theme.isPremium) return true // Free themes are always unlocked
				if (get().isPremiumUser) return true // Premium users have all themes
				return get().unlockedPremiumThemes.includes(themeId)
			},

			setTheme: (themeId: string) => {
				const canUse = get().isThemeUnlocked(themeId)
				if (canUse) {
					set({ activeThemeId: themeId, previewTheme: null })
				}
			},

			setPreview: (theme) => set({ previewTheme: theme ? normalizeTheme(theme) : null }),

			resetToSafeTheme: () => set({ activeThemeId: DEFAULT_THEME_ID, previewTheme: null }),

			unlockPremium: () => {
				set({ isPremiumUser: true })
			},

			unlockTheme: (themeId: string) => {
				const current = get().unlockedPremiumThemes
				if (!current.includes(themeId)) {
					set({ unlockedPremiumThemes: [...current, themeId] })
				}
			},

			loadCustomThemes: async () => {
				let saved: string | null = null
				try {
					saved = await AsyncStorage.getItem(CUSTOM_THEMES_STORAGE_KEY)
					if (!saved) return
					const parsed = JSON.parse(saved)
					if (!Array.isArray(parsed)) throw new Error('Saved skins are not a list')
					const usable = parsed.filter(isThemeShaped)
					if (usable.length < parsed.length) {
						await AsyncStorage.setItem(BROKEN_THEMES_BACKUP_KEY, saved)
					}
					// repairs skins from older versions as they are read
					set({ customThemes: usable.map(normalizeTheme) })
				} catch (err) {
					logFailure('storage', err)
					if (saved) {
						await AsyncStorage.setItem(BROKEN_THEMES_BACKUP_KEY, saved).catch(() => {})
					}
				}
			},

			addCustomTheme: async (theme: ThemeStyle) => {
				const clean = normalizeTheme(theme)
				const updated = [...get().customThemes.filter((t) => t.id !== clean.id), clean]
				set({ customThemes: updated, activeThemeId: clean.id, previewTheme: null })
				await saveCustomThemes(updated)
				return clean
			},

			updateCustomTheme: async (theme: ThemeStyle) => {
				const clean = normalizeTheme(theme)
				const exists = get().customThemes.some((t) => t.id === clean.id)
				const updated = exists
					? get().customThemes.map((t) => (t.id === clean.id ? clean : t))
					: [...get().customThemes, clean]
				set({ customThemes: updated, previewTheme: null })
				await saveCustomThemes(updated)
				return clean
			},

			deleteCustomTheme: async (themeId: string) => {
				const updated = get().customThemes.filter((t) => t.id !== themeId)
				const nextActive = get().activeThemeId === themeId ? DEFAULT_THEME_ID : get().activeThemeId
				set({ customThemes: updated, activeThemeId: nextActive })
				await saveCustomThemes(updated)
			},
		}),
		{
			name: 'theme-choice-storage',
			storage: createJSONStorage(() => AsyncStorage),
			// custom skins are saved separately; this keeps which one is in use
			partialize: (s) => ({
				activeThemeId: s.activeThemeId,
				isPremiumUser: s.isPremiumUser,
				unlockedPremiumThemes: s.unlockedPremiumThemes,
			}),
		}
	)
)
