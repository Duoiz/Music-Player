/** Colour arithmetic. Pure, so themes can be validated and tested on their own. */

export interface Rgb {
	r: number
	g: number
	b: number
}

export interface Rgba extends Rgb {
	a: number
}

export interface Hsv {
	h: number // 0 - 360
	s: number // 0 - 1
	v: number // 0 - 1
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Parses #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba() and "transparent". */
export function parseRgba(input: unknown): Rgba | null {
	if (typeof input !== 'string') return null
	const s = input.trim().toLowerCase()
	if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
	if (s.startsWith('#')) {
		let hex = s.slice(1)
		if (!/^[0-9a-f]+$/.test(hex)) return null
		if (hex.length === 3 || hex.length === 4) {
			hex = hex.split('').map((c) => c + c).join('')
		}
		if (hex.length !== 6 && hex.length !== 8) return null
		const n = parseInt(hex.slice(0, 6), 16)
		const a = hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1
		return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a }
	}
	const m = s.match(
		/^rgba?\(\s*(\d+(?:\.\d+)?|\.\d+)[\s,]+(\d+(?:\.\d+)?|\.\d+)[\s,]+(\d+(?:\.\d+)?|\.\d+)(?:\s*[,/]\s*(\d+(?:\.\d+)?|\.\d+))?\s*\)$/
	)
	if (!m) return null
	return {
		r: clamp(Number(m[1]), 0, 255),
		g: clamp(Number(m[2]), 0, 255),
		b: clamp(Number(m[3]), 0, 255),
		a: m[4] === undefined ? 1 : clamp(Number(m[4]), 0, 1),
	}
}

/** Like parseRgba, with the alpha dropped. */
export function parseColor(input: string): Rgb | null {
	const c = parseRgba(input)
	return c ? { r: c.r, g: c.g, b: c.b } : null
}

const byte = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')

/** #RRGGBB, ignoring any alpha. Safe to append two alpha digits to. */
export function toHex(color: Rgb): string {
	return `#${byte(color.r)}${byte(color.g)}${byte(color.b)}`.toUpperCase()
}

/** Hex for opaque colours, rgba() otherwise. */
export function formatColor(color: Rgba): string {
	if (color.a >= 0.999) return toHex(color)
	const a = Math.round(clamp(color.a, 0, 1) * 100) / 100
	return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${a})`
}

export function withAlpha(color: string, alpha: number): string {
	const c = parseRgba(color)
	return c ? formatColor({ ...c, a: clamp(alpha, 0, 1) }) : color
}

/** t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
	const ca = parseRgba(a)
	const cb = parseRgba(b)
	if (!ca || !cb) return a
	const f = clamp(t, 0, 1)
	return formatColor({
		r: ca.r + (cb.r - ca.r) * f,
		g: ca.g + (cb.g - ca.g) * f,
		b: ca.b + (cb.b - ca.b) * f,
		a: ca.a + (cb.a - ca.a) * f,
	})
}

/** What you see when `top` is painted over an opaque `bottom`. */
export function composite(top: string, bottom: string): string {
	const t = parseRgba(top)
	const b = parseRgba(bottom)
	if (!t || !b) return bottom
	return toHex({
		r: t.r * t.a + b.r * (1 - t.a),
		g: t.g * t.a + b.g * (1 - t.a),
		b: t.b * t.a + b.b * (1 - t.a),
	})
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
	const max = Math.max(r, g, b) / 255
	const min = Math.min(r, g, b) / 255
	const d = max - min
	let h = 0
	if (d > 0) {
		if (max === r / 255) h = ((g - b) / 255 / d + 6) % 6
		else if (max === g / 255) h = (b - r) / 255 / d + 2
		else h = (r - g) / 255 / d + 4
	}
	return { h: h * 60, s: max === 0 ? 0 : d / max, v: max }
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
	const hue = (((h % 360) + 360) % 360) / 60
	const sat = clamp(s, 0, 1)
	const val = clamp(v, 0, 1)
	const c = val * sat
	const x = c * (1 - Math.abs((hue % 2) - 1))
	const m = val - c
	const [r, g, b] = [
		[c, x, 0],
		[x, c, 0],
		[0, c, x],
		[0, x, c],
		[x, 0, c],
		[c, 0, x],
	][Math.floor(hue) % 6]
	return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 }
}

export function hsv(h: number, s: number, v: number): string {
	return toHex(hsvToRgb({ h, s, v }))
}

function channel(v: number): number {
	const c = v / 255
	return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function luminance(color: string): number {
	const rgb = parseColor(color)
	if (!rgb) return 0
	return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b)
}

/** WCAG contrast ratio, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
	const la = luminance(a)
	const lb = luminance(b)
	const [hi, lo] = la > lb ? [la, lb] : [lb, la]
	return (hi + 0.05) / (lo + 0.05)
}

/** Black or white, whichever reads better on the given background. */
export function readableOn(background: string): string {
	return contrastRatio('#000000', background) >= contrastRatio('#FFFFFF', background) ? '#000000' : '#FFFFFF'
}

/** Returns fg if it meets the ratio on bg, otherwise the fallback. */
export function ensureContrast(fg: string, bg: string, min: number, fallback: string): string {
	return contrastRatio(fg, bg) >= min ? fg : fallback
}

/**
 * Moves fg towards black or white until it reaches the ratio on every
 * background, keeping as much of its hue as possible.
 */
export function pushContrast(fg: string, backgrounds: string[], min: number): string {
	const worst = (c: string) =>
		Math.min(...backgrounds.map((bg) => contrastRatio(composite(c, bg), bg)))
	const base = parseRgba(fg)
	const start = base ? toHex(base) : '#808080'
	if (base && base.a >= 0.999 && worst(start) >= min) return start
	const target = worst('#FFFFFF') >= worst('#000000') ? '#FFFFFF' : '#000000'
	for (let i = 0; i <= 20; i++) {
		const candidate = mix(start, target, i / 20)
		if (worst(candidate) >= min) return candidate
	}
	return target
}
