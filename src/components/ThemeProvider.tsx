import React, { createContext, useContext, useMemo } from 'react'
import { Platform } from 'react-native'
import type { LayoutSettings, ResolvedTheme, ThemeStyle } from '../types'
import { useThemeStore } from '../stores/themeStore'
import { useLayoutStore } from '../stores/layoutStore'
import { applyLayoutToTheme } from '../utils/layout'
import { normalizeTheme } from '../utils/themeSchema'
import { getSkin, type Skin } from '../utils/skin'
import { useSkinDress, type Surfaces } from '../hooks/useSkinDress'
import { findSkin, useCanvasSkinStore } from '../stores/canvasSkinStore'

interface ThemeValue {
	theme: ResolvedTheme
	skin: Skin
	/** pictures painted from a worn layered skin; null under a classic theme */
	surfaces: Surfaces | null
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

function resolve(
	theme: ThemeStyle,
	layout: LayoutSettings,
	surfaces: Surfaces | null = null,
	font?: string
): ThemeValue {
	// the layout scales a validated theme, and may go past the theme's own limits
	const scaled = applyLayoutToTheme(normalizeTheme(theme), layout) as ResolvedTheme
	// painted surfaces are solid: validation turns blur back on for some materials,
	// and a blurred pane would cover the picture
	const solid = surfaces ? { ...scaled, useBlur: false } : scaled
	// a worn skin's lettering is loaded separately, so validation doesn't know its name
	const lettered = font ? { ...solid, typography: { ...solid.typography, fontFamily: font } } : solid
	const ready = forThisPhone(lettered)
	return { theme: ready, skin: getSkin(ready), surfaces }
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
	const wornRef = useCanvasSkinStore((s) => s.activeRef)
	const worn = useCanvasSkinStore((s) => findSkin(s.saved, s.activeRef))
	// a theme being tried on is seen as it is, over any worn skin
	const dress = useSkinDress(previewTheme ? null : worn, wornRef)

	const value = useMemo(
		() =>
			dress
				? resolve(dress.theme, layout, dress.surfaces, dress.font)
				: resolve(getActiveTheme(), layout),
		// getActiveTheme reads the three theme values listed after it
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[dress, getActiveTheme, activeThemeId, previewTheme, customThemes, layout]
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

/** The worn skin's painted pictures, or null under a classic theme. */
export function useSurfaces(): Surfaces | null {
	return useThemeValue().surfaces
}

/** Ready-made styles for the current theme. */
export function useSkin(): Skin {
	return useThemeValue().skin
}
