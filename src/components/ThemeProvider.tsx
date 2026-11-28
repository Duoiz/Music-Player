import React, { createContext, useContext, useMemo } from 'react'
import { Platform } from 'react-native'
import type { LayoutSettings, ResolvedTheme, ThemeStyle } from '../types'
import { useThemeStore } from '../stores/themeStore'
import { useLayoutStore } from '../stores/layoutStore'
import { applyLayoutToTheme } from '../utils/layout'
import { normalizeTheme } from '../utils/themeSchema'
import { getSkin, type Skin } from '../utils/skin'

interface ThemeValue {
	theme: ResolvedTheme
	skin: Skin
}

const ThemeContext = createContext<ThemeValue | null>(null)

/** Android's built-in family names, and what iOS calls the nearest thing. */
const IOS_FONTS: Record<string, string | undefined> = {
	serif: 'Georgia',
	monospace: 'Courier',
	'sans-serif-condensed': 'AvenirNextCondensed-DemiBold',
	'sans-serif-light': undefined,
}

function forThisPhone(theme: ResolvedTheme): ResolvedTheme {
	const font = theme.typography.fontFamily
	if (Platform.OS !== 'ios' || !font || !(font in IOS_FONTS)) return theme
	return { ...theme, typography: { ...theme.typography, fontFamily: IOS_FONTS[font] } }
}

function resolve(theme: ThemeStyle, layout: LayoutSettings): ThemeValue {
	// the layout scales a validated theme, and may go past the theme's own limits
	const scaled = applyLayoutToTheme(normalizeTheme(theme), layout) as ResolvedTheme
	const ready = forThisPhone(scaled)
	return { theme: ready, skin: getSkin(ready) }
}

/**
 * Theme provider that wraps the app and provides the active theme
 * to all child components via useTheme().
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
	const getActiveTheme = useThemeStore((s) => s.getActiveTheme)
	const activeThemeId = useThemeStore((s) => s.activeThemeId)
	const previewTheme = useThemeStore((s) => s.previewTheme)
	const customThemes = useThemeStore((s) => s.customThemes)
	const layout = useLayoutStore((s) => s.layout)

	const value = useMemo(
		() => resolve(getActiveTheme(), layout),
		// getActiveTheme reads the three theme values listed after it
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[getActiveTheme, activeThemeId, previewTheme, customThemes, layout]
	)

	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

/** Draws everything inside with a different theme, e.g. the Studio preview. */
export function ThemeOverride({ theme, children }: { theme: ThemeStyle; children: React.ReactNode }) {
	const layout = useLayoutStore((s) => s.layout)
	const value = useMemo(() => resolve(theme, layout), [theme, layout])
	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

function useThemeValue(): ThemeValue {
	const value = useContext(ThemeContext)
	if (!value) {
		throw new Error('useTheme must be used within a ThemeProvider')
	}
	return value
}

/**
 * Hook to access the current theme from any component.
 */
export function useTheme(): ResolvedTheme {
	return useThemeValue().theme
}

/** Ready-made styles for the current theme. */
export function useSkin(): Skin {
	return useThemeValue().skin
}
