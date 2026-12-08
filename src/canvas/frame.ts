/**
 * One frame of a canvas skin, drawn on the UI thread. Still layers are pictures
 * painted beforehand that are only moved here; live parts are drawn each time.
 *
 * Everything below is a worklet, and worklets are not hoisted: define a helper
 * before whatever calls it.
 */
import {
	BlendMode,
	ClipOp,
	FilterMode,
	MipmapMode,
	PaintStyle,
	StrokeCap,
	StrokeJoin,
	type Skia,
	type SkCanvas,
	type SkImage,
	type SkMaskFilter,
	type SkPaint,
	type SkPath,
	type SkShader,
} from '@shopify/react-native-skia'
import type { LayerAdjust } from './contract'
import { copiesOf, type Copy, type Placement } from './geometry'
import { meanBand, type FrameSignals } from './signals'
import type { MeterName, ReactName, SourceName } from './types'

export type { FrameSignals } from './signals'

type SkiaApi = typeof Skia

/** a live part with everything that can be made ready before the first frame */
export interface MeterSpec {
	kind: MeterName
	w: number
	h: number
	/** how many bars, dots or points */
	n: number
	/** the count as set, which a tape reel reads as left or right */
	count: number
	/** odd needle gauges follow the voice, even ones the bass */
	odd: boolean
	a: string
	b: string
	lightA: string
	paleA: string
	lightB: string
	/** the gradient or sweep the part is filled with */
	shader: SkShader | null
	/** soft round lights, one unit across */
	orbs: SkShader[]
	blur: SkMaskFilter | null
	/** the outline the part is kept inside */
	clip: SkPath | null
	/** colours worked out once, per row or per line */
	colors: string[]
	/** random numbers worked out once */
	random: number[]
	/** the turning hub of a tape reel */
	hub: SkImage | null
}

/** the light a layer gives off when the music lights it up */
export interface Halo {
	image: SkImage
	hx: number
	hy: number
}

/** a layer ready to be drawn */
export interface PreparedLayer {
	key: string
	image: SkImage | null
	/** half size of the picture, including room for shadows and glow */
	hx: number
	hy: number
	/** half width of the outline itself, which "fill" reveals across */
	gx: number
	place: Placement
	copies: Copy[]
	react: ReactName
	source: SourceName
	amt: number
	o: number
	blend: BlendMode
	seed: number
	halo: Halo | null
	meter: MeterSpec | null
}

/** paints and a path reused by every live part in a frame */
interface Tools {
	fill: SkPaint
	line: SkPaint
	path: SkPath
}

const TAU = Math.PI * 2

function limit(v: number, a: number, b: number): number {
	'worklet'
	return v < a ? a : v > b ? b : v
}

function sourceValue(source: SourceName, s: FrameSignals): number {
	'worklet'
	if (source === 'bass') return s.bass
	if (source === 'mid') return s.mid
	if (source === 'treble') return s.treble
	if (source === 'beat') return s.beat
	if (source === 'progress') return s.progress
	if (source === 'volume') return s.volume
	return (s.t * 0.5) % 1
}

/** how a copy of a layer is moved by the music; fill is -1 when nothing is clipped */
export function layerMotion(l: PreparedLayer, seed: number, s: FrameSignals) {
	'worklet'
	const m = { dx: 0, dy: 0, rot: 0, s: 1, sy: 1, a: 1, glow: 0, fill: -1 }
	if (!l.react) return m
	const v = sourceValue(l.source, s)
	const k = l.amt
	const clock = l.source === 'time'
	const t = s.t
	const wave = Math.sin(t * 3 + seed) * 0.5 + 0.5
	if (l.react === 'spin') {
		if (!s.still) m.rot = clock ? (s.playing ? t * k * 160 : 0) : v * k * 360
	} else if (l.react === 'turn') m.rot = (v - 0.5) * k * 540
	else if (l.react === 'slide') m.dx = (v - 0.5) * k * 600
	else if (l.react === 'fill') m.fill = limit(v, 0, 1)
	else if (l.react === 'pulse') {
		if (!s.still) m.s = 1 + (clock ? wave : v) * k * 0.3
	} else if (l.react === 'flicker') {
		if (!s.still) {
			const f = Math.sin(t * 23 + seed * 7) * 0.5 + Math.sin(t * 37 + seed * 3) * 0.5
			m.a = 1 - k * 0.35 * Math.abs(f)
			m.sy = 1 + f * k * 0.12 + v * k * 0.22
			m.s = 1 + v * k * 0.08
		}
	} else if (l.react === 'bob') {
		if (!s.still) m.dy = Math.sin(t * 1.8 + seed * 1.7) * k * 14 - (clock ? 0 : v * k * 10)
	} else if (l.react === 'sway') {
		if (!s.still) m.rot = Math.sin(t * TAU * 0.98 + seed * 0.4) * k * 26 * (clock ? 1 : 0.3 + v)
	} else if (l.react === 'shake') {
		if (!s.still) {
			const q = Math.max(0, (clock ? Math.abs(Math.sin(t * 5)) : v) - 0.45) * k * 18
			m.dx = Math.sin(t * 91 + seed) * q
			m.dy = Math.cos(t * 77 + seed) * q
		}
	} else if (l.react === 'glow') m.glow = (clock ? wave : v) * k
	else if (l.react === 'blink') {
		const on = clock ? (t * 1.4 + seed * 0.1) % 1 < 0.55 : v > 0.45
		m.a = on ? 1 : 1 - k
	}
	return m
}

/* ---------- drawing helpers ---------- */

function solid(sk: SkiaApi, tools: Tools, color: string, alpha: number): SkPaint {
	'worklet'
	const p = tools.fill
	p.setShader(null)
	p.setMaskFilter(null)
	p.setColor(sk.Color(color))
	p.setAlphaf(limit(alpha, 0, 1))
	return p
}

function shaded(sk: SkiaApi, tools: Tools, shader: SkShader | null, alpha: number): SkPaint {
	'worklet'
	const p = solid(sk, tools, '#ffffff', alpha)
	p.setShader(shader)
	return p
}

function pen(sk: SkiaApi, tools: Tools, color: string, alpha: number, width: number): SkPaint {
	'worklet'
	const p = tools.line
	p.setShader(null)
	p.setMaskFilter(null)
	p.setColor(sk.Color(color))
	p.setAlphaf(limit(alpha, 0, 1))
	p.setStrokeWidth(width)
	return p
}

function dot(canvas: SkCanvas, paint: SkPaint, x: number, y: number, r: number) {
	'worklet'
	canvas.drawCircle(x, y, Math.max(0.3, r), paint)
}

/** a soft light, from a paint holding a gradient one unit across */
function orb(canvas: SkCanvas, paint: SkPaint, x: number, y: number, r: number) {
	'worklet'
	const radius = Math.max(1, r)
	canvas.save()
	canvas.translate(x, y)
	canvas.scale(radius, radius)
	canvas.drawCircle(0, 0, 1, paint)
	canvas.restore()
}

/** the loudness of slice i when the spectrum is cut into n slices */
function bandAt(bands: number[], i: number, n: number): number {
	'worklet'
	return meanBand(bands, i / n, (i + 1) / n)
}

/* ---------- live parts ---------- */

function drawBars(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const slot = m.w / m.n
	const paint = shaded(sk, tools, m.shader, al)
	for (let i = 0; i < m.n; i++) {
		const height = Math.max(2, bandAt(s.bands, i, m.n) * m.h * 0.94)
		canvas.drawRect(
			sk.XYWHRect(-m.w / 2 + i * slot + slot * 0.15, m.h / 2 - height, slot * 0.7, height),
			paint,
		)
	}
}

function drawPixels(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const slot = m.w / m.n
	const size = Math.max(3, slot * 0.8)
	const paint = solid(sk, tools, m.a, al)
	for (let i = 0; i < m.n; i++) {
		const rows = Math.round((bandAt(s.bands, i, m.n) * m.h) / (size + 1.5))
		for (let k = 0; k < rows; k++) {
			paint.setAlphaf(limit(al * (0.45 + (0.55 * k) / Math.max(1, rows)), 0, 1))
			canvas.drawRect(
				sk.XYWHRect(
					-m.w / 2 + i * slot + slot * 0.1,
					m.h / 2 - (k + 1) * (size * 0.62 + 1.5),
					size,
					size * 0.62,
				),
				paint,
			)
		}
	}
}

function drawDots(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const slot = m.w / m.n
	const rows = m.colors.length
	const loud: number[] = []
	for (let i = 0; i < m.n; i++) loud.push(bandAt(s.bands, i, m.n) * rows)
	const paint = solid(sk, tools, m.a, al)
	// only the lit dots; the unlit ones are part of the picture underneath
	for (let k = 0; k < rows; k++) {
		paint.setColor(sk.Color(m.colors[k]))
		paint.setAlphaf(al)
		for (let i = 0; i < m.n; i++)
			if (k < loud[i])
				dot(
					canvas,
					paint,
					-m.w / 2 + (i + 0.5) * slot,
					m.h / 2 - ((k + 0.5) * m.h) / rows,
					slot * 0.28,
				)
	}
}

function drawVoice(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const lines = m.colors.length
	const slices = Math.min(64, lines)
	const paint = pen(sk, tools, m.a, al, 1.8)
	for (let i = 0; i < lines; i++) {
		const u = i / lines
		const loud = bandAt(s.bands, Math.floor(u * slices), slices)
		const reach = Math.max(
			1,
			loud *
				(0.55 + 0.45 * Math.abs(Math.sin(i * 1.9 + s.t * 7))) *
				Math.sin(Math.PI * u) *
				m.h *
				0.5,
		)
		paint.setColor(sk.Color(m.colors[i]))
		paint.setAlphaf(al)
		canvas.drawLine(-m.w / 2 + u * m.w, -reach, -m.w / 2 + u * m.w, reach, paint)
	}
}

function drawScope(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const loud: number[] = []
	for (let i = 0; i < 24; i++) loud.push(bandAt(s.bands, i, 24))
	for (let pass = 0; pass < 2; pass++) {
		const offset = pass === 0 ? 1.7 : 0
		const points: { x: number; y: number }[] = []
		for (let i = 0; i <= 90; i++) {
			const u = i / 90
			const a = loud[Math.min(23, Math.floor(u * 24))]
			points.push({
				x: -m.w / 2 + u * m.w,
				y: Math.sin(u * 22 + s.t * 6 + offset) * a * m.h * 0.42 * Math.sin(Math.PI * u),
			})
		}
		tools.path.reset()
		tools.path.addPoly(points, false)
		canvas.drawPath(tools.path, pen(sk, tools, pass === 0 ? m.b : m.a, al, pass === 0 ? 1.2 : 2.4))
	}
}

function drawRadar(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const radius = Math.min(m.w, m.h) * 0.46
	const angle = s.still ? 0 : s.t * 1.9
	canvas.save()
	canvas.rotate(((angle - 1.5) * 180) / Math.PI, 0, 0)
	canvas.drawCircle(0, 0, radius, shaded(sk, tools, m.shader, al))
	canvas.restore()
	canvas.drawLine(
		0,
		0,
		Math.cos(angle) * radius,
		Math.sin(angle) * radius,
		pen(sk, tools, m.lightB, al, 1.6),
	)
	const blip = solid(sk, tools, m.lightA, al)
	for (let i = 0; i < m.n && i < 14; i++) {
		const loud = bandAt(s.bands, i, m.n)
		if (loud <= 0.25) continue
		const at = i * 2.4
		const distance = radius * (0.2 + ((i * 37) % 70) / 100)
		const age = (((angle - at) % TAU) + TAU) % TAU
		blip.setAlphaf(al * limit(1 - age / 4.5, 0, 1))
		dot(canvas, blip, Math.cos(at) * distance, Math.sin(at) * distance, 1 + loud * 3.2)
	}
}

function drawNeedle(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const pivot = m.h * 0.36
	const radius = Math.min(m.w * 0.46, m.h * 0.72)
	const swing = m.odd ? s.voiceNeedle : s.bassNeedle
	const angle = ((-137 + swing * 94) * Math.PI) / 180
	canvas.drawLine(
		0,
		pivot,
		Math.cos(angle) * radius * 1.04,
		pivot + Math.sin(angle) * radius * 1.04,
		pen(sk, tools, '#1b1210', al, 1.8),
	)
	dot(canvas, solid(sk, tools, '#1b1210', al), 0, pivot, Math.min(m.w, m.h) * 0.045)
}

function drawReel(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const size = Math.min(m.w, m.h)
	const right = m.count % 2 === 1
	// tape winds from one reel to the other as the song goes
	const wound = size * (0.24 + 0.24 * (right ? s.progress : 1 - s.progress))
	dot(canvas, solid(sk, tools, m.b, al), 0, 0, wound)
	const groove = pen(sk, tools, '#ffffff', al * 0.07, 0.7)
	for (let r = size * 0.2; r < wound; r += 2.4) canvas.drawCircle(0, 0, r, groove)
	if (!m.hub) return
	const half = size * 0.34
	canvas.save()
	if (s.playing && !s.still) canvas.rotate((s.t * 2.2 * 180) / Math.PI, 0, 0)
	canvas.drawImageRectOptions(
		m.hub,
		sk.XYWHRect(0, 0, m.hub.width(), m.hub.height()),
		sk.XYWHRect(-half, -half, half * 2, half * 2),
		FilterMode.Linear,
		MipmapMode.None,
		solid(sk, tools, '#ffffff', al),
	)
	canvas.restore()
}

function drawProgressRing(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const size = Math.min(m.w, m.h)
	const radius = size * 0.46
	const width = Math.max(2, size * 0.035)
	const angle = -Math.PI / 2 + s.progress * Math.PI * 2
	const kx = Math.cos(angle) * radius
	const ky = Math.sin(angle) * radius
	tools.path.reset()
	tools.path.addArc(sk.XYWHRect(-radius, -radius, radius * 2, radius * 2), -90, s.progress * 360)
	const line = pen(sk, tools, m.a, al, width)
	line.setMaskFilter(m.blur)
	canvas.drawPath(tools.path, line)
	line.setMaskFilter(null)
	canvas.drawPath(tools.path, line)
	const knob = solid(sk, tools, m.a, al)
	knob.setMaskFilter(m.blur)
	dot(canvas, knob, kx, ky, width * 1.35)
	dot(canvas, solid(sk, tools, m.lightA, al), kx, ky, width * 1.35)
}

function drawLine(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const sparks = m.kind === 'sparks'
	const width = sparks ? 2.5 : Math.max(2, Math.min(m.h * 0.4, 8))
	const base = sparks ? m.h * 0.3 : 0
	const from = -m.w / 2 + width
	const at = from + (m.w - 2 * width) * s.progress
	const done = pen(sk, tools, '#ffffff', al, width)
	done.setShader(m.shader)
	canvas.drawLine(from, base, at, base, done)
	if (!sparks) {
		dot(canvas, solid(sk, tools, m.paleA, al), at, base, width * 1.05)
		return
	}
	// embers rise from the part already played, higher towards its end
	const glow = tools.fill
	glow.setBlendMode(BlendMode.Plus)
	const paint = solid(sk, tools, m.a, al)
	const colors = [sk.Color(m.a), sk.Color(m.paleA)]
	const particles = m.random.length / 3
	for (let i = 0; i < particles; i++) {
		const u = m.random[i * 3]
		const phase = (m.random[i * 3 + 1] + s.t * (s.still ? 0 : m.random[i * 3 + 2])) % 1
		const x = from + (at - from) * u
		const height = s.bass * m.h * 0.75 * (0.25 + 0.75 * u * u)
		paint.setColor(colors[i % 3 ? 0 : 1])
		paint.setAlphaf(limit(al * (1 - phase), 0, 1))
		dot(canvas, paint, x + Math.sin(phase * 9 + i) * 3, base - phase * height, (1 - phase) * 2.4)
	}
	orb(canvas, shaded(sk, tools, m.orbs[0], al), at, base, 10 + s.bass * 14)
	glow.setBlendMode(BlendMode.SrcOver)
}

function drawNeural(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const n = m.n
	const t = s.t
	const r = m.random
	const reach = Math.min(m.w, m.h) * 0.55
	const xs: number[] = []
	const ys: number[] = []
	const loud: number[] = []
	for (let i = 0; i < n; i++) {
		xs.push(-m.w / 2 + r[i * 4] * m.w + Math.sin(t * (0.3 + r[i * 4 + 1])) * 4)
		ys.push(-m.h / 2 + r[i * 4 + 2] * m.h + Math.cos(t * (0.3 + r[i * 4 + 3])) * 4)
		loud.push(bandAt(s.bands, i, n))
	}
	tools.fill.setBlendMode(BlendMode.Plus)
	tools.line.setBlendMode(BlendMode.Plus)
	const nerve = pen(sk, tools, m.a, al, 0.9)
	const pulse = solid(sk, tools, m.b, al)
	for (let i = 0; i < n; i++)
		for (let j = i + 1; j < n; j++) {
			const d = Math.hypot(xs[i] - xs[j], ys[i] - ys[j])
			if (d >= reach) continue
			nerve.setAlphaf(limit(al * (0.12 + 0.45 * loud[i] * (1 - d / reach)), 0, 1))
			tools.path.reset()
			tools.path.moveTo(xs[i], ys[i])
			tools.path.quadTo(
				(xs[i] + xs[j]) / 2 + Math.sin(i + t) * 14,
				(ys[i] + ys[j]) / 2 + Math.cos(j + t) * 14,
				xs[j],
				ys[j],
			)
			canvas.drawPath(tools.path, nerve)
			if ((i + j) % 7 === 0) {
				const u = (t * 0.7 + i * 0.13) % 1
				dot(canvas, pulse, xs[i] + (xs[j] - xs[i]) * u, ys[i] + (ys[j] - ys[i]) * u, 1.5)
			}
		}
	for (let i = 0; i < n; i++) {
		orb(canvas, shaded(sk, tools, m.orbs[i % 3 ? 0 : 1], al), xs[i], ys[i], 5 + loud[i] * 16)
		dot(canvas, solid(sk, tools, '#ffffff', al), xs[i], ys[i], 1 + loud[i] * 2.2)
	}
	tools.fill.setBlendMode(BlendMode.SrcOver)
	tools.line.setBlendMode(BlendMode.SrcOver)
}

function drawSpiral(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const size = Math.min(m.w, m.h)
	const loud: number[] = []
	for (let i = 0; i < 48; i++) loud.push(bandAt(s.bands, i, 48))
	const points: { x: number; y: number }[] = []
	for (let i = 0; i < 260; i++) {
		const u = i / 260
		const a = u * TAU * 3.2 + (s.still ? 0 : s.t * 0.6)
		const r = size * 0.06 + u * size * 0.42 + loud[i % 48] * size * 0.05 * Math.sin(i * 0.9)
		points.push({ x: Math.cos(a) * r, y: Math.sin(a) * r })
	}
	tools.path.reset()
	tools.path.addPoly(points, false)
	const line = pen(sk, tools, '#ffffff', al, 2)
	line.setShader(m.shader)
	canvas.drawPath(tools.path, line)
}

function drawOrbit(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	const size = Math.min(m.w, m.h)
	for (let i = 0; i < 5; i++) {
		const radius = size * (0.12 + i * 0.085)
		const a = (s.still ? 0 : s.t * (1.3 - i * 0.2)) + i * 1.7
		const loud = bandAt(s.bands, i, 8)
		const x = Math.cos(a) * radius
		const y = Math.sin(a) * radius
		orb(canvas, shaded(sk, tools, m.orbs[0], al), x, y, 5 + loud * 10)
		dot(canvas, solid(sk, tools, m.lightA, al), x, y, 1.8 + loud * 3)
	}
	orb(canvas, shaded(sk, tools, m.orbs[1], al), 0, 0, size * 0.14 + s.bass * size * 0.08)
}

function drawMeter(
	sk: SkiaApi,
	canvas: SkCanvas,
	tools: Tools,
	m: MeterSpec,
	s: FrameSignals,
	al: number,
) {
	'worklet'
	if (m.clip) {
		canvas.save()
		canvas.clipPath(m.clip, ClipOp.Intersect, true)
	}
	if (m.kind === 'bars') drawBars(sk, canvas, tools, m, s, al)
	else if (m.kind === 'pixels') drawPixels(sk, canvas, tools, m, s, al)
	else if (m.kind === 'dots') drawDots(sk, canvas, tools, m, s, al)
	else if (m.kind === 'mirror') drawVoice(sk, canvas, tools, m, s, al)
	else if (m.kind === 'line') drawScope(sk, canvas, tools, m, s, al)
	else if (m.kind === 'radar') drawRadar(sk, canvas, tools, m, s, al)
	else if (m.kind === 'vu') drawNeedle(sk, canvas, tools, m, s, al)
	else if (m.kind === 'reel') drawReel(sk, canvas, tools, m, s, al)
	else if (m.kind === 'ring') drawProgressRing(sk, canvas, tools, m, s, al)
	else if (m.kind === 'bar' || m.kind === 'sparks') drawLine(sk, canvas, tools, m, s, al)
	else if (m.kind === 'neural') drawNeural(sk, canvas, tools, m, s, al)
	else if (m.kind === 'spiral') drawSpiral(sk, canvas, tools, m, s, al)
	else if (m.kind === 'orbit') drawOrbit(sk, canvas, tools, m, s, al)
	if (m.clip) canvas.restore()
}

/* ---------- the whole frame ---------- */

/** where a layer being dragged will land; mirrors transformLayers in edit.ts */
function adjusted(p: Placement, a: LayerAdjust): Placement {
	'worklet'
	const turn = (a.rotate * Math.PI) / 180
	const cos = Math.cos(turn) * a.scale
	const sin = Math.sin(turn) * a.scale
	const px = p.x - a.cx
	const py = p.y - a.cy
	return {
		x: a.cx + px * cos - py * sin + a.dx,
		y: a.cy + px * sin + py * cos + a.dy,
		r: p.r + a.rotate,
		flip: p.flip,
		repeat: p.repeat,
		copies: p.copies,
		spread: p.spread * a.scale,
		stepX: p.stepX * a.scale,
		stepY: p.stepY * a.scale,
		turnCopies: p.turnCopies,
	}
}

/** true when something in these layers changes from one frame to the next */
export function isMoving(layers: PreparedLayer[]): boolean {
	'worklet'
	for (let i = 0; i < layers.length; i++) if (layers[i].react || layers[i].meter) return true
	return false
}

export function drawFrame(
	sk: SkiaApi,
	canvas: SkCanvas,
	layers: PreparedLayer[],
	s: FrameSignals,
	/** a drag still under way */
	adjust?: LayerAdjust | null,
) {
	'worklet'
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	let tools: Tools | null = null
	for (let n = 0; n < layers.length; n++) {
		const l = layers[n]
		let copies = l.copies
		let grow = 1
		if (adjust && adjust.ids.indexOf(l.key) >= 0) {
			copies = copiesOf(adjusted(l.place, adjust))
			grow = adjust.scale
		}
		for (let i = 0; i < copies.length; i++) {
			const copy = copies[i]
			const m = layerMotion(l, i + l.seed, s)
			const alpha = limit(l.o * m.a, 0, 1)
			if (alpha <= 0) continue
			canvas.save()
			canvas.translate(copy.x + m.dx, copy.y + m.dy)
			canvas.rotate(copy.r + m.rot, 0, 0)
			canvas.scale(copy.fx * m.s * grow, copy.fy * m.s * m.sy * grow)
			if (m.fill >= 0)
				canvas.clipRect(
					sk.XYWHRect(-l.hx, -l.hy, l.hx - l.gx + l.gx * 2 * m.fill, l.hy * 2),
					ClipOp.Intersect,
					true,
				)
			paint.setBlendMode(l.blend)
			if (l.halo && m.glow > 0.02) {
				// the halo is painted once at full strength and faded to suit
				paint.setAlphaf(alpha * limit(m.glow / (Math.min(1, Math.abs(l.amt)) * 0.45 + 0.001), 0, 1))
				const h = l.halo
				canvas.drawImageRectOptions(
					h.image,
					sk.XYWHRect(0, 0, h.image.width(), h.image.height()),
					sk.XYWHRect(-h.hx, -h.hy, h.hx * 2, h.hy * 2),
					FilterMode.Linear,
					MipmapMode.None,
					paint,
				)
			}
			if (l.image) {
				paint.setAlphaf(alpha)
				canvas.drawImageRectOptions(
					l.image,
					sk.XYWHRect(0, 0, l.image.width(), l.image.height()),
					sk.XYWHRect(-l.hx, -l.hy, l.hx * 2, l.hy * 2),
					FilterMode.Linear,
					MipmapMode.None,
					paint,
				)
			}
			if (l.meter) {
				if (!tools) {
					const fill = sk.Paint()
					fill.setAntiAlias(true)
					const line = sk.Paint()
					line.setAntiAlias(true)
					line.setStyle(PaintStyle.Stroke)
					line.setStrokeCap(StrokeCap.Round)
					line.setStrokeJoin(StrokeJoin.Round)
					tools = { fill, line, path: sk.Path.Make() }
				}
				const blended = l.blend !== BlendMode.SrcOver
				if (blended) {
					paint.setAlphaf(1)
					canvas.saveLayer(paint)
				}
				drawMeter(sk, canvas, tools, l.meter, s, alpha)
				if (blended) canvas.restore()
			}
			canvas.restore()
		}
	}
}
