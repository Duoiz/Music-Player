/**
 * Paints the few pictures the rest of the app wears from a skin: a card, a bar
 * and the screen background, each from one of the skin's own materials. A wash
 * is laid over a picture only as far as its lettering needs to stay readable.
 */
import { AlphaType, BlendMode, ColorType, ImageFormat, Skia, type SkImage } from '@shopify/react-native-skia'
import { composite, contrastRatio, luminance, withAlpha } from '../utils/color'
import { createPaintCache, emptyPaintCache, prepareSkin } from './paint'
import { resolveLayer, type CanvasLayer } from './types'

export interface PaintedSurface {
	base64: string
	format: 'png' | 'jpg'
	/** the colour it shows near the top, in the middle and near the bottom */
	colors: [string, string, string]
}

export interface SurfaceRequest {
	layer: Partial<CanvasLayer>
	/** design units */
	width: number
	height: number
	/** pixels per design unit */
	scale: number
	/** what shows through a see-through material */
	behind: string
	/** the lettering that will sit on it, and the contrast it needs */
	ink: string
	contrast: number
	format: 'png' | 'jpg'
}

/** the grid the finished picture is sampled on */
const ACROSS = 12
const DOWN = 9

const toHex = (r: number, g: number, b: number) =>
	`#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`

/** the picture shrunk to a handful of colours, as seen over `behind` */
function sample(image: SkImage, behind: string): string[] {
	const surface = Skia.Surface.MakeOffscreen(ACROSS, DOWN)
	if (!surface) return []
	const canvas = surface.getCanvas()
	canvas.drawColor(Skia.Color(behind))
	canvas.drawImageRect(
		image,
		Skia.XYWHRect(0, 0, image.width(), image.height()),
		Skia.XYWHRect(0, 0, ACROSS, DOWN),
		Skia.Paint()
	)
	surface.flush()
	const pixels = surface
		.makeImageSnapshot()
		.makeNonTextureImage()
		// asked for in this order, whatever order the phone keeps them in
		?.readPixels(0, 0, {
			width: ACROSS,
			height: DOWN,
			colorType: ColorType.RGBA_8888,
			alphaType: AlphaType.Unpremul,
		})
	surface.dispose()
	if (!pixels) return []
	return Array.from({ length: ACROSS * DOWN }, (_, i) => toHex(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]))
}

/**
 * How much black (for light lettering) or white (for dark) has to go over the
 * colours before the lettering stands out on nearly all of them.
 */
export function washFor(colors: string[], ink: string, contrast: number): { color: string; alpha: number } {
	const color = luminance(ink) > 0.35 ? '#000000' : '#FFFFFF'
	if (!colors.length) return { color, alpha: 0 }
	for (let step = 0; step <= 14; step++) {
		const alpha = step * 0.05
		const washed = colors.map((c) => composite(withAlpha(color, alpha), c))
		const readable = washed.filter((c) => contrastRatio(ink, c) >= contrast).length
		// a few bright flecks in a material don't make it unreadable
		if (readable >= washed.length * 0.85) return { color, alpha }
	}
	return { color, alpha: 0.72 }
}

const average = (colors: string[]) => {
	if (!colors.length) return '#202020'
	const sum = [0, 0, 0]
	for (const c of colors) for (let k = 0; k < 3; k++) sum[k] += parseInt(c.slice(1 + k * 2, 3 + k * 2), 16)
	return toHex(sum[0] / colors.length, sum[1] / colors.length, sum[2] / colors.length)
}

/** null when the phone could not paint it; the app then keeps its plain colours */
export function paintSurface(request: SurfaceRequest): PaintedSurface | null {
	const { width, height, scale } = request
	const layer = resolveLayer({
		...request.layer,
		id: 'surface',
		type: 'shape',
		shape: 'rect',
		x: width / 2,
		y: height / 2,
		w: width,
		h: height,
		r: 0,
		o: 1,
		// edges, corners and cut-outs belong to the view the picture sits in
		corner: 0,
		warp: '',
		repeat: '',
		strokeW: 0,
		shadow: 0,
		glow: 0,
		react: '',
		action: '',
		blend: 'normal',
		hide: false,
	})
	const cache = createPaintCache()
	const out = Skia.Surface.MakeOffscreen(Math.round(width * scale), Math.round(height * scale))
	if (!out) return null
	try {
		const [ready] = prepareSkin(
			{
				sk: Skia,
				fonts: Skia.TypefaceFontProvider.Make(),
				scale,
				playing: false,
				words: () => '',
				area: { left: -40, top: -40, right: width + 40, bottom: height + 40 },
			},
			[layer],
			cache,
			false
		).layers
		if (!ready?.image) return null
		const canvas = out.getCanvas()
		canvas.save()
		canvas.scale(scale, scale)
		canvas.drawImageRect(
			ready.image,
			Skia.XYWHRect(0, 0, ready.image.width(), ready.image.height()),
			Skia.XYWHRect(width / 2 - ready.hx, height / 2 - ready.hy, ready.hx * 2, ready.hy * 2),
			Skia.Paint()
		)
		canvas.restore()
		out.flush()

		const before = out.makeImageSnapshot().makeNonTextureImage()
		if (!before) return null
		const wash = washFor(sample(before, request.behind), request.ink, request.contrast)
		if (wash.alpha > 0) {
			const paint = Skia.Paint()
			paint.setColor(Skia.Color(withAlpha(wash.color, wash.alpha)))
			// only over what is painted, so see-through materials stay see-through
			paint.setBlendMode(BlendMode.SrcATop)
			canvas.drawRect(Skia.XYWHRect(0, 0, width * scale, height * scale), paint)
			out.flush()
		}
		const image = out.makeImageSnapshot().makeNonTextureImage()
		if (!image) return null
		const grid = sample(image, request.behind)
		const row = (from: number) => average(grid.slice(from * ACROSS, (from + 3) * ACROSS))
		return {
			base64: image.encodeToBase64(request.format === 'jpg' ? ImageFormat.JPEG : ImageFormat.PNG, 90),
			format: request.format,
			colors: [row(0), row(3), row(6)],
		}
	} finally {
		for (const image of emptyPaintCache(cache)) image.dispose()
		out.dispose()
	}
}
