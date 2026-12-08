/**
 * Paints a layer into a picture, once. The frame loop then only moves it.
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
	StrokeCap,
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
import { darken, lighten, mix, rgba, seeded } from './color'
import { middleOf, needsFakeBold } from './fonts'
import { drawFrame, type Halo, type MeterSpec, type PreparedLayer } from './frame'
import {
	copiesOf,
	outlineOf,
	placementOf,
	rememberExtent,
	textExtent,
	type Outline,
} from './geometry'
import { SILENCE } from './signals'
import { CANVAS, LAYER_DEFAULTS, type BlendName, type CanvasLayer } from './types'

type SkiaApi = typeof Skia

/** what layers made of album art show */
export interface CoverArt {
	/** changes whenever the art does */
	key: string
	/** the artwork, or null for art made up from the seed */
	image: SkImage | null
	seed: number
	/** written across made-up art */
	label: string
}

export interface PaintContext {
	sk: SkiaApi
	fonts: SkTypefaceFontProvider
	/** pixels per canvas unit */
	scale: number
	playing: boolean
	/** the words a bound text layer shows right now */
	words: (layer: CanvasLayer) => string
	cover?: CoverArt
	/** false for a font that has not arrived */
	hasFont?: (family: string) => boolean
	/** leave out words whose font is still on its way */
	waitingForFonts?: boolean
	/** families tried after the layer's own, for letters it lacks */
	fallbackFamilies?: string[]
	/** the part of the design surface the view shows, which can be more than all of it */
	area?: { left: number; top: number; right: number; bottom: number }
}

interface Box {
	x: number
	y: number
	w: number
	h: number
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

/* ---------- gradients ---------- */

type Stops = [number, string][]

/** a gradient across a box, at an angle in degrees */
function linearShader(sk: SkiaApi, box: Box, angle: number, stops: Stops): SkShader {
	const a = (angle * Math.PI) / 180
	const cx = box.x + box.w / 2
	const cy = box.y + box.h / 2
	const k = (Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) / 2
	return sk.Shader.MakeLinearGradient(
		{ x: cx - Math.cos(a) * k, y: cy - Math.sin(a) * k },
		{ x: cx + Math.cos(a) * k, y: cy + Math.sin(a) * k },
		stops.map(([, c]) => sk.Color(c)),
		stops.map(([o]) => o),
		TileMode.Clamp,
	)
}

const linear = (sk: SkiaApi, box: Box, angle: number, stops: Stops) =>
	shaded(sk, linearShader(sk, box, angle, stops))

/** a light that fades from its colour to nothing */
const glowShader = (sk: SkiaApi, x: number, y: number, r: number, color: string, alpha: number) =>
	sk.Shader.MakeRadialGradient(
		{ x, y },
		r,
		[sk.Color(rgba(color, alpha)), sk.Color(rgba(color, 0))],
		null,
		TileMode.Clamp,
	)

/** a soft round patch of light or shade */
const orb = (
	sk: SkiaApi,
	canvas: SkCanvas,
	x: number,
	y: number,
	r: number,
	color: string,
	alpha: number,
) => {
	const radius = Math.max(1, r)
	canvas.drawCircle(x, y, radius, shaded(sk, glowShader(sk, x, y, radius, color, alpha)))
}

/** colours swept round a point, starting at `angle` degrees */
function sweep(sk: SkiaApi, canvas: SkCanvas, box: Box, angle: number, stops: Stops) {
	const cx = box.x + box.w / 2
	const cy = box.y + box.h / 2
	const reach = Math.hypot(box.w, box.h)
	const shader = sk.Shader.MakeSweepGradient(
		cx,
		cy,
		stops.map(([, c]) => sk.Color(c)),
		stops.map(([o]) => o),
		TileMode.Clamp,
	)
	canvas.save()
	canvas.clipRect(sk.XYWHRect(box.x, box.y, box.w, box.h), ClipOp.Intersect, true)
	canvas.rotate(angle, cx, cy)
	canvas.drawRect(sk.XYWHRect(cx - reach, cy - reach, reach * 2, reach * 2), shaded(sk, shader))
	canvas.restore()
}

/* ---------- grain ---------- */

const NOISE_SIZE = 192
let noise: { sk: SkiaApi; image: SkImage } | null = null

function noiseImage(sk: SkiaApi): SkImage {
	if (noise?.sk === sk) return noise.image
	const bytes = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4)
	const random = seeded(41)
	for (let i = 0; i < bytes.length; i += 4) {
		const v = Math.round(random() * 255)
		bytes[i] = bytes[i + 1] = bytes[i + 2] = v
		bytes[i + 3] = 255
	}
	const image = sk.Image.MakeImage(
		{
			width: NOISE_SIZE,
			height: NOISE_SIZE,
			colorType: ColorType.RGBA_8888,
			alphaType: AlphaType.Opaque,
		},
		sk.Data.fromBytes(bytes),
		NOISE_SIZE * 4,
	)
	if (!image) throw new Error('Could not make the grain picture')
	noise = { sk, image }
	return image
}

function grain(sk: SkiaApi, canvas: SkCanvas, box: Box, alpha: number, blend = BlendMode.Overlay) {
	const paint = shaded(
		sk,
		noiseImage(sk).makeShaderOptions(
			TileMode.Repeat,
			TileMode.Repeat,
			FilterMode.Linear,
			MipmapMode.None,
		),
	)
	paint.setAlphaf(alpha)
	paint.setBlendMode(blend)
	canvas.drawRect(sk.XYWHRect(box.x, box.y, box.w, box.h), paint)
}

/* ---------- words, used by the text layers, the needle gauge and made-up art ---------- */

/** wide enough that nothing wraps by itself */
const WIDE = 4000

interface Lettering {
	font: string
	size: number
	weight: number
	spacing: number
}

function paragraph(ctx: PaintContext, style: Lettering, text: string, paint: SkPaint): SkParagraph {
	const builder = ctx.sk.ParagraphBuilder.Make({ textAlign: TextAlign.Center }, ctx.fonts)
	builder.pushStyle(
		{
			fontFamilies: [style.font, ...(ctx.fallbackFamilies ?? ['sans-serif'])],
			fontSize: style.size,
			fontStyle: { weight: style.weight },
			letterSpacing: style.spacing,
		},
		paint,
	)
	builder.addText(text)
	builder.pop()
	const built = builder.build()
	built.layout(WIDE)
	return built
}

/** draws one line centred on x, with its baseline at `baseline` */
function writeLine(
	ctx: PaintContext,
	canvas: SkCanvas,
	style: Lettering,
	text: string,
	paint: SkPaint,
	x: number,
	baseline: number,
) {
	const built = paragraph(ctx, style, text, paint)
	const own = built.getLineMetrics()[0]?.baseline ?? built.getHeight() * 0.8
	built.paint(canvas, x - WIDE / 2, baseline - own)
}

/* ---------- album art ---------- */

const ART_PALETTES = [
	['#1B1440', '#0B3A4A', '#FF6A3D', '#22D3C5', '#B45CFF', '#FFC93D'],
	['#10233F', '#2A0F3D', '#38E1FF', '#FF4FA3', '#6B7CFF', '#7DFFB0'],
	['#3A1210', '#14211C', '#FFB02E', '#FF3D5A', '#FFE27A', '#2FD1A0'],
	['#0F2E22', '#0A1630', '#9DFF6A', '#22B8FF', '#F5D76E', '#7A5CFF'],
	['#2C1038', '#3B1A12', '#FF7BD5', '#FFAA4C', '#8FD6FF', '#C7A2FF'],
]

/** art made up from gradients, 512 units across */
function paintMadeUpArt(ctx: PaintContext, canvas: SkCanvas, seed: number, label: string) {
	const { sk } = ctx
	const palette = ART_PALETTES[Math.abs(seed) % ART_PALETTES.length]
	const whole = { x: 0, y: 0, w: 512, h: 512 }
	canvas.drawRect(
		sk.XYWHRect(0, 0, 512, 512),
		shaded(
			sk,
			sk.Shader.MakeLinearGradient(
				{ x: 0, y: 0 },
				{ x: 512, y: 512 },
				[sk.Color(palette[0]), sk.Color(palette[1])],
				null,
				TileMode.Clamp,
			),
		),
	)
	const spots = [
		[140, 170, 240],
		[360, 330, 260],
		[300, 120, 180],
		[120, 420, 200],
	]
	spots.forEach(([x, y, r], i) =>
		canvas.drawRect(
			sk.XYWHRect(whole.x, whole.y, whole.w, whole.h),
			shaded(sk, glowShader(sk, x, y, r, palette[i + 2], 0.85)),
		),
	)
	const ring = stroked(sk, 'rgba(255,255,255,0.55)', 2)
	for (let i = 0; i < 7; i++) {
		const r = 60 + i * 26
		const path = sk.Path.Make()
		path.addArc(sk.XYWHRect(256 - r, 256 - r, r * 2, r * 2), 27 * i, 180)
		canvas.drawPath(path, ring)
	}
	if (label)
		writeLine(
			ctx,
			canvas,
			{ font: 'sans-serif', size: 34, weight: 700, spacing: 0 },
			label.toUpperCase().slice(0, 22),
			solid(sk, 'rgba(255,255,255,0.92)'),
			256,
			424,
		)
}

/** fills a box with the album art, cropped to cover it */
function paintCover(ctx: PaintContext, canvas: SkCanvas, box: Box) {
	const { sk } = ctx
	const image = ctx.cover?.image
	const width = image ? image.width() : 512
	const height = image ? image.height() : 512
	const scale = Math.max(box.w / width, box.h / height)
	canvas.save()
	canvas.clipRect(sk.XYWHRect(box.x, box.y, box.w, box.h), ClipOp.Intersect, true)
	canvas.translate(
		box.x + box.w / 2 - (width * scale) / 2,
		box.y + box.h / 2 - (height * scale) / 2,
	)
	canvas.scale(scale, scale)
	if (image) {
		const all = sk.XYWHRect(0, 0, width, height)
		canvas.drawImageRectOptions(
			image,
			all,
			all,
			FilterMode.Linear,
			MipmapMode.Linear,
			solid(sk, '#ffffff'),
		)
	} else paintMadeUpArt(ctx, canvas, ctx.cover?.seed ?? 0, ctx.cover?.label ?? '')
	canvas.restore()
}

/* ---------- materials ---------- */

function paintMaterial(ctx: PaintContext, canvas: SkCanvas, l: CanvasLayer, box: Box) {
	const { sk } = ctx
	const { x, y, w, h } = box
	const { c1, c2 } = l
	const k = clamp(l.tex, 0.3, 4)
	const random = seeded(l.seed + 5)
	const cx = x + w / 2
	const cy = y + h / 2
	const long = Math.max(w, h)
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
			fill(
				linear(sk, box, l.angle, [
					[0, c1],
					[1, c2],
				]),
			)
			break
		case 'radial':
			fill(
				shaded(
					sk,
					sk.Shader.MakeTwoPointConicalGradient(
						{ x: cx - w * 0.18, y: cy - h * 0.2 },
						0,
						{ x: cx, y: cy },
						long * 0.62,
						[sk.Color(lighten(c1, 0.25)), sk.Color(c1), sk.Color(c2)],
						[0, 0.35, 1],
						TileMode.Clamp,
					),
				),
			)
			break
		case 'glass': {
			fill(
				linear(sk, box, l.angle, [
					[0, rgba(c1, 0.62)],
					[0.5, rgba(mix(c1, c2, 0.5), 0.28)],
					[1, rgba(c2, 0.7)],
				]),
			)
			for (let i = 0; i < 7; i++) {
				const px = x + random() * w
				const py = y + random() * h
				orb(sk, canvas, px, py, (0.14 + random() * 0.3) * long, i % 2 ? c1 : c2, 0.45)
			}
			orb(sk, canvas, x + w * 0.3, y + h * 0.18, w * 0.45, '#ffffff', 0.35)
			break
		}
		case 'acrylic':
			fill(solid(sk, rgba(c1, 0.2)))
			canvas.save()
			canvas.translate(cx, cy)
			canvas.rotate(-35, 0, 0)
			for (const [at, alpha, wide] of [
				[-0.35, 0.16, 0.12],
				[-0.14, 0.08, 0.05],
				[0.26, 0.1, 0.09],
			])
				rect(at * w, -h, wide * w, h * 2, solid(sk, rgba('#ffffff', alpha)))
			canvas.restore()
			grain(sk, canvas, box, 0.08)
			break
		case 'chrome':
			fill(
				linear(sk, box, l.angle, [
					[0, lighten(c1, 0.85)],
					[0.16, c1],
					[0.3, darken(c2, 0.25)],
					[0.44, c2],
					[0.5, lighten(c1, 0.95)],
					[0.56, c1],
					[0.74, darken(c2, 0.4)],
					[0.88, lighten(c1, 0.7)],
					[1, c2],
				]),
			)
			break
		case 'brushed':
			fill(
				linear(sk, box, l.angle, [
					[0, c1],
					[0.5, lighten(c1, 0.22)],
					[1, c2],
				]),
			)
			for (let yy = y; yy < y + h; yy += 1.1 * k) {
				const y0 = yy + random()
				const y1 = yy + random()
				const color =
					random() > 0.5 ? rgba('#ffffff', random() * 0.2) : rgba('#000000', random() * 0.16)
				line(x, y0, x + w, y1, color, 0.7)
			}
			break
		case 'brass': {
			fill(
				linear(sk, box, l.angle, [
					[0, lighten(c1, 0.5)],
					[0.28, c1],
					[0.5, c2],
					[0.68, lighten(c1, 0.28)],
					[1, darken(c2, 0.2)],
				]),
			)
			const light = stroked(sk, 'rgba(255,240,200,0.13)', 0.8)
			const dark = stroked(sk, 'rgba(60,35,0,0.14)', 0.8)
			for (let i = 0; i < (w * h) / 260 && i < 500; i++) {
				const a = random() * TAU
				const r = random() * long * 0.7
				const paint = random() > 0.5 ? light : dark
				const path = sk.Path.Make()
				path.addArc(
					sk.XYWHRect(cx - r, cy - r, r * 2, r * 2),
					(a * 180) / Math.PI,
					((0.25 + random() * 0.5) * 180) / Math.PI,
				)
				canvas.drawPath(path, paint)
			}
			grain(sk, canvas, box, 0.22)
			break
		}
		case 'wood': {
			fill(
				linear(sk, box, l.angle, [
					[0, c1],
					[0.55, mix(c1, c2, 0.3)],
					[1, c1],
				]),
			)
			for (let yy = y - 10; yy < y + h + 10; yy += (2 + random() * 5) * k) {
				const color = rgba(c2, 0.25 + random() * 0.55)
				const paint = stroked(sk, color, 0.6 + random() * 2.2 * k)
				const phase = random() * 6
				const swing = 1 + random() * 5 * k
				const path = sk.Path.Make()
				for (let xx = x; xx <= x + w + 8; xx += 8) {
					const py =
						yy +
						Math.sin((xx * 0.022) / k + phase) * swing +
						Math.sin((xx * 0.07) / k + phase * 2) * swing * 0.3
					if (xx === x) path.moveTo(xx, py)
					else path.lineTo(xx, py)
				}
				canvas.drawPath(path, paint)
			}
			grain(sk, canvas, box, 0.14)
			break
		}
		case 'stone':
			fill(
				linear(sk, box, l.angle, [
					[0, lighten(c1, 0.08)],
					[1, c2],
				]),
			)
			for (let i = 0; i < (w * h) / 420 && i < 600; i++) {
				const px = x + random() * w
				const py = y + random() * h
				const r = (1 + random() * 7) * k
				orb(sk, canvas, px, py, r, random() > 0.55 ? lighten(c1, 0.35) : darken(c2, 0.55), 0.28)
			}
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
		case 'leather': {
			fill(solid(sk, c1))
			const light = solid(sk, rgba(lighten(c1, 0.3), 0.17))
			const dark = solid(sk, rgba(c2, 0.32))
			for (let i = 0; i < (w * h) / 70 && i < 2600; i++) {
				const paint = random() > 0.5 ? light : dark
				const px = x + random() * w
				const py = y + random() * h
				const rx = (1 + random() * 2.4) * k
				const ry = (0.8 + random() * 1.8) * k
				canvas.save()
				canvas.rotate((random() * 3 * 180) / Math.PI, px, py)
				canvas.drawOval(sk.XYWHRect(px - rx, py - ry, rx * 2, ry * 2), paint)
				canvas.restore()
			}
			grain(sk, canvas, box, 0.18)
			break
		}
		case 'carbon': {
			fill(solid(sk, c1))
			const cell = 7 * k
			// two weaves, each one path whose gradient repeats cell by cell
			const weaves = [sk.Path.Make(), sk.Path.Make()]
			for (let yy = y, j = 0; yy < y + h; yy += cell, j++)
				for (let xx = x, i = 0; xx < x + w; xx += cell, i++)
					weaves[(i + j) % 2].addRect(sk.XYWHRect(xx, yy, cell - 0.8, cell - 0.8))
			weaves.forEach((weave, across) => {
				const shader = sk.Shader.MakeLinearGradient(
					{ x, y },
					across ? { x: x + cell, y } : { x, y: y + cell },
					[sk.Color(c2), sk.Color(lighten(c2, 0.28)), sk.Color(c1)],
					[0, 0.5, 1],
					TileMode.Repeat,
				)
				canvas.drawPath(weave, shaded(sk, shader))
			})
			break
		}
		case 'paper': {
			fill(solid(sk, c1))
			grain(sk, canvas, box, 0.2, BlendMode.Multiply)
			const fibre = stroked(sk, rgba(c2, 0.3), 0.5)
			for (let i = 0; i < (w * h) / 500 && i < 500; i++) {
				const px = x + random() * w
				const py = y + random() * h
				const dx = (random() - 0.5) * 10
				canvas.drawLine(px, py, px + dx, py + (random() - 0.5) * 10, fibre)
			}
			break
		}
		case 'crt': {
			fill(solid(sk, darken(c1, 0.15)))
			orb(sk, canvas, cx, cy, long * 0.7, c2, 0.42)
			const dark = solid(sk, 'rgba(0,0,0,0.32)')
			for (let yy = y; yy < y + h; yy += 3 * k) rect(x, yy, w, 1.3 * k, dark)
			const outer = long * 0.72
			const inner = (Math.min(w, h) * 0.25) / outer
			fill(
				shaded(
					sk,
					sk.Shader.MakeRadialGradient(
						{ x: cx, y: cy },
						outer,
						[sk.Color('rgba(0,0,0,0)'), sk.Color('rgba(0,0,0,0.65)')],
						[Math.min(0.99, inner), 1],
						TileMode.Clamp,
					),
				),
			)
			break
		}
		case 'grid': {
			fill(solid(sk, c1))
			const step = 16 * k
			const lines = sk.Path.Make()
			for (let xx = (cx % step) + x - (x % step); xx < x + w; xx += step) {
				lines.moveTo(xx, y)
				lines.lineTo(xx, y + h)
			}
			for (let yy = (cy % step) + y - (y % step); yy < y + h; yy += step) {
				lines.moveTo(x, yy)
				lines.lineTo(x + w, yy)
			}
			canvas.drawPath(lines, stroked(sk, rgba(c2, 0.55), 1))
			break
		}
		case 'stars': {
			fill(solid(sk, c1))
			for (let i = 0; i < 6; i++) {
				const px = x + random() * w
				const py = y + random() * h
				orb(sk, canvas, px, py, (0.15 + random() * 0.3) * long, c2, 0.35)
			}
			const bright: [number, number][] = []
			for (let i = 0; i < (w * h) / 260 && i < 700; i++) {
				const px = x + random() * w
				const py = y + random() * h
				const size = random() * random() * 1.9 * k
				canvas.drawCircle(px, py, 0.35 + size, solid(sk, rgba('#fffae6', 0.3 + random() * 0.7)))
				if (size > 1) bright.push([px, py])
			}
			for (let i = 1; i < bright.length && i < 30; i++)
				if (Math.hypot(bright[i][0] - bright[i - 1][0], bright[i][1] - bright[i - 1][1]) < 90)
					line(
						bright[i - 1][0],
						bright[i - 1][1],
						bright[i][0],
						bright[i][1],
						'rgba(255,245,215,0.28)',
						0.7,
					)
			break
		}
		case 'halftone': {
			fill(solid(sk, c1))
			const step = 8 * k
			const a = (l.angle * Math.PI) / 180
			const dots = sk.Path.Make()
			for (let yy = y, j = 0; yy < y + h + step; yy += step * 0.87, j++)
				for (let xx = x + ((j % 2) * step) / 2; xx < x + w + step; xx += step) {
					const t = clamp(
						0.5 + (((xx - cx) * Math.cos(a)) / w + ((yy - cy) * Math.sin(a)) / h),
						0,
						1,
					)
					if (t > 0) dots.addCircle(xx, yy, step * 0.55 * t)
				}
			canvas.drawPath(dots, solid(sk, c2))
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
			const paints = [c1, c2, lighten(c2, 0.45), lighten(c1, 0.4)].map((c) => solid(sk, c))
			for (let yy = -reach, i = 0; yy < reach; yy += step, i++)
				rect(-reach, yy, reach * 2, step + 0.5, paints[i % 4])
			canvas.restore()
			break
		}
		case 'sunset': {
			canvas.saveLayer()
			fill(
				linear(sk, box, 90, [
					[0, c1],
					[1, c2],
				]),
			)
			const cut = solid(sk, '#000000')
			cut.setBlendMode(BlendMode.DstOut)
			for (let i = 0; i < 8; i++)
				rect(x, cy + h * 0.02 + i * h * 0.065 * Math.min(1.4, k), w, 1 + i * 1.15 * k, cut)
			canvas.restore()
			break
		}
		case 'holo': {
			const colors = ['#ff9ad5', '#ffe27a', '#9dffc8', '#8fd6ff', '#c7a2ff', '#ff9ad5']
			sweep(
				sk,
				canvas,
				box,
				l.angle,
				colors.map((c, i) => [i / 5, c]),
			)
			fill(solid(sk, rgba(c1, 0.28)))
			for (let i = 0; i < 5; i++) {
				const px = x + random() * w
				orb(sk, canvas, px, y + random() * h, w * 0.3, '#ffffff', 0.45)
			}
			break
		}
		case 'water': {
			fill(
				linear(sk, box, l.angle, [
					[0, rgba(c1, 0.55)],
					[1, rgba(c2, 0.6)],
				]),
			)
			const body = solid(sk, rgba(lighten(c1, 0.5), 0.35))
			const rim = stroked(sk, 'rgba(255,255,255,0.7)', 0.8)
			const shine = solid(sk, 'rgba(255,255,255,0.95)')
			for (let i = 0; i < (w * h) / 1500 && i < 60; i++) {
				const px = x + random() * w
				const py = y + random() * h
				const r = (1.5 + random() * random() * 9) * k
				orb(sk, canvas, px + r * 0.3, py + r * 0.4, r * 1.3, darken(c2, 0.4), 0.3)
				canvas.drawCircle(px, py, r, body)
				canvas.drawCircle(px, py, r, rim)
				const sx = px - r * 0.35
				const sy = py - r * 0.4
				canvas.save()
				canvas.rotate((-0.6 * 180) / Math.PI, sx, sy)
				canvas.drawOval(sk.XYWHRect(sx - r * 0.28, sy - r * 0.18, r * 0.56, r * 0.36), shine)
				canvas.restore()
			}
			break
		}
		case 'vinyl': {
			fill(solid(sk, c1))
			const reach = long * 0.72
			const light = stroked(sk, 'rgba(255,255,255,0.13)', 1)
			const dark = stroked(sk, 'rgba(0,0,0,0.45)', 1)
			for (let r = reach * 0.12; r < reach; r += 2.6 * k)
				canvas.drawCircle(cx, cy, r, r % (8 * k) < 3 ? light : dark)
			const shine = [
				[0, 0],
				[0.1, 0.2],
				[0.2, 0],
				[0.5, 0],
				[0.6, 0.16],
				[0.7, 0],
				[1, 0],
			]
			sweep(
				sk,
				canvas,
				box,
				l.angle,
				shine.map(([o, a]) => [o, rgba('#ffffff', a)]),
			)
			break
		}
		case 'plaid': {
			fill(solid(sk, c1))
			const step = 44 * k
			const band = solid(sk, rgba(c2, 0.38))
			for (let xx = x; xx < x + w; xx += step) rect(xx, y, step * 0.32, h, band)
			for (let yy = y; yy < y + h; yy += step) rect(x, yy, w, step * 0.32, band)
			const thread = solid(sk, 'rgba(255,255,255,0.3)')
			for (let xx = x + step * 0.68; xx < x + w; xx += step) rect(xx, y, 2, h, thread)
			for (let yy = y + step * 0.68; yy < y + h; yy += step) rect(x, yy, w, 2, thread)
			break
		}
		case 'scanlines': {
			const paint = solid(sk, rgba(c1, 0.55))
			for (let yy = y; yy < y + h; yy += 3 * k) rect(x, yy, w, 1.2 * k, paint)
			break
		}
		case 'cover':
			fill(solid(sk, c2))
			paintCover(ctx, canvas, box)
			break
		default:
			break
	}
}

/* ---------- shapes ---------- */

function pathOf(sk: SkiaApi, outline: Outline): SkPath {
	const path = sk.Path.Make()
	for (const poly of outline.polys)
		if (poly.length)
			path.addPoly(
				poly.map(([x, y]) => ({ x, y })),
				true,
			)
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
	color: string,
) {
	const ring = sk.Path.Make()
	ring.addRect(
		sk.XYWHRect(-outline.hx - 200, -outline.hy - 200, outline.hx * 2 + 400, outline.hy * 2 + 400),
	)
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
	times: number,
) {
	canvas.save()
	canvas.clipPath(path, ClipOp.Difference, true)
	canvas.translate(0, dy)
	const paint = blurred(sk, color, blur)
	for (let i = 0; i < times; i++) canvas.drawPath(path, paint)
	canvas.restore()
}

function paintShape(
	ctx: PaintContext,
	canvas: SkCanvas,
	l: CanvasLayer,
	outline: Outline,
	path: SkPath,
) {
	const { sk } = ctx
	const { hx, hy } = outline
	const box = { x: -hx, y: -hy, w: hx * 2, h: hy * 2 }
	if (l.shadow)
		outerShade(
			sk,
			canvas,
			path,
			30 * l.shadow,
			14 * l.shadow,
			rgba('#000000', 0.35 + 0.45 * l.shadow),
			1,
		)
	if (l.glow) outerShade(sk, canvas, path, 34 * l.glow, 0, l.glowC, 2)
	if (l.mat !== 'none') {
		canvas.save()
		canvas.clipPath(path, ClipOp.Intersect, true)
		paintMaterial(ctx, canvas, l, box)
		canvas.restore()
	}
	if (l.inset)
		innerShade(
			sk,
			canvas,
			outline,
			path,
			0,
			6 * l.inset,
			18 * l.inset,
			rgba('#000000', 0.45 + 0.5 * l.inset),
		)
	if (l.bevel) {
		const d = 1 + Math.min(9, Math.min(hx, hy) * 2 * 0.045) * l.bevel
		innerShade(sk, canvas, outline, path, d, d, d * 1.4, rgba('#ffffff', 0.35 + 0.5 * l.bevel))
		innerShade(sk, canvas, outline, path, -d, -d, d * 1.6, rgba('#000000', 0.35 + 0.5 * l.bevel))
	}
	if (l.gloss) {
		canvas.save()
		canvas.clipPath(path, ClipOp.Intersect, true)
		const shine = shaded(
			sk,
			sk.Shader.MakeLinearGradient(
				{ x: 0, y: -hy },
				{ x: 0, y: hy * 0.15 },
				[sk.Color(rgba('#ffffff', 0.9 * l.gloss)), sk.Color('rgba(255,255,255,0)')],
				null,
				TileMode.Clamp,
			),
		)
		canvas.drawOval(sk.XYWHRect(-hx * 0.86, -hy * 1.18, hx * 1.72, hy * 1.12), shine)
		innerShade(sk, canvas, outline, path, 0, -3, 6, rgba('#ffffff', 0.6 * l.gloss))
		canvas.restore()
	}
	if (l.strokeW) {
		const edge = l.metalEdge
			? linear(sk, box, 55, [
					[0, lighten(l.strokeC, 0.75)],
					[0.3, l.strokeC],
					[0.5, darken(l.strokeC, 0.55)],
					[0.7, lighten(l.strokeC, 0.5)],
					[1, darken(l.strokeC, 0.4)],
				])
			: solid(sk, l.strokeC)
		edge.setStyle(PaintStyle.Stroke)
		edge.setStrokeWidth(l.strokeW)
		edge.setStrokeJoin(StrokeJoin.Round)
		canvas.drawPath(path, edge)
		if (l.double) {
			canvas.save()
			canvas.clipPath(path, ClipOp.Intersect, true)
			edge.setStrokeWidth(l.strokeW * 2 + 8)
			canvas.drawPath(path, edge)
			// thin out a band, which leaves a second line inside the first
			const wear = stroked(sk, 'rgba(0,0,0,0.55)', l.strokeW * 2 + 5)
			wear.setStrokeJoin(StrokeJoin.Round)
			wear.setBlendMode(BlendMode.DstOut)
			canvas.drawPath(path, wear)
			canvas.restore()
		}
	}
}

/* ---------- pictures ---------- */

/** the largest side and area a single picture may have, in pixels */
const MAX_SIDE = 2400
const MAX_AREA = 4_000_000

interface Snapshot {
	image: SkImage
	hx: number
	hy: number
}

/** runs a drawing on a surface of its own and keeps the result as a picture */
function snapshot(
	ctx: PaintContext,
	hx: number,
	hy: number,
	draw: (canvas: SkCanvas) => void,
	wanted: number = ctx.scale,
): Snapshot {
	const scale = Math.min(
		wanted,
		MAX_SIDE / (2 * Math.max(hx, hy)),
		Math.sqrt(MAX_AREA / (4 * hx * hy)),
	)
	// whole pixels, so the picture is not stretched when it is put back
	const width = Math.max(1, Math.ceil(hx * 2 * scale - 0.001))
	const height = Math.max(1, Math.ceil(hy * 2 * scale - 0.001))
	const surface = ctx.sk.Surface.MakeOffscreen(width, height)
	if (!surface) throw new Error(`Could not make a ${width}×${height} surface`)
	const canvas = surface.getCanvas()
	canvas.clear(ctx.sk.Color('transparent'))
	canvas.scale(scale, scale)
	canvas.translate(width / scale / 2, height / scale / 2)
	draw(canvas)
	surface.flush()
	// a copy in ordinary memory can be drawn from the UI thread
	const onGraphics = surface.makeImageSnapshot()
	const image = onGraphics.makeNonTextureImage()
	onGraphics.dispose()
	surface.dispose()
	return { image, hx: width / scale / 2, hy: height / scale / 2 }
}

const drawSnapshot = (sk: SkiaApi, canvas: SkCanvas, s: Snapshot, paint: SkPaint) =>
	canvas.drawImageRectOptions(
		s.image,
		sk.XYWHRect(0, 0, s.image.width(), s.image.height()),
		sk.XYWHRect(-s.hx, -s.hy, s.hx * 2, s.hy * 2),
		FilterMode.Linear,
		MipmapMode.None,
		paint,
	)

/** the part of a prepared layer that depends on how it looks, not where it is */
type Look = Pick<PreparedLayer, 'image' | 'hx' | 'hy' | 'gx' | 'halo' | 'meter'>

const NOTHING: Look = { image: null, hx: 1, hy: 1, gx: 1, halo: null, meter: null }

/** the light a layer throws when it reacts by lighting up */
function paintHalo(ctx: PaintContext, l: CanvasLayer, picture: Snapshot): Halo | null {
	const strength = Math.min(1, l.amt)
	if (l.react !== 'glow' || strength <= 0) return null
	// the light's width at about half strength, which is where music mostly sits
	const sigma = 17 * strength * 0.5
	// it is all blur, so a coarse picture does
	return snapshot(
		ctx,
		picture.hx + sigma * 3,
		picture.hy + sigma * 3,
		(canvas) => {
			const paint = ctx.sk.Paint()
			paint.setImageFilter(
				ctx.sk.ImageFilter.MakeDropShadowOnly(0, 0, sigma, sigma, ctx.sk.Color(l.glowC), null),
			)
			drawSnapshot(ctx.sk, canvas, picture, paint)
		},
		ctx.scale * 0.4,
	)
}

/* ---------- text layers ---------- */

interface Words {
	/** half size of the picture */
	hx: number
	hy: number
	pad: number
	draw: (canvas: SkCanvas, paint: SkPaint) => void
}

function arrangeWords(ctx: PaintContext, l: CanvasLayer, content: string): Words {
	const pad = 10 + l.glow * 40 + l.shadow * 30 + l.strokeW * 2
	const style: Lettering = { font: l.font, size: l.size, weight: l.weight, spacing: l.spacing }
	const probe = solid(ctx.sk, '#ffffff')
	const widthOf = (text: string) => (text ? paragraph(ctx, style, text, probe).getLongestLine() : 0)
	/** how far under the middle of a line the letters stand */
	const drop = middleOf(l.font) * l.size
	let text = l.upper ? content.toUpperCase() : l.lower ? content.toLowerCase() : content
	if (l.wrap && !l.arc && !l.vertical) {
		const lines: string[] = []
		for (const word of text.split(' ')) {
			const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
			if (lines.length && widthOf(joined) <= l.w) lines[lines.length - 1] = joined
			else lines.push(word)
		}
		text = lines.join('\n')
	}
	const letters = Array.from(text)
	let hx: number
	let hy: number
	let draw: Words['draw']
	if (l.arc) {
		const radius = l.w / 2
		const span = Math.abs(l.arc)
		hx = hy = radius + l.size
		draw = (canvas, paint) =>
			letters.forEach((letter, i) => {
				const share = (i + 0.5) / letters.length
				const degrees =
					span >= 360
						? -90 + (i * 360) / letters.length
						: l.arc > 0
							? -90 - span / 2 + span * share
							: 90 + span / 2 - span * share
				const a = (degrees * Math.PI) / 180
				canvas.save()
				canvas.translate(Math.cos(a) * radius, Math.sin(a) * radius)
				canvas.rotate(l.arc > 0 ? degrees + 90 : degrees - 90, 0, 0)
				writeLine(ctx, canvas, style, letter, paint, 0, drop)
				canvas.restore()
			})
	} else if (l.vertical) {
		const step = l.size * 1.06 + l.spacing
		const upright = { ...style, spacing: 0 }
		hx = l.size
		hy = (letters.length * step) / 2 + l.size * 0.3
		draw = (canvas, paint) =>
			letters.forEach((letter, i) =>
				writeLine(
					ctx,
					canvas,
					upright,
					letter,
					paint,
					0,
					(i - (letters.length - 1) / 2) * step + drop,
				),
			)
	} else {
		const lines = text.split('\n')
		const widest = Math.max(1, ...lines.map(widthOf))
		// long titles shrink to the layer's width
		const fit = Math.min(1, l.w / widest)
		const step = l.size * 1.12
		hx = (widest * fit) / 2 + l.size * 0.35
		hy = (lines.length * step) / 2 + l.size * 0.3
		draw = (canvas, paint) => {
			canvas.save()
			canvas.scale(fit, fit)
			lines.forEach((one, i) =>
				writeLine(
					ctx,
					canvas,
					style,
					one,
					paint,
					0,
					((i - (lines.length - 1) / 2) * step) / fit + drop,
				),
			)
			canvas.restore()
		}
	}
	rememberExtent(l, { hx, hy })
	return { hx: hx + pad, hy: hy + pad, pad, draw }
}

function paintText(ctx: PaintContext, l: CanvasLayer, content: string): Look {
	const { sk } = ctx
	const words = arrangeWords(ctx, l, content)
	const { hx, hy, pad } = words
	const bold = needsFakeBold(l.font, l.weight) ? l.size / 44 : 0
	/** the letters filled with one colour */
	const letters = (canvas: SkCanvas, color: string, blend = BlendMode.SrcOver) => {
		const paint = solid(sk, color)
		paint.setBlendMode(blend)
		words.draw(canvas, paint)
		if (bold) {
			const edge = stroked(sk, color, bold)
			edge.setBlendMode(blend)
			words.draw(canvas, edge)
		}
	}
	const outline = (canvas: SkCanvas) => {
		const paint = stroked(sk, l.strokeC, l.strokeW * 2 + bold)
		paint.setStrokeJoin(StrokeJoin.Round)
		words.draw(canvas, paint)
	}
	// letters filled with a material are cut out of it beforehand
	const filled =
		l.mat === 'none' || l.mat === 'color'
			? null
			: snapshot(ctx, hx, hy, (canvas) => {
					letters(canvas, '#ffffff')
					const keep = sk.Paint()
					keep.setBlendMode(BlendMode.SrcIn)
					canvas.saveLayer(keep)
					paintMaterial(ctx, canvas, l, {
						x: -hx + pad,
						y: -hy + pad,
						w: (hx - pad) * 2,
						h: (hy - pad) * 2,
					})
					canvas.restore()
				})
	const face = (canvas: SkCanvas) => {
		if (filled) drawSnapshot(sk, canvas, filled, solid(sk, '#ffffff'))
		else letters(canvas, l.c1)
	}
	/** the letters' shadow alone */
	const cast = (canvas: SkCanvas, dy: number, blur: number, color: string, times: number) => {
		const layer = sk.Paint()
		layer.setImageFilter(
			sk.ImageFilter.MakeDropShadowOnly(0, dy, blur / 2, blur / 2, sk.Color(color), null),
		)
		for (let i = 0; i < times; i++) {
			canvas.saveLayer(layer)
			face(canvas)
			canvas.restore()
		}
	}
	const picture = snapshot(ctx, hx, hy, (canvas) => {
		if (l.mat === 'none') {
			// empty letters: only the part of the outline outside them
			if (!l.strokeW) return
			canvas.saveLayer()
			outline(canvas)
			letters(canvas, '#000000', BlendMode.DstOut)
			canvas.restore()
			return
		}
		if (l.strokeW) outline(canvas)
		if (l.shadow)
			cast(canvas, 6 * l.shadow, 14 * l.shadow, rgba('#000000', 0.4 + 0.5 * l.shadow), 1)
		if (l.glow) cast(canvas, 0, 30 * l.glow, l.glowC, 2)
		face(canvas)
	})
	filled?.image.dispose()
	return { ...picture, gx: picture.hx - pad, halo: paintHalo(ctx, l, picture), meter: null }
}

/* ---------- live parts ---------- */

/** parts kept inside their layer's outline */
const CLIPPED = ['bars', 'pixels', 'dots', 'mirror', 'line', 'sparks', 'neural']
/** parts with something that never changes drawn underneath */
const BACKED = ['radar', 'ring', 'vu', 'bar', 'sparks', 'dots', 'orbit']

const roundPen = (sk: SkiaApi, color: string, width: number) => {
	const paint = stroked(sk, color, width)
	paint.setStrokeCap(StrokeCap.Round)
	paint.setStrokeJoin(StrokeJoin.Round)
	return paint
}

const dotRows = (l: CanvasLayer, n: number) => Math.max(3, Math.floor(l.h / (l.w / n)))

/** the still parts of a live part */
function paintDial(ctx: PaintContext, canvas: SkCanvas, l: CanvasLayer, n: number) {
	const { sk } = ctx
	const { w, h } = l
	const size = Math.min(w, h)
	if (l.meter === 'radar') {
		const radius = size * 0.46
		for (let i = 1; i <= 4; i++)
			canvas.drawCircle(0, 0, (radius * i) / 4, roundPen(sk, rgba(l.m1, 0.45), 1))
		for (let i = 0; i < 8; i++)
			canvas.drawLine(
				0,
				0,
				Math.cos((i * TAU) / 8) * radius,
				Math.sin((i * TAU) / 8) * radius,
				roundPen(sk, rgba(l.m1, 0.22), 1),
			)
	} else if (l.meter === 'ring') {
		canvas.drawCircle(0, 0, size * 0.46, roundPen(sk, rgba(l.m2, 0.28), Math.max(2, size * 0.035)))
	} else if (l.meter === 'vu') {
		const pivot = h * 0.36
		const radius = Math.min(w * 0.46, h * 0.72)
		const box = sk.XYWHRect(-radius, pivot - radius, radius * 2, radius * 2)
		const arc = (from: number, to: number, color: string, width: number) => {
			const path = sk.Path.Make()
			path.addArc(box, from, to - from)
			canvas.drawPath(path, roundPen(sk, color, width))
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
				roundPen(sk, i > 7 ? l.m2 : l.m1, 1),
			)
		}
		writeLine(
			ctx,
			canvas,
			{ font: 'Roboto', size: Math.max(7, size * 0.14), weight: 700, spacing: 0 },
			'VU',
			solid(sk, l.m1),
			0,
			pivot - radius * 0.36,
		)
	} else if (l.meter === 'bar' || l.meter === 'sparks') {
		const width = l.meter === 'bar' ? Math.max(2, Math.min(h * 0.4, 8)) : 2.5
		const base = l.meter === 'bar' ? 0 : h * 0.3
		canvas.drawLine(
			-w / 2 + width,
			base,
			w / 2 - width,
			base,
			roundPen(sk, rgba(l.m2, 0.35), width),
		)
	} else if (l.meter === 'dots') {
		const slot = w / n
		const rows = dotRows(l, n)
		const unlit = solid(sk, rgba(l.m1, 0.12))
		for (let i = 0; i < n; i++)
			for (let k = 0; k < rows; k++)
				canvas.drawCircle(
					-w / 2 + (i + 0.5) * slot,
					h / 2 - ((k + 0.5) * h) / rows,
					Math.max(0.3, slot * 0.28),
					unlit,
				)
	} else if (l.meter === 'orbit') {
		for (let i = 0; i < 5; i++)
			canvas.drawCircle(0, 0, size * (0.12 + i * 0.085), roundPen(sk, rgba(l.m2, 0.4), 0.8))
	}
}

/** the spokes of a tape reel, painted once and turned each frame */
function paintHub(ctx: PaintContext, l: CanvasLayer): SkImage {
	const { sk } = ctx
	const m = Math.min(l.w, l.h)
	const half = m * 0.34
	return snapshot(ctx, half, half, (canvas) => {
		const body = solid(sk, l.m1)
		const hole = solid(sk, '#15151a')
		canvas.drawCircle(0, 0, m * 0.3, stroked(sk, l.m1, m * 0.05))
		const spoke = sk.Path.Make()
		spoke.addPoly(
			[
				{ x: -m * 0.035, y: 0 },
				{ x: -m * 0.075, y: -m * 0.29 },
				{ x: m * 0.075, y: -m * 0.29 },
				{ x: m * 0.035, y: 0 },
			],
			true,
		)
		for (let i = 0; i < 3; i++) {
			canvas.rotate(120, 0, 0)
			canvas.drawPath(spoke, body)
		}
		canvas.drawCircle(0, 0, m * 0.1, body)
		canvas.drawCircle(0, 0, Math.max(0.3, m * 0.04), hole)
		for (let i = 0; i < 6; i++)
			canvas.drawCircle(
				Math.cos((i * TAU) / 6) * m * 0.07,
				Math.sin((i * TAU) / 6) * m * 0.07,
				Math.max(0.3, m * 0.012),
				hole,
			)
	}).image
}

function meterSpec(ctx: PaintContext, l: CanvasLayer, path: SkPath): MeterSpec {
	const { sk } = ctx
	const { w, h, m1, m2, meter: kind } = l
	const n = Math.max(3, Math.round(l.count))
	const box = { x: -w / 2, y: -h / 2, w, h }
	let shader: SkShader | null = null
	let orbs: SkShader[] = []
	let colors: string[] = []
	let random: number[] = []
	const light = (color: string, alpha: number) => glowShader(sk, 0, 0, 1, color, alpha)
	if (kind === 'bars' || kind === 'spiral')
		shader = linearShader(sk, box, 90, [
			[0, m2],
			[1, m1],
		])
	if (kind === 'bar' || kind === 'sparks')
		shader = linearShader(sk, box, 0, [
			[0, m2],
			[1, m1],
		])
	if (kind === 'radar') {
		// a wedge that fades out behind the sweeping line, 1.5 radians long
		const end = 1.5 / TAU
		shader = sk.Shader.MakeSweepGradient(
			0,
			0,
			[rgba(m2, 0), rgba(m2, 0.75), rgba(m2, 0), rgba(m2, 0)].map((c) => sk.Color(c)),
			[0, end, end + 0.001, 1],
			TileMode.Clamp,
		)
	}
	if (kind === 'sparks') {
		orbs = [light(lighten(m1, 0.3), 0.9)]
		const next = seeded(l.seed)
		random = Array.from({ length: n * 6 }, () => [next(), next(), 0.5 + next() * 0.9]).flat()
	}
	if (kind === 'neural') {
		orbs = [light(m1, 0.7), light(m2, 0.7)]
		const next = seeded(l.seed)
		random = Array.from({ length: n * 4 }, () => next())
	}
	if (kind === 'orbit') orbs = [light(m1, 0.8), light(lighten(m1, 0.4), 0.9)]
	if (kind === 'dots') {
		const rows = dotRows(l, n)
		colors = Array.from({ length: rows }, (_, k) => mix(m1, m2, k / rows))
	}
	if (kind === 'mirror') {
		const lines = Math.max(1, Math.round(w / 3.4))
		colors = Array.from({ length: lines }, (_, i) => mix(m1, m2, i / lines))
	}
	return {
		kind,
		w,
		h,
		n,
		count: Math.round(l.count),
		odd: l.seed % 2 !== 0,
		a: m1,
		b: m2,
		lightA: lighten(m1, kind === 'radar' ? 0.4 : kind === 'orbit' ? 0.6 : 0.5),
		paleA: lighten(m1, kind === 'bar' ? 0.35 : 0.5),
		lightB: lighten(m2, 0.5),
		shader,
		orbs,
		blur: kind === 'ring' ? sk.MaskFilter.MakeBlur(BlurStyle.Normal, 5, true) : null,
		clip: CLIPPED.includes(kind) ? path : null,
		colors,
		random,
		hub: kind === 'reel' ? paintHub(ctx, l) : null,
	}
}

/* ---------- one layer ---------- */

/** how far shadows, glow and outlines reach beyond the outline */
const reachOf = (l: CanvasLayer) => 6 + l.glow * 44 + l.shadow * 40 + l.strokeW

function paintLook(ctx: PaintContext, l: CanvasLayer, content: string): Look {
	if (l.type === 'text') return content ? paintText(ctx, l, content) : NOTHING
	const outline = outlineOf(l, ctx.playing)
	const path = pathOf(ctx.sk, outline)
	if (l.type === 'meter') {
		const meter = meterSpec(ctx, l, path)
		const dressed =
			l.mat !== 'none' ||
			l.strokeW ||
			l.glow ||
			l.shadow ||
			l.inset ||
			l.bevel ||
			l.gloss ||
			BACKED.includes(l.meter)
		if (!dressed)
			return { image: null, hx: outline.hx, hy: outline.hy, gx: outline.hx, halo: null, meter }
		const pad = Math.max(10, reachOf(l))
		const picture = snapshot(ctx, outline.hx + pad, outline.hy + pad, (canvas) => {
			paintShape(ctx, canvas, l, outline, path)
			canvas.save()
			if (meter.clip) canvas.clipPath(meter.clip, ClipOp.Intersect, true)
			paintDial(ctx, canvas, l, meter.n)
			canvas.restore()
		})
		return { ...picture, gx: outline.hx, halo: paintHalo(ctx, l, picture), meter }
	}
	const pad = reachOf(l)
	const picture = snapshot(ctx, outline.hx + pad, outline.hy + pad, (canvas) =>
		paintShape(ctx, canvas, l, outline, path),
	)
	return { ...picture, gx: outline.hx, halo: paintHalo(ctx, l, picture), meter: null }
}

/** the words a text layer should be painted with; '' while there is nothing to paint */
function contentOf(ctx: PaintContext, l: CanvasLayer): string {
	if (l.type !== 'text') return ''
	if (ctx.waitingForFonts && ctx.hasFont && !ctx.hasFont(l.font)) return ''
	return l.bind ? ctx.words(l) : l.text
}

/** everything outside the layer itself that its picture depends on */
function changing(ctx: PaintContext, l: CanvasLayer): string {
	const parts = [String(ctx.scale)]
	if (l.type === 'text')
		parts.push(contentOf(ctx, l), !ctx.hasFont || ctx.hasFont(l.font) ? 'font' : 'standin')
	if (l.type === 'shape' && l.shape === 'ic_pp') parts.push(ctx.playing ? 'playing' : 'paused')
	// the needle gauge's label uses the phone font, so only art can still change a live part
	if (l.mat === 'cover') parts.push(ctx.cover?.key ?? '')
	return parts.join('\u0001')
}

/** properties that move or wire a layer without changing its picture */
const NOT_LOOKS: (keyof CanvasLayer)[] = [
	'id',
	'name',
	'group',
	'x',
	'y',
	'r',
	'flip',
	'o',
	'blend',
	'hide',
	'lock',
	'repeat',
	'copies',
	'spread',
	'stepX',
	'stepY',
	'turnCopies',
	'text',
	'bind',
	'strokes',
	'action',
	'react',
	'source',
	'amt',
]
const LOOKS = (Object.keys(LAYER_DEFAULTS) as (keyof CanvasLayer)[]).filter(
	(key) => !NOT_LOOKS.includes(key),
)

const looks = new WeakMap<CanvasLayer, string>()
const drawings = new WeakMap<CanvasLayer['strokes'], string>()

function lookOf(l: CanvasLayer): string {
	let known = looks.get(l)
	if (known === undefined) {
		const values: unknown[] = LOOKS.map((key) => l[key])
		// lighting up needs a second picture
		values.push(l.react === 'glow' ? l.amt : 0)
		known = JSON.stringify(values)
		if (l.type === 'draw') {
			let strokes = drawings.get(l.strokes)
			if (strokes === undefined) drawings.set(l.strokes, (strokes = JSON.stringify(l.strokes)))
			known += strokes
		}
		looks.set(l, known)
	}
	return known
}

const BLEND: Record<BlendName, BlendMode> = {
	normal: BlendMode.SrcOver,
	multiply: BlendMode.Multiply,
	screen: BlendMode.Screen,
	overlay: BlendMode.Overlay,
	lighter: BlendMode.Plus,
}

function place(l: CanvasLayer, look: Look): PreparedLayer {
	const placement = placementOf(l)
	return {
		...look,
		key: l.id,
		place: placement,
		copies: copiesOf(placement),
		react: l.react,
		source: l.source,
		amt: l.amt,
		o: l.o,
		blend: BLEND[l.blend] ?? BlendMode.SrcOver,
		seed: l.seed,
	}
}

const imagesOf = (l: Look): SkImage[] =>
	[l.image, l.halo?.image, l.meter?.hub].filter((image): image is SkImage => !!image)

/** one layer, painted */
export const prepareLayer = (ctx: PaintContext, l: CanvasLayer): PreparedLayer =>
	place(l, paintLook(ctx, l, contentOf(ctx, l)))

/* ---------- the whole skin ---------- */

interface Entry {
	key: string
	look: Look
	from: CanvasLayer
	ready: PreparedLayer
}

interface Run {
	ready: PreparedLayer[]
}

/** pictures kept between paintings */
export interface PaintCache {
	layers: Map<string, Entry>
	runs: Map<string, Run>
	shown: PreparedLayer[]
}

export const createPaintCache = (): PaintCache => ({
	layers: new Map(),
	runs: new Map(),
	shown: [],
})

export interface Prepared {
	/** bottom to top */
	layers: PreparedLayer[]
	/** false when this is what was there already */
	changed: boolean
	/** pictures no longer used; free them once no frame can be drawing them */
	retired: SkImage[]
}

/** nothing about it moves or changes while the skin is on screen */
const isStill = (l: CanvasLayer) =>
	!l.react &&
	l.blend === 'normal' &&
	l.type !== 'meter' &&
	!(l.type === 'shape' && l.shape === 'ic_pp') &&
	!(l.type === 'text' && l.bind)

const identities = new WeakMap<CanvasLayer, number>()
let counted = 0
const identity = (l: CanvasLayer) => {
	let known = identities.get(l)
	if (known === undefined) identities.set(l, (known = ++counted))
	return known
}

/**
 * Paints a run of still layers into one picture, so each frame covers those
 * pixels once instead of once per layer. Keeps them apart when that is smaller.
 */
function mergeStill(ctx: PaintContext, run: PreparedLayer[]): PreparedLayer[] {
	const area = ctx.area ?? { left: 0, top: 0, right: CANVAS.width, bottom: CANVAS.height }
	let left = area.right
	let top = area.bottom
	let right = area.left
	let bottom = area.top
	let apart = 0
	for (const l of run) {
		if (!l.image) continue
		for (const copy of l.copies) {
			// a turned picture can reach as far as its diagonal
			const reach = Math.hypot(l.hx, l.hy)
			const rx = copy.r ? reach : l.hx
			const ry = copy.r ? reach : l.hy
			left = Math.max(area.left, Math.min(left, copy.x - rx))
			top = Math.max(area.top, Math.min(top, copy.y - ry))
			right = Math.min(area.right, Math.max(right, copy.x + rx))
			bottom = Math.min(area.bottom, Math.max(bottom, copy.y + ry))
			apart += l.hx * l.hy * 4
		}
	}
	if (run.length < 2 || right <= left || bottom <= top || apart <= (right - left) * (bottom - top))
		return run
	// edges on whole pixels keep thin lines as sharp as they were apart
	left = Math.floor(left * ctx.scale) / ctx.scale
	top = Math.floor(top * ctx.scale) / ctx.scale
	const hx = Math.ceil((right - left) * ctx.scale) / ctx.scale / 2
	const hy = Math.ceil((bottom - top) * ctx.scale) / ctx.scale / 2
	const picture = snapshot(ctx, hx, hy, (canvas) => {
		canvas.translate(-left - hx, -top - hy)
		drawFrame(ctx.sk, canvas, run, SILENCE)
	})
	for (const l of run) for (const image of imagesOf(l)) image.dispose()
	const placement = placementOf({ ...LAYER_DEFAULTS, x: left + hx, y: top + hy })
	return [
		{
			...picture,
			key: run.map((l) => l.key).join('+'),
			gx: picture.hx,
			place: placement,
			copies: copiesOf(placement),
			react: '',
			source: 'time',
			amt: 0,
			o: 1,
			blend: BlendMode.SrcOver,
			seed: 0,
			halo: null,
			meter: null,
		},
	]
}

/**
 * Everything a frame needs. Pass the same cache again and only what changed (the
 * clock, the song, the play sign) is painted anew. With `merge` off every layer
 * keeps a picture of its own, so that editing one repaints only that one, and
 * moving it repaints nothing.
 */
export function prepareSkin(
	ctx: PaintContext,
	layers: CanvasLayer[],
	cache: PaintCache,
	merge: boolean = true,
): Prepared {
	const list: PreparedLayer[] = []
	const retired: SkImage[] = []
	const usedLayers = new Set<string>()
	const usedRuns = new Set<string>()
	const visible = merge ? layers.filter((l) => !l.hide) : layers
	for (let i = 0; i < visible.length; i++) {
		const first = visible[i]
		const run = [first]
		if (merge && isStill(first))
			while (i + 1 < visible.length && isStill(visible[i + 1])) run.push(visible[++i])
		if (run.length > 1) {
			const key = run.map((l) => `${identity(l)}\u0002${changing(ctx, l)}`).join('\u0003')
			let kept = cache.runs.get(key)
			if (!kept) {
				kept = {
					ready: mergeStill(
						ctx,
						run.map((l) => prepareLayer(ctx, l)),
					),
				}
				cache.runs.set(key, kept)
			}
			usedRuns.add(key)
			list.push(...kept.ready)
			continue
		}
		usedLayers.add(first.id)
		const entry = cache.layers.get(first.id)
		// a hidden layer keeps its picture for when it is shown again
		if (first.hide) continue
		const key = `${lookOf(first)}\u0002${changing(ctx, first)}`
		if (entry && entry.key === key) {
			if (entry.from !== first) {
				entry.from = first
				entry.ready = place(first, entry.look)
			}
			list.push(entry.ready)
			continue
		}
		if (entry) retired.push(...imagesOf(entry.look))
		const look = paintLook(ctx, first, contentOf(ctx, first))
		const made = { key, look, from: first, ready: place(first, look) }
		cache.layers.set(first.id, made)
		list.push(made.ready)
	}
	for (const [id, entry] of cache.layers)
		if (!usedLayers.has(id)) {
			retired.push(...imagesOf(entry.look))
			cache.layers.delete(id)
		}
	for (const [key, run] of cache.runs)
		if (!usedRuns.has(key)) {
			for (const l of run.ready) retired.push(...imagesOf(l))
			cache.runs.delete(key)
		}
	const changed = list.length !== cache.shown.length || list.some((l, i) => l !== cache.shown[i])
	cache.shown = list
	return { layers: list, changed, retired }
}

/** every picture in the cache, for freeing when the canvas goes away */
export function emptyPaintCache(cache: PaintCache): SkImage[] {
	const images: SkImage[] = []
	for (const entry of cache.layers.values()) images.push(...imagesOf(entry.look))
	for (const run of cache.runs.values()) for (const l of run.ready) images.push(...imagesOf(l))
	cache.layers.clear()
	cache.runs.clear()
	cache.shown = []
	return images
}

/**
 * Pixels per canvas unit for a skin: as sharp as wanted unless its pictures
 * would then take too much memory. Moves in steps, so small edits keep it.
 */
export function pictureScale(layers: CanvasLayer[], wanted: number, budget: number): number {
	let area = 0
	for (const l of layers) {
		if (l.hide) continue
		const pad = reachOf(l) * 2
		const size = l.type === 'text' ? textExtent(l) : null
		area += size ? (size.hx * 2 + pad + 20) * (size.hy * 2 + pad + 20) : (l.w + pad) * (l.h + pad)
	}
	if (area * wanted * wanted <= budget) return wanted
	return Math.max(0.5, Math.floor(Math.sqrt(budget / area) * 4) / 4)
}
