import type { ThemeStyle } from '../types'

/**
 * 💎 Liquid Glass Theme (Free)
 *
 * Inspired by iOS 26 / Apple's "Liquid Glass" design language.
 * Colourful wallpaper behind clear glass that bends it at the rim
 * (see components/glass/liquidGlassCore.ts).
 */
export const liquidGlass: ThemeStyle = {
	id: 'liquid-glass',
	name: 'Liquid Glass',
	description: 'Ultra-modern translucent panels with ethereal refraction effects inspired by iOS 26',
	author: 'Built-in',
	preview: '',
	isPremium: false,
	useBlur: true,
	useInnerShadows: false,
	useTextures: false,
	liquidGlass: {
		ior: 1.5,
		depth: 40,
		bevel: 30,
		dispersion: 0.03,
		blur: 8,
		tint: 0.4,
	},
	look: {
		material: 'liquid',
		backdrop: { scene: 'liquid', intensity: 1, motion: false, albumTint: true },
		surface: { sheen: 0.5, glow: 0 },
		slider: { thickness: 10, thumbSize: 22, thumb: 'pill' },
		buttons: { shape: 'circle', playSize: 76 },
		heading: { casing: 'none', spacing: -0.4 },
		tabBar: { indicator: 'pill' },
		carousel: { cardScale: 1, spread: 38, neighbors: 'on-drag', cardOpacity: 0.72 },
	},
	colors: {
		// Background — shows only until the glass wallpaper is drawn
		backgroundGradient: ['#EAE4FA', '#E2DCF7', '#DCD3F7'],
		backgroundGradientStart: { x: 0, y: 0 },
		backgroundGradientEnd: { x: 0.5, y: 1 },

		// Glass Card — extremely transparent for true frosted look
		cardGradient: ['rgba(255, 255, 255, 0.25)', 'rgba(240, 245, 255, 0.15)'],
		cardBorderColor: 'rgba(255, 255, 255, 0.75)',
		cardBorderWidth: 1,

		// Text
		textPrimary: '#14121F',
		textSecondary: '#332E4D',
		textMuted: '#4F4A6B',
		textOnAccent: '#FFFFFF',

		// Accent — soft blue, slightly desaturated and glowing
		accentGradient: ['#007AFF', '#5AC8FA'],
		accentPrimary: '#007AFF',
		accentSecondary: '#5AC8FA',

		// Controls
		controlBackground: 'rgba(255, 255, 255, 0.45)',
		controlBackgroundActive: 'rgba(255, 255, 255, 0.65)',
		controlIcon: '#1C1C1E',

		// Progress
		progressTrack: 'rgba(0, 0, 0, 0.04)',
		progressFillGradient: ['#007AFF', '#5AC8FA'],

		// Tab Bar - highly transparent for fluid bottom
		tabBarBackground: 'rgba(255, 255, 255, 0.2)',
		tabBarActive: '#004FB0',
		tabBarInactive: '#14121F',

		// Misc
		shadowColor: 'rgba(0, 0, 0, 0.05)',
		divider: 'rgba(0, 0, 0, 0.04)',
		overlay: 'rgba(0, 0, 0, 0.1)',

		// Scenery and headings
		sceneColors: ['#FF9C8A', '#5FD2F4', '#A98BFF', '#FFC96B', '#FF6FA8'],
		headingColor: '#14121F',
		headingShadow: 'rgba(255, 255, 255, 0.55)',
	},
	metrics: {
		borderRadiusLarge: 32,
		borderRadiusMedium: 20,
		borderRadiusSmall: 12,
		blurIntensity: 100, // Maximum blur for frosted glass
		cardPadding: 24,
		shadowLight: {
			color: 'rgba(0, 0, 0, 0.03)',
			offset: { width: 0, height: 2 },
			opacity: 1,
			radius: 8,
			elevation: 2,
		},
		shadowMedium: {
			color: 'rgba(0, 0, 0, 0.05)',
			offset: { width: 0, height: 4 },
			opacity: 1,
			radius: 12,
			elevation: 4,
		},
		shadowHeavy: {
			color: 'rgba(0, 0, 0, 0.08)',
			offset: { width: 0, height: 8 },
			opacity: 1,
			radius: 20,
			elevation: 8,
		},
		shadowAccent: {
			color: 'rgba(0, 122, 255, 0.15)',
			offset: { width: 0, height: 4 },
			opacity: 1,
			radius: 12,
			elevation: 4,
		},
	},
	typography: {
		titleSize: 18,
		titleWeight: '600',
		bodySize: 15,
		bodyWeight: '400',
		captionSize: 13,
		captionWeight: '400',
		fontFamily: undefined,
	},
	widgets: {
		volumeControl: 'slider',
		artworkDisplay: 'glass-cylinder',
		playButton: 'glossy-orb',
		audioReactivity: {
			enabled: true,
			intensity: 'dynamic',
			target: 'glow',
		},
	},
}
