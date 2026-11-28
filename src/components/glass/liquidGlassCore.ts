/**
 * Liquid Glass rendering core (no React, so it can run headless).
 *
 * Each glass surface is a rounded slab with a curved bevel. For every pixel we
 * take the bevel's slope, bend the viewing ray with Snell's law
 * (n1 sin t1 = n2 sin t2, n1 = 1 for air) and sample the wallpaper where the
 * bent ray lands. Skia can only sample what it drew itself, so the glass
 * refracts the Skia wallpaper, not React Native views behind it.
 */
import { BlurStyle, FilterMode, MipmapMode, PaintStyle, Skia, StrokeCap, TileMode } from '@shopify/react-native-skia'
import type { SkImage, SkRuntimeEffect } from '@shopify/react-native-skia'
import type { LiquidGlassConfig } from '../../types'
import { mix, withAlpha } from '../../utils/color'

export const LIQUID_GLASS_SKSL = `
uniform shader sharpImage;
uniform shader softImage;
uniform float2 origin;      // surface position on the wallpaper, in points
uniform float2 size;        // surface size, in points
uniform float radius;
uniform float ior;
uniform float depth;
uniform float bevel;
uniform float tint;
uniform float dispersion;
uniform float opacity;      // alpha of the flat middle; the rim stays opaque
uniform float pixelRatio;

float sdBox(float2 p, float2 h, float r) {
  float2 q = abs(p) - (h - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// outward edge normal of the rounded rectangle
float2 edgeNormal(float2 p, float2 h, float r) {
  float2 q = abs(p) - (h - r);
  float2 n;
  if (q.x > 0.0 && q.y > 0.0) {
    n = normalize(q);
  } else {
    n = q.x > q.y ? float2(1.0, 0.0) : float2(0.0, 1.0);
  }
  return n * float2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
}

// x = lateral ray offset in points, y = incidence angle
float2 refraction(float inside, float b, float d, float n) {
  float t = clamp(inside / b, 0.02, 1.0);
  float u = 1.0 - t;
  float height = sqrt(1.0 - u * u);
  float slope = (d / b) * u / height;
  float theta1 = atan(slope);
  float theta2 = asin(sin(theta1) / max(n, 1.0));
  return float2((0.35 * d + d * height) * tan(theta1 - theta2), theta1);
}

float3 backdrop(float2 q, float frost) {
  return mix(float3(sharpImage.eval(q).rgb), float3(softImage.eval(q).rgb), frost);
}

half4 main(float2 xy) {
  float2 h = size * 0.5;
  if (h.x < 0.5 || h.y < 0.5) {
    return half4(0.0);
  }
  float2 rel = xy - h;
  float r = min(radius, min(h.x, h.y));
  float dist = sdBox(rel, h, r);
  float coverage = clamp(0.5 - dist * pixelRatio, 0.0, 1.0);
  if (coverage <= 0.0) {
    return half4(0.0);
  }

  float inside = max(-dist, 0.0);
  float limit = min(h.x, h.y);
  // thin bars get a narrower bevel so their middle stays calm under labels
  float b = max(min(bevel, min(r, limit * 0.6)), 0.001);
  float d = min(depth, limit * 0.9);
  float2 n = edgeNormal(rel, h, r);

  // red bends least and blue most (dispersion)
  float2 g = refraction(inside, b, d, ior);
  float offsetRed = refraction(inside, b, d, ior - dispersion).x;
  float offsetBlue = refraction(inside, b, d, ior + dispersion).x;

  // the curved rim stays clear so the bending reads; frost builds toward the middle
  float flatness = smoothstep(0.0, 0.5, inside / b);
  float2 p = origin + xy;
  float3 c = float3(
    backdrop(p - n * offsetRed, flatness).r,
    backdrop(p - n * g.x, flatness).g,
    backdrop(p - n * offsetBlue, flatness).b);
  float luma = dot(c, float3(0.299, 0.587, 0.114));
  c = clamp(mix(float3(luma), c, 1.45), 0.0, 1.0);
  c = mix(c, float3(1.0), tint * (0.35 + 0.65 * flatness));

  // Fresnel reflection (Schlick); none when the index matches air
  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  float fresnel = (f0 + (1.0 - f0) * pow(1.0 - cos(g.y), 5.0)) * clamp((ior - 1.0) * 4.0, 0.0, 1.0);
  c = mix(c, float3(1.0), clamp(fresnel, 0.0, 1.0) * 0.28);

  float facing = dot(n, normalize(float2(-0.55, -0.83)));
  float rim = (1.0 - smoothstep(0.0, 2.0, inside)) * (0.3 + 0.7 * facing * facing);
  c = mix(c, float3(1.0), rim * 0.9);

  float alpha = coverage * mix(1.0, opacity, flatness);
  return half4(half3(c * alpha), half(alpha));
}
`

let cachedEffect: SkRuntimeEffect | null | undefined

/** Compiles the shader once. Returns null if the device rejects it, so callers can fall back. */
export function getLiquidGlassEffect(): SkRuntimeEffect | null {
	if (cachedEffect === undefined) {
		try {
			cachedEffect = Skia.RuntimeEffect.Make(LIQUID_GLASS_SKSL)
		} catch (error) {
			console.warn('Liquid Glass shader failed to compile:', error)
			cachedEffect = null
		}
	}
	return cachedEffect
}

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
	typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

/** Themes can arrive from imported skin codes, so every number is range checked. */
export function resolveGlassConfig(config?: Partial<LiquidGlassConfig>): LiquidGlassConfig {
	return {
		ior: clamp(config?.ior, 1, 2.4, 1.5),
		depth: clamp(config?.depth, 0, 64, 40),
		bevel: clamp(config?.bevel, 1, 44, 30),
		dispersion: clamp(config?.dispersion, 0, 0.1, 0.03),
		blur: clamp(config?.blur, 0, 24, 6),
		tint: clamp(config?.tint, 0, 0.7, 0.32),
	}
}

// ------------------------------------------------------------------
// Wallpaper: the colourful layer the glass bends
// ------------------------------------------------------------------

export type WallpaperVariant = 'screen' | 'player'

/** [x, y, radius, colour index, blur] on a 412 x 915 reference screen */
type Dot = [number, number, number, number, number]

interface Composition {
	blobs: Dot[]
	dots: Dot[]
	/** [x, y, radius, width, alpha]: thin glass-like hoops that make the bending visible */
	rings: [number, number, number, number, number][]
	/** [x1, y1, x2, y2, width, colour index or -1 for white, alpha] */
	lines: [number, number, number, number, number, number, number][]
}

const REFERENCE_WIDTH = 412
const REFERENCE_HEIGHT = 915

const COMPOSITIONS: Record<WallpaperVariant, Composition> = {
	screen: {
		blobs: [
			[60, 80, 210, 0, 30],
			[372, 390, 200, 1, 30],
			[70, 825, 190, 2, 24],
			[330, 880, 150, 3, 20],
		],
		dots: [
			[392, 110, 30, 4, 0],
			[28, 182, 22, 1, 0],
			[22, 772, 34, 3, 0],
			[398, 846, 44, 4, 0],
		],
		rings: [
			[352, 250, 62, 3, 0.7],
			[44, 520, 92, 2, 0.55],
		],
		lines: [
			[-30, 660, 450, 540, 10, -1, 0.75],
			[-30, 372, 450, 214, 4, -1, 0.6],
		],
	},
	player: {
		blobs: [
			[75, 125, 215, 0, 24],
			[372, 360, 210, 1, 20],
			[75, 665, 165, 2, 14],
			[302, 845, 150, 3, 10],
		],
		dots: [
			[396, 604, 62, 4, 0],
			[22, 800, 54, 1, 0],
			[96, 504, 40, 3, 0],
			[292, 892, 46, -1, 0],
		],
		rings: [
			[362, 128, 74, 3, 0.7],
			[40, 330, 56, 2, 0.6],
		],
		lines: [
			[-30, 770, 450, 545, 12, -1, 0.75],
			[-30, 878, 450, 653, 8, 2, 0.4],
		],
	},
}

/** The theme's own colours for the wallpaper. */
export interface WallpaperScheme {
	base: string
	colors: string[]
	/** 0 - 1, how strong the shapes are */
	intensity: number
	/** album colours are lightened behind dark text and darkened behind light text */
	darkText: boolean
}

export const DEFAULT_SCHEME: WallpaperScheme = {
	base: '#EAE4FA',
	colors: ['#FF9C8A', '#5FD2F4', '#A98BFF', '#FFC96B', '#FF6FA8'],
	intensity: 1,
	darkText: true,
}

/** Minimum relative luminance for colours sitting behind dark text. */
const MIN_LUMINANCE = 0.38

const relativeLuminance = (rgb: number[]) => {
	const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Raises the lightness of a #RRGGBB colour until dark text stays readable on
 * it, keeping the hue so dark album art still gives a colourful wallpaper.
 * Greys stay grey.
 */
export function lightenForText(color: string): string | null {
	const match = /^#([0-9a-f]{6})$/i.exec(color.trim())
	if (!match) return null
	const source = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16) / 255)
	if (relativeLuminance(source) >= MIN_LUMINANCE) return color.trim()

	const [r, g, b] = source
	const max = Math.max(r, g, b)
	const min = Math.min(r, g, b)
	const chroma = max - min
	let hue = 0
	if (chroma > 0) {
		if (max === r) hue = ((g - b) / chroma + 6) % 6
		else if (max === g) hue = (b - r) / chroma + 2
		else hue = (r - g) / chroma + 4
	}
	let lightness = (max + min) / 2
	const original = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * lightness - 1))
	const saturation = original < 0.12 ? original : Math.max(original, 0.65)

	let rgb = source
	for (let i = 0; i < 50 && relativeLuminance(rgb) < MIN_LUMINANCE; i++) {
		lightness = Math.min(1, lightness + 0.02)
		const c = (1 - Math.abs(2 * lightness - 1)) * saturation
		const x = c * (1 - Math.abs((hue % 2) - 1))
		const sector = [
			[c, x, 0],
			[x, c, 0],
			[0, c, x],
			[0, x, c],
			[x, 0, c],
			[c, 0, x],
		][Math.floor(hue) % 6]
		rgb = sector.map((v) => v + lightness - c / 2)
	}
	return `#${rgb
		.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'))
		.join('')}`
}

export interface Wallpaper {
	sharp: SkImage
	/** blurred copy used for the frosted middle of each surface */
	soft: SkImage
	width: number
	height: number
}

/** The blurred copy needs far fewer pixels than the sharp one. */
const SOFT_SCALE = 0.35

/**
 * Paints the wallpaper into two images.
 * @param palette optional album-art colours that replace the large blobs
 */
export function makeWallpaper(
	width: number,
	height: number,
	scale: number,
	blur: number,
	variant: WallpaperVariant,
	palette: string[] = [],
	scheme: WallpaperScheme = DEFAULT_SCHEME
): Wallpaper | null {
	const pixelWidth = Math.max(1, Math.round(width * scale))
	const pixelHeight = Math.max(1, Math.round(height * scale))
	const softWidth = Math.max(1, Math.round(pixelWidth * SOFT_SCALE))
	const softHeight = Math.max(1, Math.round(pixelHeight * SOFT_SCALE))
	const surface = Skia.Surface.MakeOffscreen(pixelWidth, pixelHeight)
	const softSurface = Skia.Surface.MakeOffscreen(softWidth, softHeight)
	if (!surface || !softSurface) return null

	const composition = COMPOSITIONS[variant]
	const tints = palette
		.map((c) => (scheme.darkText ? lightenForText(c) : mix(c, '#000000', 0.5)))
		.filter((c): c is string => c !== null)
	const colors = scheme.colors.length > 0 ? scheme.colors : DEFAULT_SCHEME.colors
	const colorAt = (i: number) => (i < 0 ? '#FFFFFF' : colors[i % colors.length])
	const strength = 0.35 + 0.65 * Math.min(1, Math.max(0, scheme.intensity))
	const sx = width / REFERENCE_WIDTH
	const sy = height / REFERENCE_HEIGHT

	const canvas = surface.getCanvas()
	canvas.scale(pixelWidth / width, pixelHeight / height)
	canvas.drawColor(Skia.Color(scheme.base))

	const brush = (color: string, alpha: number) => {
		const paint = Skia.Paint()
		paint.setAntiAlias(true)
		paint.setColor(Skia.Color(withAlpha(color, alpha * strength)))
		return paint
	}
	const drawDot = ([x, y, r, , soften]: Dot, color: string) => {
		const paint = brush(color, 1)
		if (soften > 0) paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, soften * sx, true))
		canvas.drawCircle(x * sx, y * sy, r * sx, paint)
	}
	const stroke = (color: string, alpha: number, strokeWidth: number) => {
		const paint = brush(color, alpha)
		paint.setStyle(PaintStyle.Stroke)
		paint.setStrokeCap(StrokeCap.Round)
		paint.setStrokeWidth(strokeWidth * sx)
		return paint
	}

	composition.blobs.forEach((dot, i) => {
		drawDot(dot, tints.length > 0 ? tints[i % tints.length] : colorAt(dot[3]))
	})
	composition.rings.forEach(([x, y, r, strokeWidth, alpha]) => {
		canvas.drawCircle(x * sx, y * sy, r * sx, stroke('#FFFFFF', alpha, strokeWidth))
	})
	composition.lines.forEach(([x1, y1, x2, y2, strokeWidth, index, alpha]) => {
		canvas.drawLine(x1 * sx, y1 * sy, x2 * sx, y2 * sy, stroke(colorAt(index), alpha, strokeWidth))
	})
	composition.dots.forEach((dot) => drawDot(dot, colorAt(dot[3])))
	surface.flush()
	const sharp = surface.makeImageSnapshot().makeNonTextureImage()

	const softCanvas = softSurface.getCanvas()
	const softPaint = Skia.Paint()
	softPaint.setAntiAlias(true)
	if (blur > 0) {
		const sigma = blur * scale * SOFT_SCALE
		softPaint.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Clamp, null))
	}
	softCanvas.drawImageRect(
		sharp,
		Skia.XYWHRect(0, 0, pixelWidth, pixelHeight),
		Skia.XYWHRect(0, 0, softWidth, softHeight),
		softPaint
	)
	softSurface.flush()
	const soft = softSurface.makeImageSnapshot().makeNonTextureImage()

	return { sharp, soft, width, height }
}

/** Image shader that is addressed in points, for drawing outside React. */
export function wallpaperShader(image: SkImage, width: number, height: number) {
	const matrix = Skia.Matrix()
	matrix.scale(width / image.width(), height / image.height())
	return image.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None, matrix)
}
