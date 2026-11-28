/**
 * Everything about how a theme is drawn that isn't a colour, size or font.
 * Components read these instead of checking theme ids, so remixes and imported
 * skins keep their style and every value can be tuned in the Studio.
 * The lists are also the source of truth for validation (utils/themeSchema).
 */

export const MATERIALS = ['gloss', 'frost', 'liquid', 'soft', 'metal', 'brass', 'neon'] as const
export const SCENES = [
	'none',
	'bubbles',
	'liquid',
	'soft',
	'brushed',
	'gears',
	'aurora',
	'synthwave',
	'silk',
] as const
export const THUMB_STYLES = ['dot', 'ring', 'pill', 'jewel'] as const
export const BUTTON_SHAPES = ['circle', 'squircle', 'square'] as const
export const HEADING_CASES = ['none', 'lowercase', 'uppercase'] as const
export const TAB_INDICATORS = ['pill', 'glow', 'line', 'inset', 'none'] as const
export const NEIGHBOR_MODES = ['on-drag', 'always'] as const

export type ThemeMaterial = (typeof MATERIALS)[number]
export type BackdropScene = (typeof SCENES)[number]
export type ThumbStyle = (typeof THUMB_STYLES)[number]
export type ButtonShape = (typeof BUTTON_SHAPES)[number]
export type HeadingCase = (typeof HEADING_CASES)[number]
export type TabIndicator = (typeof TAB_INDICATORS)[number]
export type NeighborMode = (typeof NEIGHBOR_MODES)[number]

export interface ThemeLook {
	/** how cards, bars and buttons are rendered */
	material: ThemeMaterial
	backdrop: {
		scene: BackdropScene
		intensity: number // 0 - 1
		motion: boolean
		/** the Now Playing screen takes its background colours from the album art */
		albumTint: boolean
	}
	surface: {
		sheen: number // 0 - 1, glossy highlight on cards
		glow: number // 0 - 1, coloured halo around cards
	}
	slider: {
		thickness: number // 2 - 16
		thumbSize: number // 10 - 28
		thumb: ThumbStyle
	}
	buttons: {
		shape: ButtonShape
		playSize: number // 60 - 96
	}
	heading: {
		casing: HeadingCase
		spacing: number // letter spacing, -1 to 4
	}
	tabBar: {
		indicator: TabIndicator
	}
	carousel: {
		cardScale: number // 0.8 - 1.2
		spread: number // degrees between cards, 24 - 70
		neighbors: NeighborMode
		cardOpacity: number // 0.2 - 1
	}
}
