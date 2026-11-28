import type { ResolvedTheme, ThemeStyle } from '../types'
import { isThemeShaped, normalizeTheme } from './themeSchema'

export interface GradientPreset {
	id: string
	name: string
	colors: string[]
	start: { x: number; y: number }
	end: { x: number; y: number }
}

export interface AccentPreset {
	id: string
	name: string
	primary: string
	secondary: string
	gradient: string[]
}

export interface GlassTintPreset {
	id: string
	name: string
	cardGradient: string[]
	cardBorderColor: string
	isDark: boolean
}

// ============================================================
// Curated Aesthetic Presets (one-tap starting points in the Studio)
// ============================================================

export const BACKGROUND_PRESETS: GradientPreset[] = [
	{
		id: 'frutiger-aqua',
		name: 'Frutiger Aqua',
		colors: ['#6bc5e8', '#40a9d4', '#1f85b3', '#11658f'],
		start: { x: 0.3, y: 0.2 },
		end: { x: 1, y: 1 },
	},
	{
		id: 'vapor-sunset',
		name: 'Vapor Sunset',
		colors: ['#ff7eb3', '#ff758c', '#795290', '#251b35'],
		start: { x: 0, y: 0 },
		end: { x: 1, y: 1 },
	},
	{
		id: 'cyber-matrix',
		name: 'Cyber Matrix',
		colors: ['#021008', '#072518', '#00ff88', '#03150d'],
		start: { x: 0, y: 0 },
		end: { x: 1, y: 1 },
	},
	{
		id: 'deep-space',
		name: 'Deep Cosmos',
		colors: ['#090514', '#1e1035', '#4c1d95', '#0f051d'],
		start: { x: 0.5, y: 0 },
		end: { x: 0.5, y: 1 },
	},
	{
		id: 'liquid-metal',
		name: 'Liquid Steel',
		colors: ['#2e3440', '#3b4252', '#4c566a', '#1e222a'],
		start: { x: 0.2, y: 0 },
		end: { x: 0.8, y: 1 },
	},
	{
		id: 'solar-gold',
		name: 'Obsidian Gold',
		colors: ['#1c1917', '#292524', '#78350f', '#0c0a09'],
		start: { x: 0, y: 0 },
		end: { x: 1, y: 1 },
	},
	{
		id: 'pure-frost',
		name: 'Alpine Frost',
		colors: ['#f0fdf4', '#e0f2fe', '#bae6fd', '#7dd3fc'],
		start: { x: 0, y: 0 },
		end: { x: 1, y: 1 },
	},
	{
		id: 'neon-tokyo',
		name: 'Neon Tokyo',
		colors: ['#0f0c29', '#302b63', '#24243e', '#110726'],
		start: { x: 0, y: 0 },
		end: { x: 1, y: 1 },
	},
]

export const ACCENT_PRESETS: AccentPreset[] = [
	{
		id: 'electric-cyan',
		name: 'Electric Cyan',
		primary: '#00e5ff',
		secondary: '#38bdf8',
		gradient: ['#00e5ff', '#38bdf8'],
	},
	{
		id: 'toxic-emerald',
		name: 'Toxic Emerald',
		primary: '#00ff88',
		secondary: '#10b981',
		gradient: ['#00ff88', '#10b981'],
	},
	{
		id: 'hot-magenta',
		name: 'Hot Magenta',
		primary: '#ff007f',
		secondary: '#ec4899',
		gradient: ['#ff007f', '#f43f5e'],
	},
	{
		id: 'amber-flame',
		name: 'Amber Flame',
		primary: '#ff9100',
		secondary: '#f59e0b',
		gradient: ['#ff9100', '#f59e0b'],
	},
	{
		id: 'plasma-violet',
		name: 'Plasma Violet',
		primary: '#c084fc',
		secondary: '#a855f7',
		gradient: ['#c084fc', '#9333ea'],
	},
	{
		id: 'gold-crown',
		name: 'Imperial Gold',
		primary: '#fbbf24',
		secondary: '#f59e0b',
		gradient: ['#fde047', '#f59e0b'],
	},
	{
		id: 'frost-white',
		name: 'Polar White',
		primary: '#ffffff',
		secondary: '#e2e8f0',
		gradient: ['#ffffff', '#cbd5e1'],
	},
]

export const GLASS_TINT_PRESETS: GlassTintPreset[] = [
	{
		id: 'frosted-aqua',
		name: 'Aqua Glass',
		cardGradient: ['rgba(210, 245, 255, 0.55)', 'rgba(90, 180, 230, 0.45)'],
		cardBorderColor: 'rgba(255, 255, 255, 0.75)',
		isDark: false,
	},
	{
		id: 'smoked-dark',
		name: 'Smoked Obsidian',
		cardGradient: ['rgba(24, 24, 32, 0.70)', 'rgba(12, 12, 18, 0.85)'],
		cardBorderColor: 'rgba(255, 255, 255, 0.15)',
		isDark: true,
	},
	{
		id: 'crystal-white',
		name: 'Crystal Glass',
		cardGradient: ['rgba(255, 255, 255, 0.75)', 'rgba(240, 248, 255, 0.50)'],
		cardBorderColor: 'rgba(255, 255, 255, 0.90)',
		isDark: false,
	},
	{
		id: 'neon-tint',
		name: 'Cyber Glass',
		cardGradient: ['rgba(18, 10, 36, 0.75)', 'rgba(8, 4, 18, 0.85)'],
		cardBorderColor: 'rgba(200, 120, 255, 0.40)',
		isDark: true,
	},
]

/** Imported codes longer than this are not skins. */
const MAX_SKIN_CHARS = 60_000

/**
 * Serialize a ThemeStyle to shareable JSON.
 */
export function exportThemeToJSON(theme: ThemeStyle): string {
	return JSON.stringify(normalizeTheme(theme))
}

/**
 * Reads a shared skin code. Anything usable is repaired and gets a fresh id, so
 * it can never overwrite a saved skin or pose as a built-in one.
 */
export function importThemeFromJSON(jsonString: string): ResolvedTheme | null {
	if (typeof jsonString !== 'string' || jsonString.length > MAX_SKIN_CHARS) return null
	try {
		const parsed = JSON.parse(jsonString.trim())
		if (!isThemeShaped(parsed)) return null
		const forkedFrom = parsed.forkedFrom ?? {
			id: String(parsed.id ?? ''),
			name: parsed.name,
			author: parsed.author ?? 'Unknown',
		}
		return normalizeTheme({
			...parsed,
			id: `custom-import-${Date.now()}`,
			baseThemeId: parsed.baseThemeId ?? parsed.id,
			forkedFrom,
			createdAt: Date.now(),
		})
	} catch {
		return null
	}
}
