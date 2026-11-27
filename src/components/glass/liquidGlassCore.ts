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

/** [x, y, radius, colour, blur] on a 412 x 915 reference screen */
type Dot = [number, number, number, string, number]

interface Composition {
	base: string
	blobs: Dot[]
	dots: Dot[]
	/** [x1, y1, x2, y2, width, colour] */
	lines: [number, number, number, number, number, string][]
}

const REFERENCE_WIDTH = 412
const REFERENCE_HEIGHT = 915

const COMPOSITIONS: Record<WallpaperVariant, Composition> = {
	screen: {
		base: '#EAE4FA',
		blobs: [
			[60, 80, 210, '#FFAE9C', 30],
			[372, 390, 200, '#8FDDF7', 30],
			[70, 825, 190, '#BBA4FF', 24],
			[330, 880, 150, '#FFC96B', 20],
		],
		dots: [
			[392, 110, 30, '#FF6F7F', 0],
			[28, 182, 22, '#35C6F0', 0],
			[22, 772, 34, '#FFAA3C', 0],
			[398, 846, 44, '#FF6FA8', 0],
		],
		lines: [[-30, 660, 450, 540, 10, 'rgba(255,255,255,0.75)']],
	},
	player: {
		base: '#DCD3F7',
		blobs: [
			[75, 125, 215, '#FF9C8A', 24],
			[372, 360, 210, '#5FD2F4', 20],
			[75, 665, 165, '#A98BFF', 14],
			[302, 845, 150, '#FFC96B', 10],
		],
		dots: [
			[396, 604, 62, '#FF6FA8', 0],
			[22, 800, 54, '#3FB8F0', 0],
			[96, 504, 40, '#FFAA3C', 0],
			[292, 892, 46, '#FFF4DE', 0],
		],
		lines: [
			[-30, 770, 450, 545, 12, 'rgba(255,255,255,0.75)'],
			[-30, 878, 450, 653, 8, 'rgba(123,92,240,0.4)'],
		],
	},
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
	palette: string[] = []
): Wallpaper | null {
	const pixelWidth = Math.max(1, Math.round(width * scale))
	const pixelHeight = Math.max(1, Math.round(height * scale))
	const surface = Skia.Surface.MakeOffscreen(pixelWidth, pixelHeight)
	const softSurface = Skia.Surface.MakeOffscreen(pixelWidth, pixelHeight)
	if (!surface || !softSurface) return null

	const composition = COMPOSITIONS[variant]
	const tints = palette.map(lightenForText).filter((c): c is string => c !== null)
	const sx = width / REFERENCE_WIDTH
	const sy = height / REFERENCE_HEIGHT

	const canvas = surface.getCanvas()
	canvas.scale(pixelWidth / width, pixelHeight / height)
	canvas.drawColor(Skia.Color(composition.base))

	const drawDot = ([x, y, r, color, soften]: Dot) => {
		const paint = Skia.Paint()
		paint.setAntiAlias(true)
		paint.setColor(Skia.Color(color))
		if (soften > 0) paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, soften * sx, true))
		canvas.drawCircle(x * sx, y * sy, r * sx, paint)
	}

	composition.blobs.forEach(([x, y, r, color, soften], i) => {
		drawDot([x, y, r, tints.length > 0 ? tints[i % tints.length] : color, soften])
	})
	composition.lines.forEach(([x1, y1, x2, y2, strokeWidth, color]) => {
		const paint = Skia.Paint()
		paint.setAntiAlias(true)
		paint.setStyle(PaintStyle.Stroke)
		paint.setStrokeCap(StrokeCap.Round)
		paint.setStrokeWidth(strokeWidth * sx)
		paint.setColor(Skia.Color(color))
		canvas.drawLine(x1 * sx, y1 * sy, x2 * sx, y2 * sy, paint)
	})
	composition.dots.forEach(drawDot)
	surface.flush()
	const sharp = surface.makeImageSnapshot().makeNonTextureImage()

	const softCanvas = softSurface.getCanvas()
	const softPaint = Skia.Paint()
	if (blur > 0) {
		softPaint.setImageFilter(Skia.ImageFilter.MakeBlur(blur * scale, blur * scale, TileMode.Clamp, null))
	}
	softCanvas.drawImage(sharp, 0, 0, softPaint)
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
