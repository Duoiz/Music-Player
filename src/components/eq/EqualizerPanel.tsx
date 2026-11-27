import React, { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { Slider } from 'react-native-awesome-slider'
import { useSharedValue } from 'react-native-reanimated'
import { useTheme } from '../ThemeProvider'
import { GlassCard } from '../GlassCard'
import { Segmented } from '../kit/Segmented'
import { ChoiceRow, Choice } from '../kit/ChoiceRow'
import { EqGraph } from './EqGraph'
import { useEQStore } from '../../stores/eqStore'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { EQ_PRESETS, EQ_PRESET_GROUPS, EqPresetGroup } from '../../constants/eqPresets'
import type { FxEngine } from '../../services/audioFx'

const ENGINE_NOTES: Record<FxEngine, string> = {
	dynamics: '10-band engine with limiter',
	equalizer: 'Using the phone equalizer',
	legacy: 'Basic 5-band. Install a new build for the full engine',
	off: 'Sound is unchanged',
	waiting: 'Applies when a song starts',
	unavailable: "This build can't change the sound",
}

const groupOf = (presetId: string): EqPresetGroup['id'] =>
	EQ_PRESET_GROUPS.find((g) => g.presets.some((p) => p.id === presetId))?.id ?? 'low'

/** Equalizer in three blocks: power and punch, the curve, and presets. */
export function EqualizerPanel() {
	const theme = useTheme()
	const haptic = useHapticFeedback()
	const isEnabled = useEQStore((s) => s.isEnabled)
	const activePreset = useEQStore((s) => s.activePreset)
	const punch = useEQStore((s) => s.punch)
	const engine = useEQStore((s) => s.engine)
	const toggleEQ = useEQStore((s) => s.toggleEQ)
	const setPunch = useEQStore((s) => s.setPunch)
	const applyPreset = useEQStore((s) => s.applyPreset)
	const resetEQ = useEQStore((s) => s.resetEQ)

	const [group, setGroup] = useState<EqPresetGroup['id']>(() => groupOf(activePreset))

	const punchValue = useSharedValue(punch)
	const min = useSharedValue(0)
	const max = useSharedValue(1)
	useEffect(() => {
		punchValue.value = punch
	}, [punch, punchValue])

	const presetName = EQ_PRESETS.find((p) => p.id === activePreset)?.name ?? 'Custom'
	const choices: Choice<string>[] = (EQ_PRESET_GROUPS.find((g) => g.id === group)?.presets ?? []).map((p) => ({
		id: p.id,
		label: p.name,
		icon: p.icon as Choice<string>['icon'],
	}))

	return (
		<View style={styles.fill}>
			<GlassCard intensity="light" style={styles.card}>
				<View style={styles.powerRow}>
					<View style={styles.powerText}>
						<Text style={[styles.preset, { color: theme.colors.textPrimary }]}>
							{isEnabled ? presetName : 'Equalizer off'}
						</Text>
						<Text numberOfLines={1} style={[styles.engine, { color: theme.colors.textSecondary }]}>
							{ENGINE_NOTES[engine]}
						</Text>
					</View>
					{activePreset !== 'flat' && (
						<Pressable
							onPress={() => {
								haptic.light()
								resetEQ()
							}}
							hitSlop={10}
							accessibilityLabel="Reset to flat"
						>
							<Text style={[styles.reset, { color: theme.colors.accentPrimary }]}>Flat</Text>
						</Pressable>
					)}
					<Switch
						value={isEnabled}
						onValueChange={() => {
							haptic.medium()
							toggleEQ()
						}}
						trackColor={{ true: theme.colors.accentPrimary, false: theme.colors.textMuted }}
						accessibilityLabel="Equalizer power"
					/>
				</View>
				<View style={styles.punchRow}>
					<Text style={[styles.punchLabel, { color: theme.colors.textPrimary }]}>Punch</Text>
					<View style={styles.slider}>
						<Slider
							progress={punchValue}
							minimumValue={min}
							maximumValue={max}
							onSlidingComplete={setPunch}
							renderBubble={() => null}
							theme={{
								minimumTrackTintColor: theme.colors.accentPrimary,
								maximumTrackTintColor: theme.colors.progressTrack,
							}}
						/>
					</View>
					<Text style={[styles.punchValue, { color: theme.colors.textSecondary }]}>{Math.round(punch * 100)}%</Text>
				</View>
			</GlassCard>

			<EqGraph />

			<View style={styles.presets}>
				<Segmented
					options={EQ_PRESET_GROUPS.map((g) => ({ id: g.id, label: g.name }))}
					value={group}
					onChange={setGroup}
				/>
				<ChoiceRow choices={choices} value={isEnabled ? activePreset : null} onSelect={applyPreset} />
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1, gap: 12 },
	card: { padding: 0 },
	powerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
	powerText: { flex: 1 },
	preset: { fontSize: 18, fontWeight: '800' },
	engine: { fontSize: 12, marginTop: 2 },
	reset: { fontSize: 14, fontWeight: '700' },
	punchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, height: 32 },
	punchLabel: { fontSize: 13, fontWeight: '600' },
	slider: { flex: 1, justifyContent: 'center' },
	punchValue: { fontSize: 12, width: 38, textAlign: 'right', fontVariant: ['tabular-nums'] },
	presets: { gap: 10 },
})
