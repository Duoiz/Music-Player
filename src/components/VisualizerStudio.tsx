import React, { useState } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { LayoutChangeEvent, StyleSheet, Switch, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useIsFocused } from 'expo-router'
import { useTheme } from './ThemeProvider'
import { AlbumBeatVisualizer } from './AlbumBeatVisualizer'
import { Segmented } from './kit/Segmented'
import { TripleWheel } from './kit/TripleWheel'
import { useAlbumGeometry } from '../hooks/useAlbumGeometry'
import { useEQStore } from '../stores/eqStore'
import { usePlayerStore } from '../stores/playerStore'
import { useHapticFeedback } from '../hooks/useHapticFeedback'
import type { BeatPulseConfig, BeatPulseType } from '../types'

interface Option {
	label: string
	/** shown as a dot above the label */
	swatch?: string
	patch: Partial<BeatPulseConfig>
	/** older saved values that mean the same thing */
	also?: string[]
}

interface Picker {
	title: string
	key: 'type' | 'colorMode' | 'intensity' | 'trigger' | 'sizeScale' | 'barCount'
	options: Option[]
}

const style = (label: string, type: BeatPulseType, also: BeatPulseType[] = []): Option => ({
	label,
	patch: { type },
	also,
})

const color = (label: string, colorMode: BeatPulseConfig['colorMode'], swatch: string, also: string[] = []): Option => ({
	label,
	swatch,
	patch: { colorMode },
	also,
})

type GroupId = 'look' | 'motion' | 'fit'

/** Three groups of two settings each. */
const GROUPS: Record<GroupId, Picker[]> = {
	look: [
		{
			title: 'Shape',
			key: 'type',
			options: [
				style('Radial', 'radial', ['radial-burst', 'perimeter-spectrum']),
				style('Circle', 'circle', ['ncs-circle']),
				style('Rising', 'linear-upper'),
				style('Mirrored', 'linear-full'),
				style('Shockwave', 'acoustic-shockwave', ['monstercat-shockwave', 'ncs-shockwave']),
				style('Blades', 'neon-blades', ['monstercat-blades', 'hellcat-blades']),
			],
		},
		{
			title: 'Colour',
			key: 'colorMode',
			options: [
				color('Violet', 'cyber-violet', '#9B5DE5', ['monstercat-purple']),
				color('Cyan', 'electric-cyan', '#00E5FF', ['monstercat-cyan']),
				color('Crimson', 'crimson-drive', '#FF1E27', ['monstercat-red', 'hellcat-red']),
				color('Lime', 'acid-lime', '#10F489', ['monstercat-green']),
				color('Amber', 'solar-amber', '#FF6B35', ['monstercat-orange']),
				color('Theme', 'theme-accent', ''),
				color('Album', 'album-art', '#A855F7'),
				color('Gold', 'solar-gold', '#F59E0B'),
			],
		},
	],
	motion: [
		{
			title: 'Power',
			key: 'intensity',
			options: [
				{ label: 'Chill', patch: { intensity: 'chill' } },
				{ label: 'Dynamic', patch: { intensity: 'dynamic' } },
				{ label: 'Beast', patch: { intensity: 'beast' } },
				{ label: 'Overdrive', patch: { intensity: 'overdrive' }, also: ['hellcat'] },
			],
		},
		{
			title: 'Reacts to',
			key: 'trigger',
			options: [
				{ label: 'Sub-bass', patch: { trigger: 'sub-bass' } },
				{ label: 'Mid punch', patch: { trigger: 'mid-punch' } },
				{ label: 'Everything', patch: { trigger: 'full-range' } },
			],
		},
	],
	fit: [
		{
			title: 'Size',
			key: 'sizeScale',
			options: [0.6, 0.8, 1, 1.2, 1.4].map((sizeScale) => ({ label: `${sizeScale}×`, patch: { sizeScale } })),
		},
		{
			title: 'Bars',
			key: 'barCount',
			options: [16, 24, 36, 48, 64].map((barCount) => ({ label: String(barCount), patch: { barCount } })),
		},
	],
}

const isCircleType = (t: BeatPulseType) =>
	t === 'radial' || t === 'circle' || t === 'radial-burst' || t === 'ncs-circle'

function PickerWheel({ picker }: { picker: Picker }) {
	const theme = useTheme()
	const config = useEQStore((s) => s.beatPulse)
	const setConfig = useEQStore((s) => s.setBeatPulseConfig)
	const value = config[picker.key]
	const selected = Math.max(
		0,
		picker.options.findIndex((o) => o.patch[picker.key] === value || o.also?.includes(String(value)))
	)

	return (
		<View style={styles.picker}>
			<Text style={[styles.pickerTitle, { color: theme.colors.textSecondary }]}>{picker.title}</Text>
			<TripleWheel
				items={picker.options}
				keyOf={(o) => o.label}
				direction="horizontal"
				itemSize={112}
				crossSize={64}
				index={selected}
				// turning the wheel applies the setting straight away, so the preview follows
				onIndexChange={(i) => setConfig(picker.options[i].patch)}
				label={picker.title}
				renderItem={(option, focused) => (
					<View
						style={[
							styles.option,
							{
								backgroundColor: focused ? theme.colors.accentPrimary : theme.colors.controlBackground,
							},
						]}
					>
						{option.swatch !== undefined && (
							<View style={[styles.swatch, { backgroundColor: option.swatch || theme.colors.accentSecondary }]} />
						)}
						<Text
							numberOfLines={1}
							style={[styles.optionText, { color: focused ? theme.colors.textOnAccent : theme.colors.textPrimary }]}
						>
							{option.label}
						</Text>
					</View>
				)}
			/>
		</View>
	)
}

/**
 * Album-edge visualizer settings in three blocks: the live preview, a group
 * switch, and that group's two wheels.
 */
export function VisualizerStudio() {
	const theme = useTheme()
	const haptic = useHapticFeedback()
	const isFocused = useIsFocused()
	const currentTrack = usePlayerStore((s) => s.currentTrack)
	const beatPulse = useEQStore((s) => s.beatPulse)
	const setBeatPulseConfig = useEQStore((s) => s.setBeatPulseConfig)

	const [group, setGroup] = useState<GroupId>('look')
	const [previewBox, setPreviewBox] = useState({ width: 0, height: 0, borderRadius: 0 })
	const previewGeometry = useAlbumGeometry()
	const circle = isCircleType(beatPulse.type)

	const handlePreviewLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout
		if (width <= 0 || height <= 0) return
		const radius = circle ? width / 2 : 16
		previewGeometry.onAlbumLayout(e, radius)
		const next = { width: Math.round(width), height: Math.round(height), borderRadius: Math.round(radius) }
		setPreviewBox((prev) =>
			prev.width === next.width && prev.height === next.height && prev.borderRadius === next.borderRadius
				? prev
				: next
		)
	}

	return (
		<View style={styles.root}>
			<View style={styles.stage}>
				<View style={styles.power}>
					<Text style={[styles.powerText, { color: theme.colors.textSecondary }]}>
						{beatPulse.enabled ? 'Visualizer on' : 'Visualizer off'}
					</Text>
					<Switch
						value={beatPulse.enabled}
						onValueChange={(enabled) => {
							haptic.medium()
							setBeatPulseConfig({ enabled })
						}}
						trackColor={{ true: theme.colors.accentPrimary, false: theme.colors.textMuted }}
						accessibilityLabel="Visualizer power"
					/>
				</View>
				<View style={styles.center}>
					{/* Visualizer sits BEHIND the album art. Only runs while this screen is on top. */}
					{beatPulse.enabled && isFocused && previewBox.width > 0 && (
						<AlbumBeatVisualizer
							albumGeometry={previewGeometry}
							albumWidth={previewBox.width}
							albumHeight={previewBox.height}
							albumBorderRadius={previewBox.borderRadius}
							isCircle={circle}
						/>
					)}
					<View onLayout={handlePreviewLayout} style={[styles.cover, circle && styles.round]}>
						{currentTrack?.artwork ? (
							<Image source={{ uri: currentTrack.artwork }} style={StyleSheet.absoluteFill} contentFit="cover" />
						) : (
							<LinearGradient
								colors={theme.colors.accentGradient as [string, string, ...string[]]}
								style={[StyleSheet.absoluteFill, styles.placeholder]}
							>
								<Ionicons name="musical-notes" size={32} color="#FFFFFF" />
							</LinearGradient>
						)}
					</View>
				</View>
			</View>

			<Segmented
				options={[
					{ id: 'look', label: 'Look' },
					{ id: 'motion', label: 'Motion' },
					{ id: 'fit', label: 'Fit' },
				]}
				value={group}
				onChange={setGroup}
			/>

			<View style={styles.pickers}>
				{GROUPS[group].map((picker) => (
					<PickerWheel key={picker.key} picker={picker} />
				))}
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	root: { flex: 1, gap: 12 },
	stage: { flex: 1 },
	power: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
	powerText: { fontSize: 13, fontWeight: '600' },
	center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	cover: { width: 128, height: 128, borderRadius: 16, overflow: 'hidden' },
	round: { borderRadius: 64 },
	placeholder: { alignItems: 'center', justifyContent: 'center' },
	pickers: { gap: 10 },
	picker: { gap: 4 },
	pickerTitle: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
	option: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6 },
	swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: '#FFFFFF' },
	optionText: { fontSize: 14, fontWeight: '700' },
})
