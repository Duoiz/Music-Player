/**
 * Shows a canvas skin. Still layers are painted into pictures when the skin, size
 * or words change; every frame after that only moves them and draws live parts.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, PixelRatio } from 'react-native'
import { Canvas, ClipOp, Picture, Skia, createPicture, useFonts } from '@shopify/react-native-skia'
import { runOnJS, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { Orbitron_400Regular, Orbitron_600SemiBold, Orbitron_700Bold } from '@expo-google-fonts/orbitron'
import { drawFrame, type FrameSignals } from './frame'
import { prepareSkin, type Kept, type PaintContext } from './paint'
import { CANVAS, backgroundLayer, resolveLayer, type BindName, type CanvasSkin } from './types'

export interface FrameStats {
	/** frames shown during the last second */
	fps: number
	/** longest wait between two frames since the count began, in ms */
	worst: number
	/** share of frames that took longer than 25 ms */
	slowShare: number
	/** longest time spent recording one frame, in ms */
	draw: number
}

export interface SkinCanvasProps {
	skin: CanvasSkin
	width: number
	height: number
	/** what bound text layers show */
	words: Record<Exclude<BindName, ''>, string>
	playing: boolean
	/** seconds */
	position: number
	duration: number
	/** 0 to 1 */
	volume: number
	magnitudes: SharedValue<number[]>
	/** called once a second */
	onStats?: (stats: FrameStats) => void
	/** how long painting the whole skin took, in ms */
	onPrepared?: (ms: number) => void
}

const SLOW_FRAME_MS = 25

export function SkinCanvas({
	skin,
	width,
	height,
	words,
	playing,
	position,
	duration,
	volume,
	magnitudes,
	onStats,
	onPrepared,
}: SkinCanvasProps) {
	const fonts = useFonts({ Orbitron: [Orbitron_400Regular, Orbitron_600SemiBold, Orbitron_700Bold] })
	const fit = Math.min(width / CANVAS.width, height / CANVAS.height)
	// sharper than three pixels per unit costs memory without being visible
	const scale = Math.min(PixelRatio.get() * fit, 3)

	const layers = useMemo(
		() => [backgroundLayer(skin.bg), ...skin.layers.map(resolveLayer)].filter((l) => !l.hide),
		[skin]
	)
	/** pictures already painted, dropped when anything they depend on changes */
	const painted = useMemo(
		() => ({ layers, fonts, scale, kept: new Map<string, Kept>() }),
		[layers, fonts, scale]
	)

	const prepareTime = useRef<{ for: unknown; ms: number } | null>(null)
	const prepared = useMemo(() => {
		const { fonts: provider, kept } = painted
		if (!provider || painted.scale <= 0) return null
		const first = kept.size === 0
		const started = Date.now()
		const context: PaintContext = {
			sk: Skia,
			fonts: provider,
			scale: painted.scale,
			playing,
			words: (l) => (l.bind ? words[l.bind] : l.text),
		}
		const list = prepareSkin(context, painted.layers, kept)
		if (first) prepareTime.current = { for: painted, ms: Date.now() - started }
		return list
	}, [painted, playing, words])

	useEffect(() => {
		if (prepared && prepareTime.current?.for === painted) onPrepared?.(prepareTime.current.ms)
		// reported once for each fresh painting
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [painted, prepared !== null])

	const [still, setStill] = useState(false)
	useEffect(() => {
		AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {})
		const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill)
		return () => subscription.remove()
	}, [])

	const player = useSharedValue({ playing, position, duration, volume, still, at: Date.now() })
	useEffect(() => {
		player.value = { playing, position, duration, volume, still, at: Date.now() }
	}, [player, playing, position, duration, volume, still])

	const signals = useSharedValue<FrameSignals>({
		t: 0,
		bands: [],
		bass: 0,
		beat: 0,
		needle: 0,
		progress: 0,
		volume,
		playing,
		still: false,
	})
	const beatHigh = useSharedValue(false)
	const count = useSharedValue({ frames: 0, ms: 0, total: 0, slow: 0, worst: 0 })
	const drawCost = useSharedValue(0)

	// a new skin starts a fresh measurement
	useEffect(() => {
		count.value = { frames: 0, ms: 0, total: 0, slow: 0, worst: 0 }
		drawCost.value = 0
	}, [painted, count, drawCost])

	useFrameCallback((frame) => {
		'worklet'
		const step = frame.timeSincePreviousFrame ?? 16
		const dt = Math.min(step, 100) / 1000
		const bands = magnitudes.value
		const mean = (from: number, to: number) => {
			const a = Math.floor(bands.length * from)
			const b = Math.max(a + 1, Math.floor(bands.length * to))
			let sum = 0
			for (let i = a; i < b; i++) sum += bands[i] ?? 0
			return sum / (b - a)
		}
		const now = player.value
		const bass = mean(0, 0.09)
		const previous = signals.value
		let beat = Math.max(0, previous.beat - dt * 4)
		if (!beatHigh.value && bass > 0.5) {
			beatHigh.value = true
			beat = 1
		}
		if (bass < 0.38) beatHigh.value = false
		const swing = Math.max(0, Math.min(1, mean(0.5, 0.625) * 1.25))
		const seconds = now.position + (now.playing ? (Date.now() - now.at) / 1000 : 0)
		signals.value = {
			t: previous.t + dt,
			bands,
			bass,
			beat,
			needle: previous.needle + (swing - previous.needle) * 0.22,
			progress: now.duration > 0 ? Math.max(0, Math.min(1, seconds / now.duration)) : 0,
			volume: now.volume,
			playing: now.playing,
			still: now.still,
		}

		const c = count.value
		const next = {
			frames: c.frames + 1,
			ms: c.ms + step,
			total: c.total + 1,
			slow: c.slow + (step > SLOW_FRAME_MS ? 1 : 0),
			// the first frames after opening are start-up, not playback
			worst: c.total < 30 ? 0 : Math.max(c.worst, step),
		}
		if (next.ms >= 1000) {
			if (onStats)
				runOnJS(onStats)({
					fps: Math.round((next.frames * 1000) / next.ms),
					worst: Math.round(next.worst),
					slowShare: next.slow / next.total,
					draw: Math.round(drawCost.value * 10) / 10,
				})
			next.frames = 0
			next.ms = 0
		}
		count.value = next
	})

	const picture = useDerivedValue(() => {
		const now = signals.value
		const list = prepared ?? []
		const started = performance.now()
		const recorded = createPicture((canvas) => {
			canvas.save()
			canvas.scale(fit, fit)
			canvas.clipRect(Skia.XYWHRect(0, 0, CANVAS.width, CANVAS.height), ClipOp.Intersect, true)
			drawFrame(Skia, canvas, list, now)
			canvas.restore()
		})
		const spent = performance.now() - started
		if (spent > drawCost.value && now.t > 0.5) drawCost.value = spent
		return recorded
	}, [prepared, fit])

	return (
		<Canvas style={{ width: CANVAS.width * fit, height: CANVAS.height * fit }}>
			<Picture picture={picture} />
		</Canvas>
	)
}
