/** The pages of the Skin Studio. Every change goes through the draft store. */
import React, { useMemo, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { allThemes } from '../../themes'
import { useThemeStore } from '../../stores/themeStore'
import { useStudioStore } from '../../stores/studioStore'
import {
	BUTTON_SHAPES,
	HEADING_CASES,
	MATERIALS,
	NEIGHBOR_MODES,
	SCENES,
	TAB_INDICATORS,
	THUMB_STYLES,
	type ResolvedTheme,
	type ThemeColors,
} from '../../types'
import { FONT_OPTIONS, WIDGET_OPTIONS, cloneTheme, findBuiltIn, normalizeTheme } from '../../utils/themeSchema'
import {
	applyAccent,
	applyMaterial,
	fixReadability,
	generatePalette,
	originalOf,
	readabilityIssues,
	resetSection,
	surpriseTheme,
	type PaletteMode,
	type StudioSection,
} from '../../utils/themeEditor'
import { ACCENT_PRESETS, BACKGROUND_PRESETS, GLASS_TINT_PRESETS } from '../../utils/themeBuilder'
import { hsv, parseRgba, rgbToHsv, withAlpha } from '../../utils/color'
import {
	Button,
	Chips,
	ColorRow,
	GradientRow,
	Label,
	STUDIO,
	Section,
	ToggleRow,
	TrackBar,
	ValueSlider,
	choices,
} from './controls'
import { LayoutPage } from './LayoutPage'
import { SharePage } from './SharePage'

export const PAGES = [
	{ id: 'start', label: 'Start', icon: 'sparkles-outline' },
	{ id: 'colors', label: 'Colours', icon: 'color-palette-outline' },
	{ id: 'scene', label: 'Scene', icon: 'image-outline' },
	{ id: 'surfaces', label: 'Surfaces', icon: 'layers-outline' },
	{ id: 'type', label: 'Text', icon: 'text-outline' },
	{ id: 'controls', label: 'Controls', icon: 'options-outline' },
	{ id: 'player', label: 'Player', icon: 'disc-outline' },
	{ id: 'layout', label: 'Layout', icon: 'grid-outline' },
	{ id: 'share', label: 'Share', icon: 'share-social-outline' },
	{ id: 'about', label: 'About', icon: 'information-circle-outline' },
] as const

export type PageId = (typeof PAGES)[number]['id']

type ColorKey = Exclude<
	keyof ThemeColors,
	'backgroundGradientStart' | 'backgroundGradientEnd' | 'cardBorderWidth'
>

const percent = (v: number) => `${Math.round(v * 100)}%`
const points = (v: number) => `${Math.round(v * 10) / 10}`

/** The edit is validated afterwards, so a loose assignment is safe here. */
const setColor = (draft: ResolvedTheme, key: ColorKey, value: string | string[]) =>
	Object.assign(draft.colors, { [key]: value })

/** Shared helpers for the pages. */
function useDraft(draft: ResolvedTheme) {
	const edit = useStudioStore((s) => s.edit)
	const apply = useStudioStore((s) => s.apply)

	const single = (key: ColorKey, label: string, alpha = true) => (
		<ColorRow
			label={label}
			alpha={alpha}
			value={String(draft.colors[key] ?? '#000000')}
			onChange={(c) =>
				edit(`color:${key}`, (d) => void setColor(d, key, c))
			}
		/>
	)

	const many = (key: ColorKey, label: string) => (
		<GradientRow
			label={label}
			colors={(draft.colors[key] as string[] | undefined) ?? draft.colors.accentGradient}
			onChange={(list) =>
				edit(`gradient:${key}`, (d) => void setColor(d, key, list))
			}
		/>
	)

	const reset = (section: StudioSection) => () => {
		Haptics.selectionAsync().catch(() => {})
		apply(`reset:${section}:${Date.now()}`, (d) => resetSection(d, originalOf(d), section))
	}

	return { edit, apply, single, many, reset }
}

type PageProps = { draft: ResolvedTheme }

// ------------------------------------------------------------------ Start

const HUE_STRIP = Array.from({ length: 13 }, (_, i) => hsv(i * 30, 0.85, 1))

function StartPage({ draft, onOpenPage }: PageProps & { onOpenPage: (page: PageId) => void }) {
	const { apply } = useDraft(draft)
	const customThemes = useThemeStore((s) => s.customThemes)
	const isUnlocked = useThemeStore((s) => s.isThemeUnlocked)
	const accent = parseRgba(draft.colors.accentPrimary)
	const [hue, setHue] = useState(() => (accent ? rgbToHsv(accent).h : 200))
	const [mode, setMode] = useState<PaletteMode>(draft.liquidGlass ? 'light' : 'dark')
	const issues = useMemo(() => readabilityIssues(draft), [draft])

	const paint = (h: number, m: PaletteMode) => apply('palette', (d) => generatePalette(d, h, m))

	const startFrom = (source: ResolvedTheme) =>
		apply(`start:${source.id}`, (d) => ({
			...cloneTheme(source),
			id: d.id,
			name: d.name,
			author: d.author,
			description: `Made from ${source.name}`,
			baseThemeId: source.baseThemeId ?? source.id,
			forkedFrom: { id: source.id, name: source.name, author: source.author },
			isCustom: true,
			badge: undefined,
		}))

	const starters = [...allThemes.filter((t) => isUnlocked(t.id)), ...customThemes].map(normalizeTheme)

	return (
		<>
			<Section title="Also in the Studio">
				<Button label="Layout sizes" icon="grid-outline" onPress={() => onOpenPage('layout')} />
				<Button label="Import, share and vibes" icon="share-social-outline" onPress={() => onOpenPage('share')} />
			</Section>

			<Section title="Start from" hint="Copies everything from a theme. Undo brings your version back.">
				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.starters}>
					{starters.map((t) => (
						<TouchableOpacity key={t.id} onPress={() => startFrom(t)} style={styles.starter}>
							<LinearGradient
								colors={t.colors.backgroundGradient as [string, string, ...string[]]}
								style={styles.starterArt}
							>
								<View style={[styles.starterDot, { backgroundColor: t.colors.accentPrimary }]} />
							</LinearGradient>
							<Text style={styles.starterName} numberOfLines={1}>
								{t.name}
							</Text>
						</TouchableOpacity>
					))}
				</ScrollView>
			</Section>

			<Section title="Magic palette" hint="One colour in, a whole matching set out. Text is kept readable.">
				<Label>Colour</Label>
				<TrackBar
					label="Palette colour"
					colors={HUE_STRIP}
					value={hue / 360}
					onChange={(v) => {
						const next = Math.round(v * 359)
						setHue(next)
						paint(next, mode)
					}}
				/>
				<Chips
					options={choices(['dark', 'light', 'vivid'] as const)}
					value={mode}
					onChange={(m) => {
						setMode(m)
						paint(hue, m)
					}}
				/>
				<Button
					label="Surprise me"
					icon="dice-outline"
					onPress={() => {
						Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
						apply(`surprise:${Date.now()}`, (d) => surpriseTheme(d))
					}}
				/>
			</Section>

			<Section title="Readability check">
				{issues.length === 0 ? (
					<View style={styles.issue}>
						<Ionicons name="checkmark-circle" size={16} color={STUDIO.good} />
						<Text style={styles.issueText}>Text and icons are easy to see.</Text>
					</View>
				) : (
					<>
						{issues.map((i) => (
							<View key={i.token} style={styles.issue}>
								<Ionicons name="alert-circle" size={16} color={STUDIO.danger} />
								<Text style={styles.issueText}>{i.label} are hard to see</Text>
							</View>
						))}
						<Button
							label="Fix for me"
							icon="medkit-outline"
							onPress={() => apply(`fix:${Date.now()}`, (d) => fixReadability(d))}
						/>
					</>
				)}
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ Colours

function ColorsPage({ draft }: PageProps) {
	const { edit, apply, single, many, reset } = useDraft(draft)

	return (
		<>
			<Section title="Accent" hint="Buttons, sliders and highlights." onReset={reset('colors')}>
				<ColorRow
					label="Main accent"
					alpha={false}
					value={draft.colors.accentPrimary}
					onChange={(c) => apply('accent', (d) => applyAccent(d, c, d.colors.accentSecondary))}
				/>
				<ColorRow
					label="Second accent"
					alpha={false}
					value={draft.colors.accentSecondary}
					onChange={(c) => apply('accent2', (d) => applyAccent(d, d.colors.accentPrimary, c))}
				/>
				<Chips
					options={ACCENT_PRESETS.map((p) => ({ id: p.id, label: p.name }))}
					value={ACCENT_PRESETS.find((p) => p.primary.toUpperCase() === draft.colors.accentPrimary)?.id ?? ''}
					onChange={(id) => {
						const preset = ACCENT_PRESETS.find((p) => p.id === id)
						if (preset) apply(`accent:${id}`, (d) => applyAccent(d, preset.primary, preset.secondary))
					}}
				/>
				{many('accentGradient', 'Button gradient')}
				{many('progressFillGradient', 'Progress gradient')}
				{draft.look.material === 'gloss' && many('playButtonGradient', 'Play gradient')}
				{draft.look.material === 'gloss' && many('pauseButtonGradient', 'Pause gradient')}
				{single('textOnAccent', 'Icons on accent')}
				{single('glowColor', 'Glow')}
			</Section>

			<Section title="Text">
				{single('headingColor', 'Titles')}
				{single('headingShadow', 'Title shadow')}
				{single('textPrimary', 'Main text')}
				{single('textSecondary', 'Secondary text')}
				{single('textMuted', 'Muted text')}
			</Section>

			<Section title="Cards">
				<Chips
					options={GLASS_TINT_PRESETS.map((p) => ({ id: p.id, label: p.name }))}
					value=""
					onChange={(id) => {
						const preset = GLASS_TINT_PRESETS.find((p) => p.id === id)
						if (!preset) return
						apply(`tint:${id}`, (d) =>
							// a dark card needs light text and the other way round
							fixReadability({
								...d,
								colors: {
									...d.colors,
									cardGradient: preset.cardGradient,
									cardBorderColor: preset.cardBorderColor,
								},
							})
						)
					}}
				/>
				{many('cardGradient', 'Card fill')}
				{single('cardBorderColor', 'Card edge')}
				{single('innerPanelBackground', 'Inner panels')}
				{single('divider', 'Dividers')}
				<ColorRow
					label="Shadows"
					value={draft.metrics.shadowMedium.color}
					onChange={(c) =>
						edit('shadow-color', (d) => {
							d.colors.shadowColor = c
							d.metrics.shadowLight.color = c
							d.metrics.shadowMedium.color = c
							d.metrics.shadowHeavy.color = c
						})
					}
				/>
			</Section>

			<Section title="Buttons and sliders">
				{single('controlBackground', 'Button fill')}
				{single('controlBackgroundActive', 'Selected fill')}
				{single('controlIcon', 'Button icons')}
				{single('progressTrack', 'Empty track')}
			</Section>

			<Section title="Tab bar">
				{single('tabBarBackground', 'Background')}
				{single('tabBarActive', 'Selected tab')}
				{single('tabBarInactive', 'Other tabs')}
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ Scene

/** 0 runs top to bottom; the angle turns clockwise from there. */
const directionOf = (angle: number) => {
	const rad = (angle * Math.PI) / 180
	const x = -Math.sin(rad) / 2
	const y = Math.cos(rad) / 2
	const round = (v: number) => Math.round(v * 100) / 100
	return { start: { x: round(0.5 - x), y: round(0.5 - y) }, end: { x: round(0.5 + x), y: round(0.5 + y) } }
}

const DIRECTIONS = [
	{ id: 0, label: '↓' },
	{ id: 315, label: '↘' },
	{ id: 270, label: '→' },
	{ id: 225, label: '↗' },
	{ id: 180, label: '↑' },
	{ id: 45, label: '↙' },
]

function ScenePage({ draft }: PageProps) {
	const { edit, many, reset } = useDraft(draft)
	const { backdrop } = draft.look
	const liquid = draft.look.material === 'liquid'
	const { backgroundGradientStart: s, backgroundGradientEnd: e } = draft.colors
	const direction =
		DIRECTIONS.find((d) => {
			const p = directionOf(d.id)
			return p.start.x === s.x && p.start.y === s.y && p.end.x === e.x && p.end.y === e.y
		})?.id ?? -1

	return (
		<>
			<Section title="Scenery" onReset={reset('scene')}>
				{liquid ? (
					<Text style={styles.note}>
						Liquid glass bends its own wallpaper. Change its colours and strength here, or pick another material under
						Surfaces for other scenery.
					</Text>
				) : (
					<Chips
						options={choices(
							SCENES.filter((x) => x !== 'liquid'),
							{ soft: 'Soft discs', brushed: 'Brushed metal', synthwave: 'Synth sunset', silk: 'Silk folds' }
						)}
						value={backdrop.scene}
						onChange={(scene) => edit('scene', (d) => void (d.look.backdrop.scene = scene))}
					/>
				)}
				<ValueSlider
					label="Strength"
					limit="intensity"
					step={0.05}
					format={percent}
					value={backdrop.intensity}
					onChange={(v) => edit('intensity', (d) => void (d.look.backdrop.intensity = v))}
				/>
				{!liquid && (
					<ToggleRow
						label="Moving details"
						value={backdrop.motion}
						onChange={(v) => edit('motion', (d) => void (d.look.backdrop.motion = v))}
					/>
				)}
				<ToggleRow
					label="Now Playing takes cover colours"
					value={backdrop.albumTint}
					onChange={(v) => edit('album-tint', (d) => void (d.look.backdrop.albumTint = v))}
				/>
				{many('sceneColors', 'Scenery colours')}
			</Section>

			<Section title="Background">
				<Chips
					options={BACKGROUND_PRESETS.map((p) => ({ id: p.id, label: p.name }))}
					value={
						BACKGROUND_PRESETS.find((p) => p.colors.join() === draft.colors.backgroundGradient.join())?.id ?? ''
					}
					onChange={(id) => {
						const preset = BACKGROUND_PRESETS.find((p) => p.id === id)
						if (!preset) return
						edit(`background:${id}`, (d) => {
							d.colors.backgroundGradient = preset.colors
							d.colors.backgroundGradientStart = preset.start
							d.colors.backgroundGradientEnd = preset.end
						})
					}}
				/>
				{many('backgroundGradient', 'Background colours')}
				<Label>Direction</Label>
				<Chips
					options={DIRECTIONS}
					value={direction}
					onChange={(angle) => {
						const next = directionOf(angle)
						edit('direction', (d) => {
							d.colors.backgroundGradientStart = next.start
							d.colors.backgroundGradientEnd = next.end
						})
					}}
				/>
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ Surfaces

const MATERIAL_NAMES = {
	gloss: 'Aqua gloss',
	frost: 'Frosted',
	liquid: 'Liquid glass',
	soft: 'Soft clay',
	metal: 'Brushed metal',
	brass: 'Riveted brass',
	neon: 'Neon',
}

function SurfacesPage({ draft }: PageProps) {
	const { edit, apply, reset } = useDraft(draft)
	const m = draft.metrics
	const glass = draft.liquidGlass

	const metric = (
		key: 'borderRadiusLarge' | 'borderRadiusMedium' | 'borderRadiusSmall' | 'cardPadding' | 'blurIntensity',
		label: string
	) => (
		<ValueSlider
			label={label}
			limit={key}
			step={1}
			value={m[key]}
			onChange={(v) => edit(key, (d) => void (d.metrics[key] = v))}
		/>
	)

	const optic = (key: 'ior' | 'depth' | 'bevel' | 'dispersion' | 'blur' | 'tint', label: string, step: number) =>
		glass && (
			<ValueSlider
				label={label}
				limit={key}
				step={step}
				value={glass[key]}
				onChange={(v) => edit(`glass:${key}`, (d) => void (d.liquidGlass && (d.liquidGlass[key] = v)))}
			/>
		)

	return (
		<>
			<Section title="Material" hint="Changes how cards, bars and buttons are made." onReset={reset('surfaces')}>
				<Chips
					options={choices(MATERIALS, MATERIAL_NAMES)}
					value={draft.look.material}
					onChange={(material) => apply(`material:${material}`, (d) => applyMaterial(d, material))}
				/>
			</Section>

			{glass && (
				<Section title="Glass optics" hint="How strongly the glass bends what is behind it.">
					{optic('ior', 'Bending', 0.05)}
					{optic('depth', 'Thickness', 1)}
					{optic('bevel', 'Rim width', 1)}
					{optic('dispersion', 'Rainbow fringe', 0.005)}
					{optic('blur', 'Frost', 1)}
					{optic('tint', 'Milkiness', 0.02)}
				</Section>
			)}

			<Section title="Shape">
				{metric('borderRadiusLarge', 'Card corners')}
				{metric('borderRadiusMedium', 'Button and cover corners')}
				{metric('borderRadiusSmall', 'Small corners')}
				{metric('cardPadding', 'Card padding')}
				<Text style={styles.note}>The Layout page scales these further, for every theme.</Text>
			</Section>

			<Section title="Finish">
				<ValueSlider
					label="Gloss"
					limit="sheen"
					step={0.05}
					format={percent}
					value={draft.look.surface.sheen}
					onChange={(v) => edit('sheen', (d) => void (d.look.surface.sheen = v))}
				/>
				<ValueSlider
					label="Glow"
					limit="glow"
					step={0.05}
					format={percent}
					value={draft.look.surface.glow}
					onChange={(v) => edit('glow', (d) => void (d.look.surface.glow = v))}
				/>
				<ValueSlider
					label="Edge width"
					limit="cardBorderWidth"
					step={0.5}
					format={points}
					value={draft.colors.cardBorderWidth}
					onChange={(v) => edit('border', (d) => void (d.colors.cardBorderWidth = v))}
				/>
				{draft.useBlur && !glass && metric('blurIntensity', 'Blur')}
				<ValueSlider
					label="Shadow depth"
					limit="shadowDepth"
					step={1}
					value={Math.min(18, m.shadowMedium.elevation)}
					onChange={(depth) => {
						edit('shadow-depth', (d) => {
							const set = (s: typeof d.metrics.shadowMedium, scale: number) => {
								s.elevation = Math.round(depth * scale)
								s.radius = Math.round(depth * scale * 2)
								s.offset = { width: 0, height: Math.round(depth * scale * 0.7) }
							}
							set(d.metrics.shadowLight, 0.4)
							set(d.metrics.shadowMedium, 1)
							set(d.metrics.shadowHeavy, 1.5)
						})
					}}
				/>
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ Text

function TypePage({ draft }: PageProps) {
	const { edit, single, reset } = useDraft(draft)
	const t = draft.typography
	const size = (key: 'titleSize' | 'bodySize' | 'captionSize', label: string) => (
		<ValueSlider
			label={label}
			limit={key}
			step={1}
			value={t[key]}
			onChange={(v) => edit(key, (d) => void (d.typography[key] = v))}
		/>
	)

	return (
		<>
			<Section title="Typeface" onReset={reset('type')}>
				<Chips
					options={FONT_OPTIONS}
					value={t.fontFamily}
					onChange={(font) => edit('font', (d) => void (d.typography.fontFamily = font))}
				/>
				{size('titleSize', 'Title size')}
				{size('bodySize', 'Song name size')}
				{size('captionSize', 'Small text size')}
				<Label>Title weight</Label>
				<Chips
					options={[
						{ id: '400' as const, label: 'Regular' },
						{ id: '600' as const, label: 'Semi' },
						{ id: '700' as const, label: 'Bold' },
						{ id: '900' as const, label: 'Black' },
					]}
					value={t.titleWeight}
					onChange={(w) => edit('title-weight', (d) => void (d.typography.titleWeight = w))}
				/>
				<Label>Song name weight</Label>
				<Chips
					options={[
						{ id: '400' as const, label: 'Regular' },
						{ id: '500' as const, label: 'Medium' },
						{ id: '700' as const, label: 'Bold' },
					]}
					value={t.bodyWeight}
					onChange={(w) => edit('body-weight', (d) => void (d.typography.bodyWeight = w))}
				/>
			</Section>

			<Section title="Titles">
				<Chips
					options={choices(HEADING_CASES, { none: 'As written' })}
					value={draft.look.heading.casing}
					onChange={(c) => edit('casing', (d) => void (d.look.heading.casing = c))}
				/>
				<ValueSlider
					label="Letter spacing"
					limit="spacing"
					step={0.1}
					format={points}
					value={draft.look.heading.spacing}
					onChange={(v) => edit('spacing', (d) => void (d.look.heading.spacing = v))}
				/>
				{single('headingColor', 'Title colour')}
				{single('headingShadow', 'Title shadow')}
			</Section>

			<Section title="Song list text shadow">
				<ToggleRow
					label="Shadow behind text"
					value={!!t.textShadowColor}
					onChange={(on) =>
						edit('text-shadow', (d) => {
							d.typography.textShadowColor = on
								? withAlpha(draft.colors.textPrimary === '#000000' ? '#FFFFFF' : '#000000', 0.45)
								: undefined
							d.typography.textShadowOffset = { width: 0, height: 1 }
							d.typography.textShadowRadius = 3
						})
					}
				/>
				{t.textShadowColor && (
					<>
						<ColorRow
							label="Shadow colour"
							value={t.textShadowColor}
							onChange={(c) => edit('text-shadow-color', (d) => void (d.typography.textShadowColor = c))}
						/>
						<ValueSlider
							label="Softness"
							limit="textShadowRadius"
							step={1}
							value={t.textShadowRadius ?? 2}
							onChange={(v) => edit('text-shadow-radius', (d) => void (d.typography.textShadowRadius = v))}
						/>
					</>
				)}
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ Controls

function ControlsPage({ draft }: PageProps) {
	const { edit, reset } = useDraft(draft)
	const { look, widgets } = draft

	return (
		<>
			<Section title="Play button" onReset={reset('controls')}>
				<Chips
					options={choices(WIDGET_OPTIONS.playButton, {
						'glossy-orb': 'Glossy',
						'neumorphic-convex': 'Moulded',
						'tactile-toggle': 'Ringed',
					})}
					value={widgets.playButton}
					onChange={(v) => edit('play-style', (d) => void (d.widgets.playButton = v))}
				/>
				<Label>Button shape</Label>
				<Chips
					options={choices(BUTTON_SHAPES)}
					value={look.buttons.shape}
					onChange={(v) => edit('shape', (d) => void (d.look.buttons.shape = v))}
				/>
				<ValueSlider
					label="Play button size"
					limit="playSize"
					step={2}
					value={look.buttons.playSize}
					onChange={(v) => edit('play-size', (d) => void (d.look.buttons.playSize = v))}
				/>
			</Section>

			<Section title="Sliders">
				<ValueSlider
					label="Track thickness"
					limit="thickness"
					step={1}
					value={look.slider.thickness}
					onChange={(v) => edit('thickness', (d) => void (d.look.slider.thickness = v))}
				/>
				<ValueSlider
					label="Knob size"
					limit="thumbSize"
					step={1}
					value={look.slider.thumbSize}
					onChange={(v) => edit('thumb-size', (d) => void (d.look.slider.thumbSize = v))}
				/>
				<Label>Knob style</Label>
				<Chips
					options={choices(THUMB_STYLES)}
					value={look.slider.thumb}
					onChange={(v) => edit('thumb', (d) => void (d.look.slider.thumb = v))}
				/>
				<Label>Volume control</Label>
				<Chips
					options={choices(WIDGET_OPTIONS.volumeControl, {
						slider: 'Slider',
						'minimal-pill': 'Hairline',
						'rotary-knob': 'Rotary dial',
						'steampunk-cog': 'Clockwork cog',
					})}
					value={widgets.volumeControl}
					onChange={(v) => edit('volume', (d) => void (d.widgets.volumeControl = v))}
				/>
			</Section>

			<Section title="Selected tab marker">
				<Chips
					options={choices(TAB_INDICATORS, { inset: 'Pressed in', line: 'Underline' })}
					value={look.tabBar.indicator}
					onChange={(v) => edit('indicator', (d) => void (d.look.tabBar.indicator = v))}
				/>
				<Text style={styles.note}>Icon size and tab labels are on the Layout page.</Text>
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ Player

function PlayerPage({ draft }: PageProps) {
	const { edit, reset } = useDraft(draft)
	const { carousel } = draft.look
	const { widgets } = draft
	const reactivity = widgets.audioReactivity

	return (
		<>
			<Section title="Album art" onReset={reset('player')}>
				<Chips
					options={choices(WIDGET_OPTIONS.artworkDisplay, {
						'glass-cylinder': 'Mirror carousel',
						vinyl: 'Vinyl record',
						'floating-card': 'Large cover',
					})}
					value={widgets.artworkDisplay}
					onChange={(v) => edit('artwork', (d) => void (d.widgets.artworkDisplay = v))}
				/>
			</Section>

			{widgets.artworkDisplay === 'glass-cylinder' && (
				<Section title="Carousel" hint="Swipe the preview to try it.">
					<ValueSlider
						label="Card size"
						limit="cardScale"
						step={0.02}
						format={percent}
						value={carousel.cardScale}
						onChange={(v) => edit('card-scale', (d) => void (d.look.carousel.cardScale = v))}
					/>
					<ValueSlider
						label="Space between cards"
						limit="spread"
						step={1}
						format={(v) => `${v}°`}
						value={carousel.spread}
						onChange={(v) => edit('spread', (d) => void (d.look.carousel.spread = v))}
					/>
					<ValueSlider
						label="Card solidness"
						limit="cardOpacity"
						step={0.02}
						format={percent}
						value={carousel.cardOpacity}
						onChange={(v) => edit('card-opacity', (d) => void (d.look.carousel.cardOpacity = v))}
					/>
					<Label>Neighbouring cards</Label>
					<Chips
						options={choices(NEIGHBOR_MODES, { 'on-drag': 'While swiping', always: 'Always visible' })}
						value={carousel.neighbors}
						onChange={(v) => edit('neighbors', (d) => void (d.look.carousel.neighbors = v))}
					/>
				</Section>
			)}

			<Section title="Moves with the music">
				<ToggleRow
					label="Reactive artwork"
					value={reactivity.enabled}
					onChange={(v) => edit('reactive', (d) => void (d.widgets.audioReactivity.enabled = v))}
				/>
				{reactivity.enabled && (
					<>
						<Chips
							options={choices(WIDGET_OPTIONS.reactivityTarget, {
								glow: 'Halo',
								scale: 'Pump',
								wobble: 'Wobble',
								'side-pulse': 'Side lights',
							})}
							value={reactivity.target}
							onChange={(v) => edit('target', (d) => void (d.widgets.audioReactivity.target = v))}
						/>
						<Label>Strength</Label>
						<Chips
							options={choices(WIDGET_OPTIONS.reactivityIntensity, { dynamic: 'Lively', rave: 'Wild' })}
							value={reactivity.intensity}
							onChange={(v) => edit('strength', (d) => void (d.widgets.audioReactivity.intensity = v))}
						/>
					</>
				)}
				<Text style={styles.note}>The beat visualizer around the cover is set up on the EQ tab.</Text>
			</Section>
		</>
	)
}

// ------------------------------------------------------------------ About

function Field({
	label,
	value,
	max,
	onChange,
}: {
	label: string
	value: string
	max: number
	onChange: (v: string) => void
}) {
	// typed text is held here, so a field can be emptied while retyping
	const [typed, setTyped] = useState<string | null>(null)
	return (
		<>
			<Label>{label}</Label>
			<TextInput
				style={styles.input}
				value={typed ?? value}
				maxLength={max}
				onChangeText={(v) => {
					setTyped(v)
					onChange(v)
				}}
				onBlur={() => setTyped(null)}
				placeholderTextColor={STUDIO.muted}
				accessibilityLabel={label}
			/>
		</>
	)
}

function AboutPage({ draft, onDiscard }: PageProps & { onDiscard: () => void }) {
	const { edit, apply } = useDraft(draft)
	const origin = findBuiltIn(draft.baseThemeId)

	return (
		<>
			<Section title="About this skin">
				<Field label="Name" max={60} value={draft.name} onChange={(v) => edit('name', (d) => void (d.name = v))} />
				<Field label="Made by" max={40} value={draft.author} onChange={(v) => edit('author', (d) => void (d.author = v))} />
				<Field
					label="Description"
					max={200}
					value={draft.description}
					onChange={(v) => edit('description', (d) => void (d.description = v))}
				/>
				{draft.forkedFrom && <Text style={styles.note}>Made from {draft.forkedFrom.name}.</Text>}
			</Section>

			<Section title="Start over">
				{origin && (
					<Button
						label={`Reset everything to ${origin.name}`}
						icon="refresh"
						onPress={() =>
							apply(`reset-all:${Date.now()}`, (d) => ({
								...cloneTheme(normalizeTheme(origin)),
								id: d.id,
								name: d.name,
								author: d.author,
								description: d.description,
								forkedFrom: d.forkedFrom,
								baseThemeId: origin.id,
								isCustom: true,
								badge: undefined,
							}))
						}
					/>
				)}
				<Button
					label="Throw away this draft"
					icon="trash-outline"
					onPress={() =>
						Alert.alert('Throw away this draft?', 'Saved skins are not affected.', [
							{ text: 'Keep it', style: 'cancel' },
							{ text: 'Throw away', style: 'destructive', onPress: onDiscard },
						])
					}
				/>
			</Section>
		</>
	)
}

interface StudioPageProps {
	page: PageId
	draft: ResolvedTheme
	onDiscard: () => void
	onOpenPage: (page: PageId) => void
}

export function StudioPage({ page, draft, onDiscard, onOpenPage }: StudioPageProps) {
	switch (page) {
		case 'start':
			return <StartPage draft={draft} onOpenPage={onOpenPage} />
		case 'colors':
			return <ColorsPage draft={draft} />
		case 'scene':
			return <ScenePage draft={draft} />
		case 'surfaces':
			return <SurfacesPage draft={draft} />
		case 'type':
			return <TypePage draft={draft} />
		case 'controls':
			return <ControlsPage draft={draft} />
		case 'player':
			return <PlayerPage draft={draft} />
		case 'layout':
			return <LayoutPage />
		case 'share':
			return <SharePage draft={draft} />
		case 'about':
			return <AboutPage draft={draft} onDiscard={onDiscard} />
	}
}

const styles = StyleSheet.create({
	starters: { gap: 10, paddingVertical: 6 },
	starter: { width: 78, gap: 5, alignItems: 'center' },
	starterArt: {
		width: 78,
		height: 52,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: STUDIO.border,
		justifyContent: 'flex-end',
		alignItems: 'flex-end',
		padding: 6,
	},
	starterDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: '#FFFFFF' },
	starterName: { color: STUDIO.muted, fontSize: 10, fontWeight: '600' },
	issue: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
	issueText: { color: STUDIO.text, fontSize: 13, flex: 1 },
	note: { color: STUDIO.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
	input: {
		color: STUDIO.text,
		backgroundColor: STUDIO.panelAlt,
		borderRadius: 12,
		paddingHorizontal: 12,
		paddingVertical: 10,
		fontSize: 14,
	},
})
