import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { useLayoutStore, usePillMetrics } from '../../stores/layoutStore'
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, LAYOUT_RANGES, isDefaultLayout } from '../../utils/layout'
import type { LayoutSettings } from '../../types'
import { Chips, STUDIO, Section, ToggleRow, ValueSlider } from './controls'

const percent = (v: number) => `${Math.round(v * 100)}%`

const matches = (a: LayoutSettings, b: LayoutSettings) =>
	(Object.keys(DEFAULT_LAYOUT) as (keyof LayoutSettings)[]).every((k) => a[k] === b[k])

/**
 * Sizing that sits on top of whichever theme is in use. It belongs to the app,
 * not to the draft skin, so it applies and saves straight away.
 */
export function LayoutPage() {
	const layout = useLayoutStore((s) => s.layout)
	const setLayout = useLayoutStore((s) => s.setLayout)
	const replaceLayout = useLayoutStore((s) => s.replaceLayout)
	const pill = usePillMetrics()

	return (
		<>
			<Section
				title="Layout"
				hint="Applies to every theme and saves straight away. Undo and Reset above only affect the skin."
				onReset={
					isDefaultLayout(layout)
						? undefined
						: () => {
								Haptics.selectionAsync().catch(() => {})
								replaceLayout(DEFAULT_LAYOUT)
							}
				}
			>
				<Chips
					options={LAYOUT_PRESETS.map((p) => ({ id: p.id, label: p.name }))}
					value={LAYOUT_PRESETS.find((p) => matches(layout, p.settings))?.id ?? ''}
					onChange={(id) => {
						const preset = LAYOUT_PRESETS.find((p) => p.id === id)
						if (preset) replaceLayout(preset.settings)
					}}
				/>
			</Section>

			<Section title="Pills" hint="The small buttons in Library and Smart Mix.">
				<View style={styles.pills}>
					{['Chill', 'Workout', 'Party'].map((label, i) => (
						<View
							key={label}
							style={[
								styles.pill,
								{
									paddingHorizontal: pill.paddingHorizontal,
									paddingVertical: pill.paddingVertical,
									borderRadius: pill.borderRadius,
								},
								i === 0 && styles.pillOn,
							]}
						>
							<Text style={[styles.pillText, { fontSize: pill.fontSize }, i === 0 && styles.pillTextOn]}>
								{label}
							</Text>
						</View>
					))}
				</View>
				<ValueSlider
					label="Size"
					limit={LAYOUT_RANGES.pillScale}
					step={0.05}
					format={percent}
					value={layout.pillScale}
					onChange={(v) => setLayout({ pillScale: v })}
				/>
				<ValueSlider
					label="Roundness"
					limit={LAYOUT_RANGES.pillRoundness}
					step={0.1}
					format={percent}
					value={layout.pillRoundness}
					onChange={(v) => setLayout({ pillRoundness: v })}
				/>
			</Section>

			<Section title="Cards" hint="Scales the corners and padding each theme sets under Surfaces.">
				<ValueSlider
					label="Corner scale"
					limit={LAYOUT_RANGES.cornerScale}
					step={0.1}
					format={percent}
					value={layout.cornerScale}
					onChange={(v) => setLayout({ cornerScale: v })}
				/>
				<ValueSlider
					label="Padding scale"
					limit={LAYOUT_RANGES.paddingScale}
					step={0.1}
					format={percent}
					value={layout.paddingScale}
					onChange={(v) => setLayout({ paddingScale: v })}
				/>
			</Section>

			<Section title="Tab bar">
				<ValueSlider
					label="Icon size"
					limit={LAYOUT_RANGES.tabIconSize}
					step={2}
					value={layout.tabIconSize}
					onChange={(v) => setLayout({ tabIconSize: v })}
				/>
				<ToggleRow
					label="Show labels"
					value={layout.showTabLabels}
					onChange={(v) => setLayout({ showTabLabels: v })}
				/>
			</Section>
		</>
	)
}

const styles = StyleSheet.create({
	pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 4 },
	pill: { borderWidth: 1, borderColor: STUDIO.border },
	pillOn: { backgroundColor: STUDIO.accent, borderColor: STUDIO.accent },
	pillText: { color: STUDIO.text, fontWeight: '700' },
	pillTextOn: { color: STUDIO.onAccent },
})
