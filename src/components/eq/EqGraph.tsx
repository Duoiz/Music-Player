import React, { useMemo, useState } from 'react'
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native'
import { Canvas, Circle, LinearGradient, Path, Skia, vec } from '@shopify/react-native-skia'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS, useDerivedValue, useSharedValue } from 'react-native-reanimated'
import { useIsFocused } from 'expo-router'
import { useTheme } from '../ThemeProvider'
import { useEQStore } from '../../stores/eqStore'
import { useSpectrumData } from '../../hooks/useSpectrumData'
import { useHapticFeedback } from '../../hooks/useHapticFeedback'
import { EQ_FREQUENCY_LABELS, EQ_MAX_GAIN, EQ_MIN_GAIN } from '../../audio/eqCurve'

const SIDE = 18
const TOP = 34
const BOTTOM = 14

/** Smooth curve through the band points (Catmull-Rom converted to Béziers). */
function curvePath(points: { x: number; y: number }[], width: number) {
	const path = Skia.Path.Make()
	if (points.length === 0) return path
	path.moveTo(0, points[0].y)
	path.lineTo(points[0].x, points[0].y)
	for (let i = 0; i < points.length - 1; i++) {
		const p0 = points[i - 1] ?? points[i]
		const p1 = points[i]
		const p2 = points[i + 1]
		const p3 = points[i + 2] ?? p2
		path.cubicTo(
			p1.x + (p2.x - p0.x) / 6,
			p1.y + (p2.y - p0.y) / 6,
			p2.x - (p3.x - p1.x) / 6,
			p2.y - (p3.y - p1.y) / 6,
			p2.x,
			p2.y
		)
	}
	path.lineTo(width, points[points.length - 1].y)
	return path
}

/** Bars behind the curve showing what is playing, shaped by the current curve. */
function SpectrumBars({ width, height, color }: { width: number; height: number; color: string }) {
	const { magnitudes } = useSpectrumData(30)
	const path = useDerivedValue(() => {
		const bars = Skia.Path.Make()
		const values = magnitudes.value
		const step = width / Math.max(1, values.length)
		for (let i = 0; i < values.length; i++) {
			const barHeight = Math.max(2, (values[i] ?? 0) * height * 0.8)
			bars.addRRect(Skia.RRectXY(Skia.XYWHRect(i * step + step * 0.2, height - barHeight, step * 0.6, barHeight), 3, 3))
		}
		return bars
	}, [width, height])

	return <Path path={path} color={color} opacity={0.22} />
}

/**
 * Ten-band equalizer drawn as one curve. Drag anywhere: the nearest band
 * follows your finger.
 */
export function EqGraph() {
	const theme = useTheme()
	const haptic = useHapticFeedback()
	const isFocused = useIsFocused()
	const bands = useEQStore((s) => s.bands)
	const isEnabled = useEQStore((s) => s.isEnabled)
	const setBandGain = useEQStore((s) => s.setBandGain)

	const [size, setSize] = useState({ width: 0, height: 0 })
	const [active, setActive] = useState<number | null>(null)
	const dragging = useSharedValue(0)
	const lastGain = useSharedValue(999)

	const { width, height } = size
	const step = (width - SIDE * 2) / Math.max(1, bands.length - 1)
	const middle = TOP + (height - TOP - BOTTOM) / 2
	const reach = (height - TOP - BOTTOM) / 2

	const points = bands.map((band, i) => ({ x: SIDE + i * step, y: middle - (band.gain / EQ_MAX_GAIN) * reach }))
	const pointsKey = points.map((p) => `${p.x},${p.y}`).join(';')

	// eslint-disable-next-line react-hooks/exhaustive-deps
	const line = useMemo(() => curvePath(points, width), [pointsKey, width])
	const area = useMemo(() => {
		const filled = line.copy()
		filled.lineTo(width, middle)
		filled.lineTo(0, middle)
		filled.close()
		return filled
	}, [line, width, middle])
	const grid = useMemo(() => {
		const lines = Skia.Path.Make()
		for (const gain of [EQ_MAX_GAIN, EQ_MAX_GAIN / 2, 0, EQ_MIN_GAIN / 2, EQ_MIN_GAIN]) {
			const y = middle - (gain / EQ_MAX_GAIN) * reach
			lines.moveTo(0, y)
			lines.lineTo(width, y)
		}
		return lines
	}, [width, middle, reach])

	const select = (band: number) => {
		setActive(band)
		haptic.selection()
	}
	const change = (band: number, gain: number) => setBandGain(band, gain)
	const release = () => setActive(null)

	const gainAt = (y: number) => {
		'worklet'
		const raw = ((middle - y) / Math.max(1, reach)) * EQ_MAX_GAIN
		// half-dB steps, with a soft catch at zero
		const snapped = Math.abs(raw) < 0.8 ? 0 : Math.round(raw * 2) / 2
		return Math.max(EQ_MIN_GAIN, Math.min(EQ_MAX_GAIN, snapped))
	}

	const pan = Gesture.Pan()
		.minDistance(0)
		.onBegin((event) => {
			const band = Math.max(0, Math.min(bands.length - 1, Math.round((event.x - SIDE) / Math.max(1, step))))
			dragging.value = band
			lastGain.value = 999
			runOnJS(select)(band)
		})
		.onUpdate((event) => {
			const gain = gainAt(event.y)
			if (gain !== lastGain.value) {
				lastGain.value = gain
				runOnJS(change)(dragging.value, gain)
			}
		})
		.onFinalize(() => {
			runOnJS(release)()
		})

	const accent = theme.colors.accentPrimary
	const focused = active === null ? null : bands[active]

	return (
		<View style={styles.fill}>
			<GestureDetector gesture={pan}>
				<View
					style={[
						styles.fill,
						styles.board,
						{
							backgroundColor: theme.colors.controlBackground,
							borderColor: theme.colors.divider,
							borderRadius: theme.metrics.borderRadiusMedium,
						},
					]}
					onLayout={(e: LayoutChangeEvent) =>
						setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
					}
					accessible
					accessibilityLabel={`Equalizer curve. ${bands.map((b) => `${b.label} hertz ${b.gain} decibels`).join(', ')}`}
				>
					{width > 0 && height > 0 && (
						<Canvas style={StyleSheet.absoluteFill}>
							{isFocused && <SpectrumBars width={width} height={height} color={accent} />}
							<Path path={grid} style="stroke" strokeWidth={1} color={theme.colors.textPrimary} opacity={0.1} />
							<Path path={area} opacity={isEnabled ? 0.35 : 0.12}>
								<LinearGradient start={vec(0, TOP)} end={vec(0, height - BOTTOM)} colors={[accent, 'transparent', accent]} />
							</Path>
							<Path
								path={line}
								style="stroke"
								strokeWidth={3}
								strokeJoin="round"
								color={accent}
								opacity={isEnabled ? 1 : 0.4}
							/>
							{points.map((p, i) => (
								<React.Fragment key={bands[i].label}>
									<Circle cx={p.x} cy={p.y} r={active === i ? 12 : 6} color="#FFFFFF" />
									<Circle cx={p.x} cy={p.y} r={active === i ? 8 : 4} color={accent} />
								</React.Fragment>
							))}
						</Canvas>
					)}
					<Text style={[styles.readout, { color: theme.colors.textPrimary }]} pointerEvents="none">
						{focused
							? `${EQ_FREQUENCY_LABELS[active as number]} Hz   ${focused.gain > 0 ? '+' : ''}${focused.gain} dB`
							: isEnabled
								? 'Drag the curve'
								: 'Off. Drag to switch on'}
					</Text>
				</View>
			</GestureDetector>
			<View style={styles.zones}>
				{['Bass', 'Mids', 'Treble'].map((zone) => (
					<Text key={zone} style={[styles.zone, { color: theme.colors.textSecondary }]}>
						{zone}
					</Text>
				))}
			</View>
		</View>
	)
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	board: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
	readout: { position: 'absolute', top: 10, alignSelf: 'center', fontSize: 13, fontWeight: '700' },
	zones: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 6 },
	zone: { fontSize: 12, fontWeight: '600' },
})
