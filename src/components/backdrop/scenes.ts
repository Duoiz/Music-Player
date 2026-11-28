/**
 * Backdrop scenery for each theme, painted once into an image (see
 * ThemeBackdrop). No React, and Skia is passed in, so every scene can be drawn
 * headlessly. The liquid scene lives in glass/liquidGlassCore.
 */
import type { Skia, SkCanvas, SkPath } from '@shopify/react-native-skia'
import type { BackdropScene } from '../../types/look'
import { composite, mix, withAlpha } from '../../utils/color'

/** The parts of react-native-skia the painters use. */
export interface SkiaKit {
	Skia: typeof Skia
	blurNormal: number
	stroke: number
	roundCap: number
	clamp: number
	clipIntersect: number
}

export interface SceneSpec {
	scene: BackdropScene
	width: number
	height: number
	/** the theme's scenery colours; at least two */
	colors: string[]
	/** the background colour the scenery sits on */
	base: string
	intensity: number
}

type Point = { x: number; y: number }

/** Small seeded generator, so a scene looks the same every time it is drawn. */
export function seeded(seed: number) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

function tools(kit: SkiaKit, canvas: SkCanvas, spec: SceneSpec) {
	const { Skia } = kit
	const { width: w, height: h, intensity } = spec
	const color = (i: number) => spec.colors[i % spec.colors.length]
	const tone = (c: string, alpha: number) => Skia.Color(withAlpha(c, alpha * intensity))

	const paint = (c: string, alpha: number, blur = 0) => {
		const p = Skia.Paint()
		p.setAntiAlias(true)
		p.setColor(tone(c, alpha))
		if (blur > 0) p.setMaskFilter(Skia.MaskFilter.MakeBlur(kit.blurNormal, blur, true))
		return p
	}
	const line = (c: string, alpha: number, width: number, blur = 0) => {
		const p = paint(c, alpha, blur)
		p.setStyle(kit.stroke)
		p.setStrokeCap(kit.roundCap)
		p.setStrokeWidth(width)
		return p
	}
	const radial = (center: Point, radius: number, stops: [string, number][], positions: number[] | null = null) => {
		const p = Skia.Paint()
		p.setAntiAlias(true)
		p.setShader(
			Skia.Shader.MakeRadialGradient(
				center,
				Math.max(1, radius),
				stops.map(([c, a]) => tone(c, a)),
				positions,
				kit.clamp
			)
		)
		return p
	}
	const linear = (from: Point, to: Point, stops: [string, number][]) => {
		const p = Skia.Paint()
		p.setAntiAlias(true)
		p.setShader(
			Skia.Shader.MakeLinearGradient(from, to, stops.map(([c, a]) => tone(c, a)), null, kit.clamp)
		)
		return p
	}
	const circle = (x: number, y: number, r: number, p: ReturnType<typeof paint>) => canvas.drawCircle(x, y, r, p)
	const fill = (p: ReturnType<typeof paint>) => canvas.drawRect(Skia.XYWHRect(0, 0, w, h), p)
	const vignette = (alpha: number) =>
		fill(
			radial(
				{ x: w / 2, y: h * 0.45 },
				Math.max(w, h) * 0.72,
				[
					['#000000', 0],
					['#000000', 0],
					['#000000', alpha],
				],
				[0, 0.5, 1]
			)
		)

	return { Skia, w, h, color, paint, line, radial, linear, circle, fill, vignette }
}

type Tools = ReturnType<typeof tools>

function stars(t: Tools, random: () => number, count: number, depth: number, c: string) {
	for (let i = 0; i < count; i++) {
		const x = random() * t.w
		const y = random() * t.h * depth
		const bright = random()
		t.circle(x, y, 0.5 + bright * 1.1, t.paint(c, 0.25 + bright * 0.65))
		if (bright > 0.93) t.circle(x, y, 4, t.paint(c, 0.3, 4))
	}
}

function bubbles(t: Tools, canvas: SkCanvas) {
	const random = seeded(7)
	// shafts of light from the top left
	for (let i = 0; i < 4; i++) {
		const path = t.Skia.Path.Make()
		const spread = t.w * (0.12 + i * 0.34)
		path.moveTo(-40, -40)
		path.lineTo(spread, t.h * 0.72)
		path.lineTo(spread + t.w * 0.16, t.h * 0.68)
		path.close()
		canvas.drawPath(path, t.paint('#FFFFFF', 0.11, 22))
	}
	// soft rolling hill of light along the bottom
	t.circle(t.w * 0.12, t.h * 0.98, t.w * 0.62, t.paint(t.color(2), 0.45, 55))
	t.circle(t.w * 0.96, t.h * 0.88, t.w * 0.5, t.paint(t.color(1), 0.38, 60))
	const wave = (y: number, c: string, alpha: number) => {
		const path = t.Skia.Path.Make()
		path.moveTo(-20, y)
		path.cubicTo(t.w * 0.3, y - 74, t.w * 0.62, y + 58, t.w + 20, y - 34)
		canvas.drawPath(path, t.line(c, alpha, 3, 1))
		canvas.drawPath(path, t.line(c, alpha * 0.55, 22, 14))
	}
	wave(t.h * 0.8, t.color(3), 0.55)
	wave(t.h * 0.855, t.color(2), 0.45)
	// glossy bubbles
	const spots: Point[] = [
		{ x: 0.88, y: 0.1 },
		{ x: 0.08, y: 0.24 },
		{ x: 0.93, y: 0.42 },
		{ x: 0.05, y: 0.57 },
		{ x: 0.78, y: 0.66 },
		{ x: 0.2, y: 0.9 },
		{ x: 0.62, y: 0.93 },
		{ x: 0.52, y: 0.05 },
	]
	spots.forEach((s, i) => {
		const bubble = (x: number, y: number, r: number) => {
			t.circle(
				x,
				y,
				r,
				t.radial(
					{ x: x - r * 0.15, y: y - r * 0.2 },
					r * 1.2,
					[
						[t.color(i), 0.03],
						[t.color(i), 0.2],
						['#FFFFFF', 0.55],
					],
					[0, 0.62, 1]
				)
			)
			t.circle(x, y, r - 0.6, t.line('#FFFFFF', 0.55, 1.2))
			const gloss = t.Skia.XYWHRect(x - r * 0.62, y - r * 0.74, r * 0.78, r * 0.46)
			canvas.drawOval(gloss, t.linear({ x, y: y - r * 0.74 }, { x, y: y - r * 0.28 }, [['#FFFFFF', 0.85], ['#FFFFFF', 0.05]]))
			t.circle(x + r * 0.42, y + r * 0.46, r * 0.09, t.paint('#FFFFFF', 0.55))
		}
		const r = 16 + random() * 34
		bubble(s.x * t.w, s.y * t.h, r)
		bubble(s.x * t.w + r * 1.25, s.y * t.h + r * 0.9, r * 0.24)
	})
}

function soft(t: Tools, spec: SceneSpec) {
	t.circle(t.w * 0.9, t.h * 0.3, t.w * 0.34, t.paint(t.color(2), 0.22, 70))
	t.circle(t.w * 0.05, t.h * 0.7, t.w * 0.38, t.paint(t.color(3), 0.26, 70))
	const discs: [number, number, number, boolean][] = [
		[0.96, 0.08, 0.3, false],
		[-0.02, 0.4, 0.22, true],
		[0.86, 0.72, 0.17, false],
		[0.18, 0.97, 0.3, false],
	]
	for (const [fx, fy, fr, ring] of discs) {
		const x = fx * t.w
		const y = fy * t.h
		const r = fr * t.w
		const off = r * 0.12
		t.circle(x + off, y + off, r, t.paint(t.color(1), 0.9, r * 0.14))
		t.circle(x - off, y - off, r, t.paint(t.color(0), 1, r * 0.14))
		t.circle(x, y, r, t.paint(spec.base, 1))
		if (ring) {
			// a pressed-in well in the middle of the disc
			t.circle(x, y, r * 0.55, t.linear({ x: x - r, y: y - r }, { x: x + r, y: y + r }, [[t.color(1), 0.75], [t.color(0), 0.95]]))
			t.circle(x, y, r * 0.46, t.paint(spec.base, 1))
		}
	}
}

function brushed(t: Tools, canvas: SkCanvas) {
	const random = seeded(11)
	for (let y = 0; y < t.h; y += 1.6) {
		const light = random() > 0.5
		const x = random() * t.w * 0.7 - t.w * 0.2
		const length = t.w * (0.5 + random())
		canvas.drawLine(x, y, x + length, y, t.line(light ? '#FFFFFF' : '#000000', 0.02 + random() * 0.07, 0.8))
	}
	// a band of reflected light across the plate
	t.fill(t.linear({ x: 0, y: 0 }, { x: t.w, y: t.h * 0.6 }, [['#FFFFFF', 0], ['#FFFFFF', 0.09], ['#FFFFFF', 0]]))
	t.circle(t.w * 0.1, t.h, t.w * 0.85, t.radial({ x: t.w * 0.1, y: t.h }, t.w * 0.85, [[t.color(0), 0.3], [t.color(0), 0]]))
	t.vignette(0.6)
	// screws holding the face plate
	const screw = (x: number, y: number, angle: number) => {
		t.circle(x + 0.8, y + 1.5, 5.4, t.paint('#000000', 0.75, 1.5))
		t.circle(x, y, 5, t.linear({ x: x - 4, y: y - 4 }, { x: x + 4, y: y + 4 }, [['#E4E4EA', 0.95], [t.color(2), 1]]))
		t.circle(x, y, 5, t.line('#000000', 0.6, 1))
		const dx = Math.cos(angle) * 3.1
		const dy = Math.sin(angle) * 3.1
		canvas.drawLine(x - dx, y - dy, x + dx, y + dy, t.line('#111114', 0.95, 1.5))
	}
	for (const fy of [0.34, 0.72]) {
		screw(8, t.h * fy, 0.7 + fy)
		screw(t.w - 8, t.h * fy, 2.2 + fy)
	}
}

/** Outline of a toothed wheel centred on (0, 0). */
export function gearPath(kit: SkiaKit, radius: number, teeth: number): SkPath {
	const path = kit.Skia.Path.Make()
	const inner = radius * 0.86
	const step = (Math.PI * 2) / teeth
	for (let i = 0; i < teeth; i++) {
		const a = i * step
		const corners: [number, number][] = [
			[a, inner],
			[a + step * 0.18, radius],
			[a + step * 0.46, radius],
			[a + step * 0.64, inner],
		]
		corners.forEach(([angle, r], k) => {
			const x = Math.cos(angle) * r
			const y = Math.sin(angle) * r
			if (i === 0 && k === 0) path.moveTo(x, y)
			else path.lineTo(x, y)
		})
	}
	path.close()
	return path
}

function gear(kit: SkiaKit, t: Tools, canvas: SkCanvas, x: number, y: number, r: number, c: string) {
	canvas.save()
	canvas.translate(x, y)
	const outline = gearPath(kit, r, Math.max(10, Math.round(r / 7)))
	canvas.drawPath(outline, t.paint(c, 0.13))
	canvas.drawPath(outline, t.line(c, 0.5, 1.4))
	t.circle(0, 0, r * 0.66, t.line(c, 0.42, 5))
	t.circle(0, 0, r * 0.22, t.line(c, 0.55, 4))
	t.circle(0, 0, r * 0.07, t.paint(c, 0.6))
	for (let i = 0; i < 6; i++) {
		const a = (i * Math.PI) / 3
		canvas.drawLine(
			Math.cos(a) * r * 0.24,
			Math.sin(a) * r * 0.24,
			Math.cos(a) * r * 0.64,
			Math.sin(a) * r * 0.64,
			t.line(c, 0.38, 6)
		)
	}
	canvas.restore()
}

function gears(kit: SkiaKit, t: Tools, canvas: SkCanvas) {
	t.circle(t.w * 0.86, t.h * 0.05, t.w * 0.9, t.radial({ x: t.w * 0.86, y: t.h * 0.05 }, t.w * 0.9, [[t.color(2), 0.4], [t.color(2), 0]]))
	gear(kit, t, canvas, t.w * 0.98, t.h * 0.12, t.w * 0.34, t.color(0))
	gear(kit, t, canvas, t.w * 0.03, t.h * 0.52, t.w * 0.25, t.color(1))
	gear(kit, t, canvas, t.w * 0.2, t.h * 0.66, t.w * 0.12, t.color(0))
	gear(kit, t, canvas, t.w * 0.82, t.h * 0.9, t.w * 0.28, t.color(1))
	t.vignette(0.65)
	// riveted edges
	for (let y = 70; y < t.h - 30; y += 76) {
		for (const x of [9, t.w - 9]) {
			t.circle(x + 0.8, y + 1.5, 4.6, t.paint('#000000', 0.8, 1.5))
			t.circle(x, y, 4.2, t.radial({ x: x - 1.5, y: y - 1.5 }, 6, [[t.color(2), 1], [t.color(3), 1]]))
		}
	}
}

function aurora(t: Tools, canvas: SkCanvas) {
	const random = seeded(23)
	stars(t, random, 110, 0.78, t.color(3))
	const ribbon = (y: number, rise: number, c: string, width: number, alpha: number) => {
		const path = t.Skia.Path.Make()
		path.moveTo(-60, y)
		path.cubicTo(t.w * 0.28, y - rise, t.w * 0.6, y + rise * 0.8, t.w + 60, y - rise * 0.9)
		canvas.drawPath(path, t.line(c, alpha, width, width * 0.42))
		canvas.drawPath(path, t.line(c, alpha * 1.1, 2.5, 3))
		// curtains of light hanging from the ribbon
		for (let i = 0; i < 16; i++) {
			const x = (i / 15) * t.w
			const u = i / 15
			const at = y + rise * (-3 * u * (1 - u) * (1 - u) + 2.4 * u * u * (1 - u) - 0.9 * u * u * u)
			const length = 26 + random() * 70
			canvas.drawLine(x, at, x, at - length, t.line(c, alpha * 0.45, 5, 6))
		}
	}
	ribbon(t.h * 0.2, 96, t.color(0), 74, 0.42)
	ribbon(t.h * 0.32, 70, t.color(1), 62, 0.34)
	ribbon(t.h * 0.15, 130, t.color(2), 90, 0.3)
	t.circle(t.w * 0.5, t.h * 1.12, t.w * 0.85, t.paint(t.color(2), 0.34, 70))
}

function synthwave(kit: SkiaKit, t: Tools, canvas: SkCanvas) {
	stars(t, seeded(31), 70, 0.46, '#FFFFFF')
	const horizon = t.h * 0.66
	const r = t.w * 0.36
	const cx = t.w / 2
	const cy = horizon - r * 0.55
	t.circle(cx, cy, r * 1.08, t.paint(t.color(1), 0.4, 46))
	const sun = t.linear({ x: cx, y: cy - r }, { x: cx, y: horizon }, [[t.color(0), 0.72], [t.color(1), 0.7], [t.color(2), 0.55]])
	// the sun is drawn in slices whose gaps widen towards the horizon
	let top = cy - r
	let band = r * 0.42
	let gap = 0
	while (top < horizon) {
		const bottom = Math.min(horizon, top + band)
		canvas.save()
		canvas.clipRect(t.Skia.XYWHRect(cx - r, top, r * 2, Math.max(0, bottom - top)), kit.clipIntersect, true)
		t.circle(cx, cy, r, sun)
		canvas.restore()
		gap += 1.7
		top = bottom + gap
		band = Math.max(5, band * 0.7)
	}
	// floor and perspective grid
	canvas.drawRect(
		t.Skia.XYWHRect(0, horizon, t.w, t.h - horizon),
		t.linear({ x: 0, y: horizon }, { x: 0, y: t.h }, [[t.color(2), 0.34], [t.color(2), 0.04]])
	)
	const glow = t.line(t.color(1), 0.75, 1.3)
	for (let k = 1; k < 14; k++) {
		const y = horizon + Math.pow(k, 1.75) * 4.2
		if (y > t.h) break
		canvas.drawLine(0, y, t.w, y, glow)
	}
	for (let i = -8; i <= 8; i++) {
		canvas.drawLine(cx + i * 7, horizon, cx + i * t.w * 0.28, t.h, glow)
	}
	canvas.drawLine(0, horizon, t.w, horizon, t.line(t.color(3), 0.9, 6, 6))
	canvas.drawLine(0, horizon, t.w, horizon, t.line(t.color(3), 1, 1.6))
}

function silk(t: Tools, canvas: SkCanvas) {
	t.circle(t.w * 0.12, t.h * 0.1, t.w * 0.6, t.radial({ x: t.w * 0.12, y: t.h * 0.1 }, t.w * 0.6, [['#FFFFFF', 0.95], ['#FFFFFF', 0]]))
	t.circle(t.w * 0.95, t.h * 0.62, t.w * 0.55, t.paint(t.color(1), 0.34, 60))
	const sweep = (y: number, rise: number, c: string, width: number, alpha: number) => {
		const path = t.Skia.Path.Make()
		path.moveTo(-60, y)
		path.cubicTo(t.w * 0.3, y - rise, t.w * 0.66, y + rise, t.w + 60, y - rise * 0.5)
		canvas.drawPath(path, t.line(c, alpha, width, width * 0.2))
		// fine threads along the fold
		for (let i = 0; i < 4; i++) {
			canvas.save()
			canvas.translate(0, -width / 2 + i * 7)
			canvas.drawPath(path, t.line(i % 2 ? t.color(2) : '#FFFFFF', 0.5 - i * 0.08, 0.9))
			canvas.restore()
		}
	}
	sweep(t.h * 0.34, 110, t.color(0), 92, 0.7)
	sweep(t.h * 0.58, -84, t.color(1), 64, 0.45)
	sweep(t.h * 0.82, 96, t.color(3), 110, 0.55)
}

/** Paints a scene over whatever is already on the canvas. */
export function paintScene(kit: SkiaKit, canvas: SkCanvas, spec: SceneSpec): void {
	if (spec.scene === 'none' || spec.scene === 'liquid' || spec.intensity <= 0) return
	const usable = spec.colors.length >= 2 ? spec : { ...spec, colors: [spec.base, mix(spec.base, '#FFFFFF', 0.5)] }
	const t = tools(kit, canvas, usable)
	const solidBase = composite(usable.base, '#808080')
	switch (usable.scene) {
		case 'bubbles':
			return bubbles(t, canvas)
		case 'soft':
			return soft(t, { ...usable, base: solidBase })
		case 'brushed':
			return brushed(t, canvas)
		case 'gears':
			return gears(kit, t, canvas)
		case 'aurora':
			return aurora(t, canvas)
		case 'synthwave':
			return synthwave(kit, t, canvas)
		case 'silk':
			return silk(t, canvas)
	}
}
