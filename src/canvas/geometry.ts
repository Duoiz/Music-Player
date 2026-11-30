/** Outlines of canvas layers as polygons around the layer's centre. Pure. */
import { CANVAS, type CanvasLayer } from './types'

export type Point = [number, number]
export type Polygon = Point[]

export interface Outline {
	polys: Polygon[]
	/** even-odd lets a second polygon cut a hole, as in a frame */
	evenOdd: boolean
	/** half extents of the outline */
	hx: number
	hy: number
}

export interface Copy {
	x: number
	y: number
	r: number
	fx: number
	fy: number
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): Polygon =>
	Array.from({ length: n + 1 }, (_, i) => {
		const a = a0 + ((a1 - a0) * i) / n
		return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
	})

const roundRect = (w: number, h: number, radius: number): Polygon => {
	const r = clamp(radius, 0, Math.min(w, h) / 2)
	const x = w / 2
	const y = h / 2
	if (!r) return [[-x, -y], [x, -y], [x, y], [-x, y]]
	return [
		...arc(x - r, -y + r, r, r, -Math.PI / 2, 0, 12),
		...arc(x - r, y - r, r, r, 0, Math.PI / 2, 12),
		...arc(-x + r, y - r, r, r, Math.PI / 2, Math.PI, 12),
		...arc(-x + r, -y + r, r, r, Math.PI, Math.PI * 1.5, 12),
	]
}

/** a brush stroke becomes a filled outline, so drawings take materials like any shape */
export function ribbon(pts: Polygon, width: number, tip: CanvasLayer['tip']): Polygon[] {
	if (pts.length === 0) return []
	if (pts.length < 2) return [arc(pts[0][0], pts[0][1], width / 2, width / 2, 0, TAU, 16)]
	const smooth: Polygon = []
	for (let i = 0; i < pts.length - 1; i++) {
		const a = pts[Math.max(i - 1, 0)]
		const b = pts[i]
		const c = pts[i + 1]
		const d = pts[Math.min(i + 2, pts.length - 1)]
		const n = Math.max(2, Math.min(14, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4)))
		for (let j = 0; j < n; j++) {
			const t = j / n
			const t2 = t * t
			const t3 = t2 * t
			const at = (k: 0 | 1) =>
				0.5 *
				(2 * b[k] +
					(-a[k] + c[k]) * t +
					(2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 +
					(-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3)
			smooth.push([at(0), at(1)])
		}
	}
	smooth.push(pts[pts.length - 1])
	const lengths = [0]
	for (let i = 1; i < smooth.length; i++)
		lengths.push(lengths[i - 1] + Math.hypot(smooth[i][0] - smooth[i - 1][0], smooth[i][1] - smooth[i - 1][1]))
	const total = lengths[lengths.length - 1] || 1
	const left: Polygon = []
	const right: Polygon = []
	smooth.forEach((p, i) => {
		const a = smooth[Math.max(i - 1, 0)]
		const b = smooth[Math.min(i + 1, smooth.length - 1)]
		const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
		const dx = (b[0] - a[0]) / m
		const dy = (b[1] - a[1]) / m
		const t = lengths[i] / total
		const k =
			tip === 'round'
				? 1
				: tip === 'blade'
					? Math.pow(1 - t, 0.85) + 0.04
					: tip === 'needle'
						? Math.pow(Math.max(0, 1 - Math.abs(2 * t - 1)), 1.7) + 0.03
						: Math.pow(Math.max(0, Math.sin(Math.PI * clamp(t, 0.015, 0.985))), 0.75)
		const half = (width / 2) * k
		left.push([p[0] - dy * half, p[1] + dx * half])
		right.push([p[0] + dy * half, p[1] - dx * half])
	})
	const body = [[...left, ...right.reverse()]]
	if (tip === 'round') {
		const last = smooth[smooth.length - 1]
		body.push(
			arc(smooth[0][0], smooth[0][1], width / 2, width / 2, 0, TAU, 14),
			arc(last[0], last[1], width / 2, width / 2, 0, TAU, 14)
		)
	}
	return body
}

const symmetries = (sym: CanvasLayer['sym']): ((p: Point) => Point)[] => {
	const same = (p: Point): Point => p
	const flipX = ([x, y]: Point): Point => [-x, y]
	const flipY = ([x, y]: Point): Point => [x, -y]
	if (sym === 'mirror') return [same, flipX]
	if (sym === 'quad') return [same, flipX, flipY, (p) => flipX(flipY(p))]
	return [same]
}

/** play, pause and skip signs, in a box one unit across */
export function iconPolygons(shape: CanvasLayer['shape'], playing: boolean): Polygon[] {
	const triangle = (x0: number, x1: number, s = 0.42): Polygon => [[x0, -s], [x1, 0], [x0, s]]
	const bar = (x: number, w: number): Polygon => [[x, -0.42], [x + w, -0.42], [x + w, 0.42], [x, 0.42]]
	if (shape === 'ic_pp') return playing ? [bar(-0.34, 0.24), bar(0.1, 0.24)] : [triangle(-0.3, 0.44, 0.46)]
	if (shape === 'ic_next') return [triangle(-0.5, 0), triangle(0, 0.44), bar(0.42, 0.09)]
	return [triangle(0.5, 0), triangle(0, -0.44), bar(-0.51, 0.09)]
}

function shapePolygons(l: CanvasLayer, playing: boolean): Polygon[] {
	const { w, h } = l
	const x = w / 2
	const y = h / 2
	const sides = Math.max(3, Math.round(l.sides))
	switch (l.shape) {
		case 'rect':
			return [roundRect(w, h, 0)]
		case 'ellipse':
			return [arc(0, 0, x, y, -Math.PI / 2, TAU - Math.PI / 2, 120)]
		case 'frame': {
			const t = (clamp(1 - l.inner, 0.03, 0.9) * Math.min(w, h)) / 2
			return [roundRect(w, h, l.corner), roundRect(w - 2 * t, h - 2 * t, Math.max(0, l.corner - t))]
		}
		case 'poly':
			return [
				Array.from({ length: sides }, (_, i) => {
					const a = -Math.PI / 2 + (sides % 2 ? 0 : Math.PI / sides) + (i * TAU) / sides
					return [Math.cos(a) * x, Math.sin(a) * y] as Point
				}),
			]
		case 'star':
			return [
				Array.from({ length: sides * 2 }, (_, i) => {
					const a = -Math.PI / 2 + (i * Math.PI) / sides
					const k = i % 2 ? clamp(l.inner, 0.05, 1) : 1
					return [Math.cos(a) * x * k, Math.sin(a) * y * k] as Point
				}),
			]
		case 'triangle':
			return [[[0, -y], [x, y], [-x, y]]]
		case 'ic_pp':
		case 'ic_prev':
		case 'ic_next':
			return iconPolygons(l.shape, playing).map((p) => p.map(([a, b]) => [a * w, b * h] as Point))
		default:
			return [roundRect(w, h, l.corner)]
	}
}

/** cuts notches into an outline */
function notch(pts: Polygon, l: CanvasLayer): Polygon {
	const length = (i: number) => {
		const p = pts[i]
		const q = pts[(i + 1) % pts.length]
		return Math.hypot(q[0] - p[0], q[1] - p[1])
	}
	let perimeter = 0
	for (let i = 0; i < pts.length; i++) perimeter += length(i)
	if (!perimeter) return pts
	const count = Math.round(clamp(Math.max(perimeter / 3, l.warpN * 18), 90, 1400))
	const even: Polygon = []
	let i = 0
	let walked = 0
	for (let k = 0; k < count; k++) {
		const d = (k / count) * perimeter
		while (walked + length(i) < d && i < pts.length - 1) {
			walked += length(i)
			i++
		}
		const a = pts[i]
		const b = pts[(i + 1) % pts.length]
		const s = length(i)
		const t = s ? (d - walked) / s : 0
		even.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
	}
	let area = 0
	for (let n = 0; n < count; n++) {
		const p = even[n]
		const q = even[(n + 1) % count]
		area += p[0] * q[1] - q[0] * p[1]
	}
	const direction = area > 0 ? 1 : -1
	const teeth = Math.max(1, Math.round(l.warpN))
	const depth = Math.min(l.w, l.h) * 0.34 * l.warpAmt
	return even.map((p, n) => {
		const a = even[(n - 3 + count) % count]
		const b = even[(n + 3) % count]
		const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
		const nx = ((b[1] - a[1]) / m) * direction
		const ny = (-(b[0] - a[0]) / m) * direction
		const d = ((n / count) * teeth) % 1 < 0.34 ? -depth * 0.4 : 0
		return [p[0] + nx * d, p[1] + ny * d]
	})
}

export function outlineOf(l: CanvasLayer, playing = true): Outline {
	let polys: Polygon[] = []
	let evenOdd = true
	if (l.type === 'draw') {
		const sx = l.w / CANVAS.width
		const sy = l.h / CANVAS.height
		evenOdd = false
		for (const stroke of l.strokes)
			for (const map of symmetries(l.sym))
				for (let poly of ribbon(stroke.map(map), l.brush, l.tip)) {
					// every piece turns the same way, so overlapping strokes stay solid
					let area = 0
					for (let i = 0; i < poly.length; i++) {
						const p = poly[i]
						const q = poly[(i + 1) % poly.length]
						area += p[0] * q[1] - q[0] * p[1]
					}
					if (area < 0) poly = poly.slice().reverse()
					polys.push(poly.map(([x, y]) => [x * sx, y * sy]))
				}
	} else {
		polys = shapePolygons(l, playing)
		if (l.shape.startsWith('ic_')) evenOdd = false
		if (l.warp === 'notch') polys = polys.map((p, i) => (i === 0 ? notch(p, l) : p))
	}
	let hx = 1
	let hy = 1
	for (const poly of polys)
		for (const [x, y] of poly) {
			hx = Math.max(hx, Math.abs(x))
			hy = Math.max(hy, Math.abs(y))
		}
	return { polys, evenOdd, hx, hy }
}

/** where each copy of a repeated layer sits */
export function copiesOf(l: CanvasLayer): Copy[] {
	const one: Copy = { x: l.x, y: l.y, r: l.r, fx: l.flip ? -1 : 1, fy: 1 }
	const across: Copy = { ...one, x: CANVAS.width - l.x, r: -l.r, fx: -one.fx }
	if (l.repeat === 'mirror') return [one, across]
	if (l.repeat === 'quad')
		return [
			one,
			across,
			{ ...one, y: CANVAS.height - l.y, r: -l.r, fy: -1 },
			{ x: CANVAS.width - l.x, y: CANVAS.height - l.y, r: l.r, fx: -one.fx, fy: -1 },
		]
	if (l.repeat === 'line') {
		const n = Math.max(1, Math.round(l.copies))
		return Array.from({ length: n }, (_, i) => ({
			...one,
			x: l.x + (i - (n - 1) / 2) * l.stepX,
			y: l.y + (i - (n - 1) / 2) * l.stepY,
		}))
	}
	return [one]
}
