/**
 * Paints a still layer into a picture, once. The frame loop then only moves it.
 * Skia is passed in, so the same code can be checked outside the app.
 */
import {
	AlphaType,
	BlendMode,
	BlurStyle,
	ClipOp,
	ColorType,
	FillType,
	FilterMode,
	MipmapMode,
	PaintStyle,
	StrokeJoin,
	TextAlign,
	TileMode,
	type Skia,
	type SkCanvas,
	type SkImage,
	type SkPaint,
	type SkParagraph,
	type SkPath,
	type SkShader,
	type SkTypefaceFontProvider,
} from '@shopify/react-native-skia'
import { darken, lighten, rgba, seeded } from './color'
import { drawFrame, type FrameSignals, type MeterSpec, type PreparedLayer } from './frame'
import { copiesOf, outlineOf, type Outline } from './geometry'
import { CANVAS, type CanvasLayer } from './types'

type SkiaApi = typeof Skia

export interface PaintContext {
	sk: SkiaApi
	fonts: SkTypefaceFontProvider
	/** pixels per canvas unit */
	scale: number
	playing: boolean
	/** the words a bound text layer shows right now */
	words: (layer: CanvasLayer) => string
	/** families tried after the layer's own, for letters it lacks */
	fallbackFamilies?: string[]
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

const solid = (sk: SkiaApi, color: string): SkPaint => {
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	paint.setColor(sk.Color(color))
	return paint
}

const stroked = (sk: SkiaApi, color: string, width: number): SkPaint => {
	const paint = solid(sk, color)
	paint.setStyle(PaintStyle.Stroke)
	paint.setStrokeWidth(width)
	return paint
}

const shaded = (sk: SkiaApi, shader: SkShader): SkPaint => {
	const paint = sk.Paint()
	paint.setAntiAlias(true)
	paint.setShader(shader)
	return paint
}

const blurred = (sk: SkiaApi, color: string, blur: number): SkPaint => {
	const paint = solid(sk, color)
	if (blur > 0) paint.setMaskFilter(sk.MaskFilter.MakeBlur(BlurStyle.Normal, blur / 2, true))
	return paint
}

/** a gradient across a box, at an angle in degrees */
const linear = (
	sk: SkiaApi,
	x: number,
	y: number,
	w: number,
	h: number,
	angle: number,
	stops: [number, string][]
): SkPaint => {
	const a = (angle * Math.PI) / 180
	const cx = x + w / 2
	const cy = y + h / 2
	const k = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2
	return shaded(
		sk,
		sk.Shader.MakeLinearGradient(
			{ x: cx - Math.cos(a) * k, y: cy - Math.sin(a) * k },
			{ x: cx + Math.cos(a) * k, y: cy + Math.sin(a) * k },
			stops.map(([, c]) => sk.Color(c)),
			stops.map(([o]) => o),
			TileMode.Clamp
		)
	)
}

/** a soft round patch of light or shade */
const orb = (sk: SkiaApi, canvas: SkCanvas, x: number, y: number, r: number, color: string, alpha: number) => {
	const radius = Math.max(1, r)
	const shader = sk.Shader.MakeRadialGradient(
		{ x, y },
		radius,
		[sk.Color(rgba(color, alpha)), sk.Color(rgba(color, 0))],
		null,
		TileMode.Clamp
	)
	canvas.drawCircle(x, y, radius, shaded(sk, shader))
}

const NOISE_SIZE = 192
let noise: { sk: SkiaApi; image: SkImage } | null = null

function noiseImage(sk: SkiaApi): SkImage {
	if (noise?.sk === sk) return noise.image
	const bytes = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4)
	const random = seeded(41)
	for (let i = 0; i < bytes.length; i += 4) {
		const v = Math.floor(random() * 255)
		bytes[i] = bytes[i + 1] = bytes[i + 2] = v
		bytes[i + 3] = 255
	}
	const image = sk.Image.MakeImage(
		{ width: NOISE_SIZE, height: NOISE_SIZE, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Opaque },
		sk.Data.fromBytes(bytes),
		NOISE_SIZE * 4
	)
	if (!image) throw new Error('Could not make the grain picture')
	noise = { sk, image }
	return image
}

function grain(sk: SkiaApi, canvas: SkCanvas, l: Box, alpha: number, blend = BlendMode.Overlay) {
	const paint = shaded(
		sk,
		noiseImage(sk).makeShaderOptions(TileMode.Repeat, TileMode.Repeat, FilterMode.Nearest, MipmapMode.None)
	)
	paint.setAlphaf(alpha)
	paint.setBlendMode(blend)
	canvas.drawRect(sk.XYWHRect(l.x, l.y, l.w, l.h), paint)
}

interface Box {
	x: number
	y: number
	w: number
	h: number
}

function paintMaterial(sk: SkiaApi, canvas: SkCanvas, l: CanvasLayer, box: Box) {
	const { x, y, w, h } = box
	const { c1, c2 } = l
	const k = clamp(l.tex, 0.3, 4)
	const random = seeded(l.seed + 5)
	const cx = x + w / 2
	const cy = y + h / 2
	const all = sk.XYWHRect(x, y, w, h)
	const fill = (paint: SkPaint) => canvas.drawRect(all, paint)
	const rect = (rx: number, ry: number, rw: number, rh: number, paint: SkPaint) =>
		canvas.drawRect(sk.XYWHRect(rx, ry, rw, rh), paint)
	const line = (x0: number, y0: number, x1: number, y1: number, color: string, width: number) =>
		canvas.drawLine(x0, y0, x1, y1, stroked(sk, color, width))

	switch (l.mat) {
		case 'color':
			fill(solid(sk, c1))
			break
		case 'gradient':
			fill(linear(sk, x, y, w, h, l.angle, [[0, c1], [1, c2]]))
			break
		case 'chrome':
			fill(
				linear(sk, x, y, w, h, l.angle, [
					[0, lighten(c1, 0.85)],
					[0.16, c1],
					[0.3, darken(c2, 0.25)],
					[0.44, c2],
					[0.5, lighten(c1, 0.95)],
					[0.56, c1],
					[0.74, darken(c2, 0.4)],
					[0.88, lighten(c1, 0.7)],
					[1, c2],
				])
			)
			break
		case 'brushed':
			fill(linear(sk, x, y, w, h, l.angle, [[0, c1], [0.5, lighten(c1, 0.22)], [1, c2]]))
			for (let yy = y; yy < y + h; yy += 1.1 * k) {
				const color =
					random() > 0.5 ? `rgba(255,255,255,${random() * 0.2})` : `rgba(0,0,0,${random() * 0.16})`
				line(x, yy + random(), x + w, yy + random(), color, 0.7)
			}
			break
		case 'stone':
			fill(linear(sk, x, y, w, h, l.angle, [[0, lighten(c1, 0.08)], [1, c2]]))
			for (let i = 0; i < (w * h) / 420 && i < 600; i++)
				orb(
					sk,
					canvas,
					x + random() * w,
					y + random() * h,
					(1 + random() * 7) * k,
					random() > 0.55 ? lighten(c1, 0.35) : darken(c2, 0.55),
					0.28
				)
			grain(sk, canvas, box, 0.55)
			for (let i = 0; i < 9; i++) {
				let px = x + random() * w
				let py = y + random() * h
				for (let j = 0; j < 5; j++) {
					const nx = px + (random() - 0.5) * 26 * k
					const ny = py + (random() - 0.5) * 26 * k
					line(px, py, nx, ny, rgba(darken(c2, 0.7), 0.55), 0.9)
					line(px + 1, py + 1, nx + 1, ny + 1, 'rgba(255,255,255,0.08)', 0.7)
					px = nx
					py = ny
				}
			}
			break
		case 'paper':
			fill(solid(sk, c1))
			grain(sk, canvas, box, 0.2, BlendMode.Multiply)
			for (let i = 0; i < (w * h) / 500 && i < 500; i++) {
				const px = x + random() * w
				const py = y + random() * h
				line(px, py, px + (random() - 0.5) * 10, py + (random() - 0.5) * 10, rgba(c2, 0.3), 0.5)
			}
			break
		case 'crt': {
			fill(solid(sk, darken(c1, 0.15)))
			orb(sk, canvas, cx, cy, Math.max(w, h) * 0.7, c2, 0.42)
			const dark = solid(sk, 'rgba(0,0,0,0.32)')
			for (let yy = y; yy < y + h; yy += 3 * k) rect(x, yy, w, 1.3 * k, dark)
			const outer = Math.max(w, h) * 0.72
			const inner = (Math.min(w, h) * 0.25) / outer
			fill(
				shaded(
					sk,
					sk.Shader.MakeRadialGradient(
						{ x: cx, y: cy },
						outer,
						[sk.Color('rgba(0,0,0,0)'), sk.Color('rgba(0,0,0,0.65)')],
						[Math.min(0.99, inner), 1],
						TileMode.Clamp
					)
				)
			)
			break
		}
		case 'grid': {
			fill(solid(sk, c1))
			const step = 16 * k
			const paint = stroked(sk, rgba(c2, 0.55), 1)
			for (let xx = (cx % step) + x - (x % step); xx < x + w; xx += step) canvas.drawLine(xx, y, xx, y + h, paint)
			for (let yy = (cy % step) + y - (y % step); yy < y + h; yy += step) canvas.drawLine(x, yy, x + w, yy, paint)
			break
		}
		case 'hazard': {
			fill(solid(sk, c1))
			canvas.save()
			canvas.translate(cx, cy)
			canvas.rotate(45, 0, 0)
			const reach = Math.hypot(w, h)
			const step = 11 * k
			const paint = solid(sk, c2)
			for (let xx = -reach; xx < reach; xx += step * 2) rect(xx, -reach, step, reach * 2, paint)
			canvas.restore()
			grain(sk, canvas, box, 0.2)
			break
		}
		case 'stripes': {
			fill(solid(sk, c1))
			canvas.save()
			canvas.translate(cx, cy)
			canvas.rotate(l.angle - 90, 0, 0)
			const reach = Math.hypot(w, h)
			const step = 12 * k
			const colors = [c1, c2, lighten(c2, 0.45), lighten(c1, 0.4)]
			for (let yy = -reach, i = 0; yy < reach; yy += step, i++)
				rect(-reach, yy, reach * 2, step + 0.5, solid(sk, colors[i % 4]))
			canvas.restore()
			break
		}
		case 'sunset': {
			canvas.saveLayer()
			fill(linear(sk, x, y, w, h, 90, [[0, c1], [1, c2]]))
			const cut = solid(sk, '#000000')
			cut.setBlendMode(BlendMode.DstOut)
			for (let i = 0; i < 8; i++)
				rect(x, cy + h * 0.02 + i * h * 0.065 * Math.min(1.4, k), w, 1 + i * 1.15 * k, cut)
			canvas.restore()
			break
		}
		default:
			break
	}
}

function pathOf(sk: SkiaApi, outline: Outline): SkPath {
	const path = sk.Path.Make()
	for (const poly of outline.polys) {
		if (poly.length === 0) continue
		path.moveTo(poly[0][0], poly[0][1])
		for (let i = 1; i < poly.length; i++) path.lineTo(poly[i][0], poly[i][1])
		path.close()
	}
	path.setFillType(outline.evenOdd ? FillType.EvenOdd : FillType.Winding)
	return path
}

/** shadow or light that falls inside the outline, from its edge */
function innerShade(
	sk: SkiaApi,
	canvas: SkCanvas,
	outline: Outline,
	path: SkPath,
	dx: number,
	dy: number,
	blur: number,
	color: string
) {
	const ring = sk.Path.Make()
	ring.addRect(sk.XYWHRect(-outline.hx - 200, -outline.hy - 200, outline.hx * 2 + 400, outline.hy * 2 + 400))
	ring.addPath(path)
	ring.setFillType(FillType.EvenOdd)
	canvas.save()
	canvas.clipPath(path, ClipOp.Intersect, true)
	canvas.translate(dx, dy)
	canvas.drawPath(ring, blurred(sk, color, blur))
	canvas.restore()
}

/** shadow or glow that falls outside the outline */
function outerShade(
	sk: SkiaApi,
	canvas: SkCanvas,
	path: SkPath,
	blur: number,
	dy: number,
	color: string,
	times: number
) {
	canvas.save()
	canvas.clipPath(path, ClipOp.Difference, true)
	canvas.translate(0, dy)
	const paint = blurred(sk, color, blur)
	for (let i = 0; i < times; i++) canvas.drawPath(path, paint)
	canvas.restore()
}

function paintShape(sk: SkiaApi, canvas: SkCanvas, l: CanvasLayer, outline: Outline) {
	const path = pathOf(sk, outline)
	const { hx, hy } = outline
	if (l.shadow) outerShade(sk, canvas, path, 30 * l.shadow, 14 * l.shadow, `rgba(0,0,0,${0.35 + 0.45 * l.shadow})`, 1)
	if (l.glow) outerShade(sk, canvas, path, 34 * l.glow, 0, l.glowC, 2)
	if (l.mat !== 'none') {
		canvas.save()
		canvas.clipPath(path, ClipOp.Intersect, true)
		paintMaterial(sk, canvas, l, { x: -hx, y: -hy, w: hx * 2, h: hy * 2 })
		canvas.restore()
	}
	if (l.inset)
		innerShade(sk, canvas, outline, path, 0, 6 * l.inset, 18 * l.inset, `rgba(0,0,0,${0.45 + 0.5 * l.inset})`)
	if (l.bevel) {
		const d = 1 + Math.min(9, Math.min(hx, hy) * 2 * 0.045) * l.bevel
		innerShade(sk, canvas, outline, path, d, d, d * 1.4, `rgba(255,255,255,${0.35 + 0.5 * l.bevel})`)
		innerShade(sk, canvas, outline, path, -d, -d, d * 1.6, `rgba(0,0,0,${0.35 + 0.5 * l.bevel})`)
	}
	if (l.gloss) {
		canvas.save()
		canvas.clipPath(path, ClipOp.Intersect, true)
		const shine = shaded(
			sk,
			sk.Shader.MakeLinearGradient(
				{ x: 0, y: -hy },
				{ x: 0, y: hy * 0.15 },
				[sk.Color(`rgba(255,255,255,${0.9 * l.gloss})`), sk.Color('rgba(255,255,255,0)')],
				null,
				TileMode.Clamp
			)
		)
		canvas.drawOval(sk.XYWHRect(-hx * 0.86, -hy * 1.18, hx * 1.72, hy * 1.12), shine)
		innerShade(sk, canvas, outline, path, 0, -3, 6, `rgba(255,255,255,${0.6 * l.gloss})`)
		canvas.restore()
	}
	if (l.strokeW) {
		const paint = stroked(sk, l.strokeC, l.strokeW)
		paint.setStrokeJoin(StrokeJoin.Round)
		canvas.drawPath(path, paint)
	}
}

/* ---------- words ---------- */

const WIDE = 2000

function paragraph(ctx: PaintContext, l: CanvasLayer, text: string, paint: SkPaint): SkParagraph {
	const builder = ctx.sk.ParagraphBuilder.Make({ textAlign: TextAlign.Center }, ctx.fonts)
	builder.pushStyle(
		{
			fontFamilies: [l.font, ...(ctx.fallbackFamilies ?? ['sans-serif'])],
			fontSize: l.size,
			fontStyle: { weight: l.weight },
			// upright words are spaced between letters when they are stacked
			letterSpacing: l.vertical ? 0 : l.spacing,
		},
		paint
	)
	builder.addText(text)
	builder.pop()
	const built = builder.build()
	built.layout(WIDE)
	return built
}

interface Words {
	hx: number
	hy: number
	/** half width of the letters themselves */
	gx: number
	draw: (canvas: SkCanvas, paint: SkPaint) => void
}

function measureWords(ctx: PaintContext, l: CanvasLayer, content: string): Words {
	const pad = 10 + l.glow * 40 + l.shadow * 30 + l.strokeW * 2
	const probe = solid(ctx.sk, '#ffffff')
	if (l.vertical) {
		const letters = Array.from(content)
		const step = l.size * 1.06 + l.spacing
		const gx = l.size
		return {
			hx: gx + pad,
			hy: (letters.length * step) / 2 + l.size * 0.3 + pad,
			gx,
			draw: (canvas, paint) =>
				letters.forEach((letter, i) => {
					const p = paragraph(ctx, l, letter, paint)
					p.paint(canvas, -WIDE / 2, (i - (letters.length - 1) / 2) * step - p.getHeight() / 2)
				}),
		}
	}
	const longest = Math.max(1, paragraph(ctx, l, content, probe).getLongestLine())
	const fit = Math.min(1, l.w / longest)
	const gx = (longest * fit) / 2 + l.size * 0.35
	return {
		hx: gx + pad,
		hy: (l.size * 1.12) / 2 + l.size * 0.3 + pad,
		gx,
		draw: (canvas, paint) => {
			const p = paragraph(ctx, l, content, paint)
			canvas.save()
			canvas.scale(fit, fit)
			p.paint(canvas, -WIDE / 2, -p.getHeight() / 2)
			canvas.restore()
		},
	}
}

function paintWords(sk: SkiaApi, canvas: SkCanvas, l: CanvasLayer, words: Words) {
	const fill = solid(sk, l.c1)
	if (l.strokeW) {
		const outline = stroked(sk, l.strokeC, l.strokeW * 2)
		outline.setStrokeJoin(StrokeJoin.Round)
		words.draw(canvas, outline)
	}
	/** draws the letters' shadow alone */
	const cast = (dy: number, blur: number, color: string, times: number) => {
		const layer = sk.Paint()
		layer.setImageFilter(sk.ImageFilter.MakeDropShadowOnly(0, dy, blur / 2, blur / 2, sk.Color(color), null))
		for (let i = 0; i < times; i++) {
			canvas.saveLayer(layer)
			words.draw(canvas, fill)
			canvas.restore()
		}
	}
	if (l.shadow) cast(6 * l.shadow, 14 * l.shadow, `rgba(0,0,0,${0.4 + 0.5 * l.shadow})`, 1)
	if (l.glow) cast(0, 30 * l.glow, l.glowC, 2)
	words.draw(canvas, fill)
}

/* ---------- live parts: their still backing ---------- */

function paintDial(ctx: PaintContext, canvas: SkCanvas, l: CanvasLayer) {
	const { sk } = ctx
	const size = Math.min(l.w, l.h)
	if (l.meter === 'radar') {
		const radius = size * 0.46
		for (let i = 1; i <= 4; i++) canvas.drawCircle(0, 0, (radius * i) / 4, stroked(sk, rgba(l.m1, 0.45), 1))
		for (let i = 0; i < 8; i++)
			canvas.drawLine(
				0,
				0,
				Math.cos((i * TAU) / 8) * radius,
				Math.sin((i * TAU) / 8) * radius,
				stroked(sk, rgba(l.m1, 0.22), 1)
			)
	} else if (l.meter === 'ring') {
		canvas.drawCircle(0, 0, size * 0.46, stroked(sk, rgba(l.m2, 0.28), Math.max(2, size * 0.035)))
	} else if (l.meter === 'vu') {
		const pivot = l.h * 0.36
		const radius = Math.min(l.w * 0.46, l.h * 0.72)
		const box = sk.XYWHRect(-radius, pivot - radius, radius * 2, radius * 2)
		const arc = (from: number, to: number, color: string, width: number) => {
			const path = sk.Path.Make()
			path.addArc(box, from, to - from)
			canvas.drawPath(path, stroked(sk, color, width))
		}
		arc(-140, -64, l.m1, 1.4)
		arc(-64, -40, l.m2, 3)
		for (let i = 0; i <= 10; i++) {
			const a = ((-140 + i * 10) * Math.PI) / 180
			const out = radius + (i % 5 ? 3 : 6)
			canvas.drawLine(
				Math.cos(a) * radius,
				pivot + Math.sin(a) * radius,
				Math.cos(a) * out,
				pivot + Math.sin(a) * out,
				stroked(sk, i > 7 ? l.m2 : l.m1, 1)
			)
		}
		const label = paragraph(
			ctx,
			{ ...l, font: 'sans-serif', size: Math.max(7, size * 0.14), weight: 700, spacing: 0, vertical: false },
			'VU',
			solid(sk, l.m1)
		)
		label.paint(canvas, -WIDE / 2, pivot - radius * 0.36 - label.getHeight() * 0.8)
	}
}

const meterSpec = (l: CanvasLayer): MeterSpec => ({
	kind: l.meter,
	w: l.w,
	h: l.h,
	count: l.count,
	a: l.m1,
	b: l.m2,
	lightA: lighten(l.m1, l.meter === 'ring' ? 0.5 : 0.4),
	lightB: lighten(l.m2, 0.5),
	clearB: rgba(l.m2, 0),
	sweepB: rgba(l.m2, 0.75),
})

/** runs a drawing on a surface of its own and keeps the result as a picture */
function snapshot(ctx: PaintContext, hx: number, hy: number, draw: (canvas: SkCanvas) => void) {
	// whole pixels, so the picture is not stretched when it is put back
	const width = Math.max(1, Math.ceil(hx * 2 * ctx.scale))
	const height = Math.max(1, Math.ceil(hy * 2 * ctx.scale))
	const surface = ctx.sk.Surface.MakeOffscreen(width, height)
	if (!surface) throw new Error(`Could not make a ${width}×${height} surface`)
	const canvas = surface.getCanvas()
	canvas.scale(ctx.scale, ctx.scale)
	canvas.translate(width / ctx.scale / 2, height / ctx.scale / 2)
	draw(canvas)
	surface.flush()
	// a copy in ordinary memory can be drawn from the UI thread
	const image = surface.makeImageSnapshot().makeNonTextureImage()
	return { image, hx: width / ctx.scale / 2, hy: height / ctx.scale / 2 }
}

export function prepareLayer(ctx: PaintContext, l: CanvasLayer): PreparedLayer {
	const base = {
		key: l.id,
		copies: copiesOf(l),
		react: l.react,
		source: l.source,
		amt: l.amt,
		o: l.o,
		seed: l.seed,
	}
	if (l.type === 'text') {
		const content = ctx.words(l)
		if (!content) return { ...base, image: null, hx: 1, hy: 1, gx: 1, meter: null }
		const words = measureWords(ctx, l, content)
		const picture = snapshot(ctx, words.hx, words.hy, (canvas) => paintWords(ctx.sk, canvas, l, words))
		return { ...base, ...picture, gx: words.gx, meter: null }
	}
	const outline = outlineOf(l, ctx.playing)
	const pad = 6 + l.glow * 44 + l.shadow * 40 + l.strokeW
	if (l.type === 'meter') {
		const backed = l.meter !== 'bars'
		const picture = backed
			? snapshot(ctx, outline.hx + 10, outline.hy + 10, (canvas) => paintDial(ctx, canvas, l))
			: { image: null, hx: outline.hx, hy: outline.hy }
		return { ...base, ...picture, gx: outline.hx, meter: meterSpec(l) }
	}
	const picture = snapshot(ctx, outline.hx + pad, outline.hy + pad, (canvas) => paintShape(ctx.sk, canvas, l, outline))
	return { ...base, ...picture, gx: outline.hx, meter: null }
}

/* ---------- the whole skin ---------- */

export interface Kept {
	/** the words or state the pictures were painted for */
	value: string
	ready: PreparedLayer[]
	earlier?: PreparedLayer[]
}

/** nothing about it moves or changes while the skin is on screen */
const isStill = (l: CanvasLayer) =>
	!l.react && l.type !== 'meter' && l.shape !== 'ic_pp' && !(l.type === 'text' && l.bind)

const AT_REST: FrameSignals = {
	t: 0,
	bands: [],
	bass: 0,
	beat: 0,
	needle: 0,
	progress: 0,
	volume: 0,
	playing: false,
	still: true,
}

/**
 * Paints a run of still layers into one picture, so each frame covers those
 * pixels once instead of once per layer. Keeps them apart when that is smaller.
 */
function mergeStill(ctx: PaintContext, run: PreparedLayer[]): PreparedLayer[] {
	let left: number = CANVAS.width
	let top: number = CANVAS.height
	let right = 0
	let bottom = 0
	let apart = 0
	for (const l of run)
		for (const copy of l.copies) {
			// a turned picture can reach as far as its diagonal
			const reach = Math.hypot(l.hx, l.hy)
			const rx = copy.r ? reach : l.hx
			const ry = copy.r ? reach : l.hy
			left = Math.max(0, Math.min(left, copy.x - rx))
			top = Math.max(0, Math.min(top, copy.y - ry))
			right = Math.min(CANVAS.width, Math.max(right, copy.x + rx))
			bottom = Math.min(CANVAS.height, Math.max(bottom, copy.y + ry))
			apart += l.hx * l.hy * 4
		}
	const hx = (right - left) / 2
	const hy = (bottom - top) / 2
	if (run.length < 2 || hx <= 0 || hy <= 0 || apart <= hx * hy * 4) return run
	const x = left + hx
	const y = top + hy
	const picture = snapshot(ctx, hx, hy, (canvas) => {
		canvas.translate(-x, -y)
		drawFrame(ctx.sk, canvas, run, AT_REST)
	})
	for (const l of run) l.image?.dispose()
	return [
		{
			key: run.map((l) => l.key).join('+'),
			...picture,
			gx: picture.hx,
			copies: [{ x, y, r: 0, fx: 1, fy: 1 }],
			react: '',
			source: 'time',
			amt: 0,
			o: 1,
			seed: 0,
			meter: null,
		},
	]
}

/**
 * Everything a frame needs, bottom to top. Pass the same cache again and only
 * what changed (the clock, the song, the play sign) is painted anew.
 */
export function prepareSkin(ctx: PaintContext, layers: CanvasLayer[], cache: Map<string, Kept>): PreparedLayer[] {
	const list: PreparedLayer[] = []
	for (let i = 0; i < layers.length; i++) {
		const first = layers[i]
		const run = [first]
		if (isStill(first)) while (i + 1 < layers.length && isStill(layers[i + 1])) run.push(layers[++i])
		const value = isStill(first)
			? ''
			: first.type === 'text'
				? ctx.words(first)
				: first.shape === 'ic_pp'
					? String(ctx.playing)
					: ''
		const hit = cache.get(first.id)
		if (hit && hit.value === value) {
			list.push(...hit.ready)
			continue
		}
		const made = run.map((l) => prepareLayer(ctx, l))
		const ready = isStill(first) ? mergeStill(ctx, made) : made
		// a clock repaints every second: free pictures two changes old, which no frame still shows
		for (const old of hit?.earlier ?? []) old.image?.dispose()
		cache.set(first.id, { value, ready, earlier: hit?.ready })
		list.push(...ready)
	}
	return list
}
