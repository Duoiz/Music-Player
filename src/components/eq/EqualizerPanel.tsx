import React, { useEffect } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Slider } from 'react-native-awesome-slider'
import { useSharedValue } from 'react-native-reanimated'
import { useTheme } from '../ThemeProvider'
import { EqGraph } from './EqGraph'
import { useEQStore } from '../../stores/eqStore'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { EQ_PRESETS } from '../../constants/eqPresets'
import type { FxEngine } from '../../services/audioFx'

const ENGINE_NOTES: Record<FxEngine, string> = {
	dynamics: '10-band engine with limiter',
	equalizer: 'Using the phone equalizer',
	legacy: 'Basic 5-band until you install a new build',
	off: 'Sound is unchanged',
	waiting: 'Applies when a song starts',
	unavailable: "This build can't change the sound",
}

/** Equalizer: power, the draggable curve, punch and preset chips. */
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

	const punchValue = useSharedValue(punch)
	const min = useSharedValue(0)
	const max = useSharedValue(1)
	useEffect(() => {
		punchValue.value = punch
	}, [punch, punchValue])

	const accent = theme.colors.accentPrimary

	return (
		<View style={styles.container}>
			<View style={styles.powerRow}>
				<TouchableOpacity
					style={[
						styles.toggle,
						{
							backgroundColor: isEnabled ? accent : theme.colors.controlBackground,
							borderColor: isEnabled ? accent : theme.colors.divider,
							borderRadius: theme.metrics.borderRadiusSmall,
						},
					]}
					onPress={() => {
						haptic.light()
						toggleEQ()
					}}
					accessibilityRole="switch"
					accessibilityState={{ checked: isEnabled }}
				>
					<Text style={[styles.toggleText, { color: isEnabled ? theme.colors.textOnAccent : theme.colors.textPrimary }]}>
						EQ {isEnabled ? 'ON' : 'OFF'}
					</Text>
				</TouchableOpacity>
				<Text numberOfLines={2} style={[styles.engine, { color: theme.colors.textSecondary }]}>
					{ENGINE_NOTES[engine]}
				</Text>
			</View>

			<EqGraph />

			<View style={styles.punchRow}>
				<Text style={[styles.label, { color: theme.colors.textPrimary }]}>Punch</Text>
				<View style={styles.slider}>
					<Slider
						progress={punchValue}
						minimumValue={min}
						maximumValue={max}
						onSlidingComplete={setPunch}
						renderBubble={() => null}
						theme={{ minimumTrackTintColor: accent, maximumTrackTintColor: theme.colors.progressTrack }}
					/>
				</View>
				<Text style={[styles.percent, { color: theme.colors.textSecondary }]}>{Math.round(punch * 100)}%</Text>
			</View>

			<View style={styles.presets}>
				{EQ_PRESETS.map((preset) => {
					const active = activePreset === preset.id
					return (
						<TouchableOpacity
							key={preset.id}
							style={[
								styles.chip,
								{
									backgroundColor: active ? `${accent}` : theme.colors.controlBackground,
									borderColor: active ? accent : theme.colors.divider,
									borderRadius: theme.metrics.borderRadiusSmall,
								},
							]}
							onPress={() => {
								haptic.medium()
								applyPreset(preset.id)
							}}
							accessibilityState={{ selected: active }}
						>
							<Ionicons
								name={preset.icon as keyof typeof Ionicons.glyphMap}
								size={13}
								color={active ? theme.colors.textOnAccent : theme.colors.textSecondary}
							/>
							<Text
								style={[styles.chipText, { color: active ? theme.colors.textOnAccent : theme.colors.textPrimary }]}
							>
								{preset.name}
							</Text>
						</TouchableOpacity>
					)
				})}
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	container: { flex: 1, gap: 12 },
	powerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
	toggle: { paddingHorizontal: 18, paddingVertical: 9, borderWidth: 1 },
	toggleText: { fontSize: 13, fontWeight: '800', letterSpacing: 1 },
	engine: { flex: 1, fontSize: 12 },
	punchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 28 },
	label: { fontSize: 13, fontWeight: '600' },
	slider: { flex: 1, justifyContent: 'center' },
	percent: { fontSize: 12, width: 38, textAlign: 'right', fontVariant: ['tabular-nums'] },
	presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
	chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1 },
	chipText: { fontSize: 12, fontWeight: '600' },
})
