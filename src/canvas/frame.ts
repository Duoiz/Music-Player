/**
 * One frame of a canvas skin, drawn on the UI thread. Still layers are pictures
 * painted beforehand that are only moved here; live parts are drawn each time.
 *
 * Everything below is a worklet, and worklets are not hoisted: define a helper
 * before whatever calls it.
 */
import {
	BlurStyle,
	ClipOp,
	FilterMode,
	MipmapMode,
	PaintStyle,
	StrokeCap,
	TileMode,
	type Skia,
	type SkCanvas,
	type SkImage,
} from '@shopify/react-native-skia'
import type { Copy } from './geometry'
import type { MeterName, ReactName, SourceName } from './types'

type SkiaApi = typeof Skia

/** what the music is doing right now */
export interface FrameSignals {
	/** seconds since the screen opened */
	t: number
	bands: number[]
	bass: number
	beat: number
	/** where the needle gauge has swung to, smoothed */
	needle: number
	progress: number
	volume: number
	playing: boolean
	/** the listener asked for less motion */
	still: boolean
}

export interface MeterSpec {
	kind: MeterName
	w: number
	h: number
	count: number
	a: string
	b: string
	lightA: string
	lightB: string
	clearB: string
	sweepB: string
}

/** a layer ready to be drawn */
export interface PreparedLayer {
	key: string
	image: SkImage | null
	/** half size of the picture, including room for shadows and glow */
	hx: number
	hy: number
	/** half size of the outline itself, which "fill" reveals across */
	gx: number
	copies: Copy[]
	react: ReactName
	source: SourceName
	amt: number
	o: number
	seed: number
	meter: MeterSpec | null
}

function sourceValue(source: SourceName, s: FrameSignals): number {
	'worklet'
	if (source === 'bass') return s.bass
	if (source === 'beat') return s.beat
	if (source === 'progress') return s.progress
	if (source === 'volume') return s.volume
	return (s.t * 0.5) % 1
}

/** how a layer is moved by the music; fill is -1 when nothing is clipped */
export function layerMotion(l: PreparedLayer, seed: number, s: FrameSignals) {
	'worklet'
	const m = { rot: 0, s: 1, a: 1, fill: -1 }
	if (!l.react) return m
	const v = sourceValue(l.source, s)
	const clock = l.source === 'time'
	if (l.react === 'turn') m.rot = (v - 0.5) * l.amt * 540
	else if (l.react === 'fill') m.fill = v
	else if (l.react === 'pulse') {
		if (!s.still) m.s = 1 + (clock ? Math.sin(s.t * 3 + seed) * 0.5 + 0.5 : v) * l.amt * 0.3
	} else if (l.react === 'blink') {
		const on = clock ? (s.t * 1.4 + seed * 0.1) % 1 < 0.55 : v > 0.45
		m.a = on ? 1 : 1 - l.amt
	}
	return m
}

/** the loudness of slice i when the spectrum is cut into n slices */
function bandAt(bands: number[], i: number, n: number): number {
	'worklet'
	const from = Math.floor((i / n) * bands.length)
	const to = Math.max(from + 1, Math.floor(((i + 1) / n) * bands.length))
	let sum = 0
	for (let k = from; k < to; k++) sum += bands[k] ?? 0
	return sum / (to - from)
}

function drawBars(sk: SkiaApi, canvas: SkCanvas, m: MeterSpec, s: FrameSignals) {
	'worklet'
	const n = Math.max(3, Math.round(m.count))
	const slot = m.w / n
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	paint.setShader(
		sk.Shader.MakeLinearGradient(
			{ x: 0, y: -m.h / 2 },
			{ x: 0, y: m.h / 2 },
			[sk.Color(m.b), sk.Color(m.a)],
			null,
			TileMode.Clamp
		)
	)
	for (let i = 0; i < n; i++) {
		const height = Math.max(2, bandAt(s.bands, i, n) * m.h * 0.94)
		canvas.drawRect(sk.XYWHRect(-m.w / 2 + i * slot + slot * 0.15, m.h / 2 - height, slot * 0.7, height), paint)
	}
}

function drawRadar(sk: SkiaApi, canvas: SkCanvas, m: MeterSpec, s: FrameSignals) {
	'worklet'
	const radius = Math.min(m.w, m.h) * 0.46
	const angle = s.still ? 0 : s.t * 1.9
	const turn = Math.PI * 2
	const sweep = sk.Paint()
	sweep.setAntiAlias(true)
	sweep.setShader(
		sk.Shader.MakeSweepGradient(
			0,
			0,
			[sk.Color(m.clearB), sk.Color(m.sweepB), sk.Color(m.clearB), sk.Color(m.clearB)],
			[0, 1.5 / turn, 1.5 / turn + 0.001, 1],
			TileMode.Clamp
		)
	)
	canvas.save()
	canvas.rotate(((angle - 1.5) * 180) / Math.PI, 0, 0)
	canvas.drawCircle(0, 0, radius, sweep)
	canvas.restore()

	const line = sk.Paint()
	line.setAntiAlias(true)
	line.setStyle(PaintStyle.Stroke)
	line.setStrokeWidth(1.6)
	line.setColor(sk.Color(m.lightB))
	canvas.drawLine(0, 0, Math.cos(angle) * radius, Math.sin(angle) * radius, line)

	const blip = sk.Paint()
	blip.setAntiAlias(true)
	blip.setColor(sk.Color(m.lightA))
	const n = Math.max(3, Math.round(m.count))
	for (let i = 0; i < n && i < 14; i++) {
		const loud = bandAt(s.bands, i, n)
		if (loud <= 0.25) continue
		const at = i * 2.4
		const distance = radius * (0.2 + ((i * 37) % 70) / 100)
		const age = (((angle - at) % turn) + turn) % turn
		blip.setAlphaf(Math.max(0, Math.min(1, 1 - age / 4.5)))
		canvas.drawCircle(Math.cos(at) * distance, Math.sin(at) * distance, 1 + loud * 3.2, blip)
	}
}

function drawProgressRing(sk: SkiaApi, canvas: SkCanvas, m: MeterSpec, s: FrameSignals) {
	'worklet'
	const size = Math.min(m.w, m.h)
	const radius = size * 0.46
	const width = Math.max(2, size * 0.035)
	const path = sk.Path.Make()
	path.addArc(sk.XYWHRect(-radius, -radius, radius * 2, radius * 2), -90, s.progress * 360)
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	paint.setStyle(PaintStyle.Stroke)
	paint.setStrokeWidth(width)
	paint.setStrokeCap(StrokeCap.Round)
	paint.setColor(sk.Color(m.a))
	paint.setMaskFilter(sk.MaskFilter.MakeBlur(BlurStyle.Normal, 5, true))
	canvas.drawPath(path, paint)
	paint.setMaskFilter(null)
	canvas.drawPath(path, paint)

	const angle = -Math.PI / 2 + s.progress * Math.PI * 2
	const knob = sk.Paint()
	knob.setAntiAlias(true)
	knob.setColor(sk.Color(m.lightA))
	canvas.drawCircle(Math.cos(angle) * radius, Math.sin(angle) * radius, width * 1.35, knob)
}

function drawNeedle(sk: SkiaApi, canvas: SkCanvas, m: MeterSpec, s: FrameSignals) {
	'worklet'
	const pivot = m.h * 0.36
	const radius = Math.min(m.w * 0.46, m.h * 0.72)
	const angle = ((-137 + s.needle * 94) * Math.PI) / 180
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	paint.setColor(sk.Color('#1b1210'))
	paint.setStrokeWidth(1.8)
	paint.setStrokeCap(StrokeCap.Round)
	canvas.drawLine(0, pivot, Math.cos(angle) * radius * 1.04, pivot + Math.sin(angle) * radius * 1.04, paint)
	canvas.drawCircle(0, pivot, Math.min(m.w, m.h) * 0.045, paint)
}

export function drawFrame(sk: SkiaApi, canvas: SkCanvas, layers: PreparedLayer[], s: FrameSignals) {
	'worklet'
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	for (let n = 0; n < layers.length; n++) {
		const l = layers[n]
		for (let i = 0; i < l.copies.length; i++) {
			const copy = l.copies[i]
			const m = layerMotion(l, i + l.seed, s)
			canvas.save()
			canvas.translate(copy.x, copy.y)
			canvas.rotate(copy.r + m.rot, 0, 0)
			canvas.scale(copy.fx * m.s, copy.fy * m.s)
			if (m.fill >= 0)
				canvas.clipRect(
					sk.XYWHRect(-l.hx, -l.hy, l.hx - l.gx + l.gx * 2 * m.fill, l.hy * 2),
					ClipOp.Intersect,
					true
				)
			if (l.image) {
				paint.setAlphaf(l.o * m.a)
				canvas.drawImageRectOptions(
					l.image,
					sk.XYWHRect(0, 0, l.image.width(), l.image.height()),
					sk.XYWHRect(-l.hx, -l.hy, l.hx * 2, l.hy * 2),
					FilterMode.Linear,
					MipmapMode.None,
					paint
				)
			}
			if (l.meter) {
				if (l.meter.kind === 'bars') drawBars(sk, canvas, l.meter, s)
				else if (l.meter.kind === 'radar') drawRadar(sk, canvas, l.meter, s)
				else if (l.meter.kind === 'ring') drawProgressRing(sk, canvas, l.meter, s)
				else drawNeedle(sk, canvas, l.meter, s)
			}
			canvas.restore()
		}
	}
}
