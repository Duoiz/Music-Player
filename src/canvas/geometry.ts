/**
 * Outlines of canvas layers as polygons around the layer's centre, and where the
 * copies of a layer sit. Pure: no Skia, so hit testing can use it too.
 */
import { seeded } from './color'
import { CANVAS, type CanvasLayer, type RepeatName } from './types'

export type Point = [number, number]
export type Polygon = Point[]

export interface Outline {
	polys: Polygon[]
	/** even-odd lets a second polygon cut a hole, as in a frame */
	evenOdd: boolean
	/** half extents of the outline, measured evenly around the layer's centre */
	hx: number
	hy: number
	/** the tight box around the outline */
	minX: number
	minY: number
	maxX: number
	maxY: number
}

export interface Copy {
	x: number
	y: number
	r: number
	fx: number
	fy: number
}

/** the properties of a layer that decide where its copies go */
export interface Placement {
	x: number
	y: number
	r: number
	flip: boolean
	repeat: RepeatName
	copies: number
	spread: number
	stepX: number
	stepY: number
	turnCopies: boolean
}

const TAU = Math.PI * 2
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

const arc = (
	cx: number,
	cy: number,
	rx: number,
	ry: number,
	a0: number,
	a1: number,
	n: number,
): Polygon =>
	Array.from({ length: n + 1 }, (_, i) => {
		const a = a0 + ((a1 - a0) * i) / n
		return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
	})

/** a cubic curve as points */
const bezier = (p0: Point, p1: Point, p2: Point, p3: Point, n = 24): Polygon =>
	Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n
		const u = 1 - t
		const at = (k: 0 | 1) =>
			u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]
		return [at(0), at(1)]
	})

const roundRect = (w: number, h: number, radius: number): Polygon => {
	const r = clamp(radius, 0, Math.min(w, h) / 2)
	const x = w / 2
	const y = h / 2
	if (!r)
		return [
			[-x, -y],
			[x, -y],
			[x, y],
			[-x, y],
		]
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
		lengths.push(
			lengths[i - 1] + Math.hypot(smooth[i][0] - smooth[i - 1][0], smooth[i][1] - smooth[i - 1][1]),
		)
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
			arc(last[0], last[1], width / 2, width / 2, 0, TAU, 14),
		)
	}
	return body
}

/** every piece turns the same way, so overlapping pieces stay solid */
const clockwise = (poly: Polygon): Polygon => {
	let area = 0
	for (let i = 0; i < poly.length; i++) {
		const p = poly[i]
		const q = poly[(i + 1) % poly.length]
		area += p[0] * q[1] - q[0] * p[1]
	}
	return area < 0 ? poly.slice().reverse() : poly
}

const symmetries = (sym: CanvasLayer['sym']): ((p: Point) => Point)[] => {
	const same = (p: Point): Point => p
	const flipX = ([x, y]: Point): Point => [-x, y]
	const flipY = ([x, y]: Point): Point => [x, -y]
	const turn =
		(a: number) =>
		([x, y]: Point): Point => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
	if (sym === 'mirror') return [same, flipX]
	if (sym === 'quad') return [same, flipX, flipY, (p) => flipX(flipY(p))]
	if (sym === 'r6') return Array.from({ length: 6 }, (_, i) => turn((i * TAU) / 6))
	if (sym === 'r12') {
		const maps: ((p: Point) => Point)[] = []
		for (let i = 0; i < 6; i++) {
			const spin = turn((i * TAU) / 6)
			maps.push(spin, (p) => spin(flipX(p)))
		}
		return maps
	}
	return [same]
}

/** play, pause, skip, shuffle and repeat signs, in a box one unit across */
export function iconPolygons(shape: CanvasLayer['shape'], playing: boolean): Polygon[] {
	const triangle = (x0: number, x1: number, s = 0.42): Polygon => [
		[x0, -s],
		[x1, 0],
		[x0, s],
	]
	const bar = (x: number, w: number): Polygon => [
		[x, -0.42],
		[x + w, -0.42],
		[x + w, 0.42],
		[x, 0.42],
	]
	const line = (pts: Polygon) => ribbon(pts, 0.13, 'round')
	if (shape === 'ic_pp')
		return playing ? [bar(-0.34, 0.24), bar(0.1, 0.24)] : [triangle(-0.3, 0.44, 0.46)]
	if (shape === 'ic_play') return [triangle(-0.3, 0.44, 0.46)]
	if (shape === 'ic_next') return [triangle(-0.5, 0), triangle(0, 0.44), bar(0.42, 0.09)]
	if (shape === 'ic_prev') return [triangle(0.5, 0), triangle(0, -0.44), bar(-0.51, 0.09)]
	if (shape === 'ic_shuffle')
		return [
			...line([
				[-0.45, 0.28],
				[-0.2, 0.28],
				[0.2, -0.28],
				[0.42, -0.28],
			]),
			...line([
				[-0.45, -0.28],
				[-0.2, -0.28],
				[0.2, 0.28],
				[0.42, 0.28],
			]),
			[
				[0.34, -0.46],
				[0.54, -0.28],
				[0.34, -0.1],
			],
			[
				[0.34, 0.1],
				[0.54, 0.28],
				[0.34, 0.46],
			],
		]
	return [
		...line([
			[-0.4, 0.04],
			[-0.4, -0.24],
			[0.28, -0.24],
		]),
		...line([
			[0.4, -0.04],
			[0.4, 0.24],
			[-0.28, 0.24],
		]),
		[
			[0.22, -0.42],
			[0.46, -0.24],
			[0.22, -0.06],
		],
		[
			[-0.22, 0.06],
			[-0.46, 0.24],
			[-0.22, 0.42],
		],
	]
}

function shapePolygons(l: CanvasLayer, playing: boolean): Polygon[] {
	const { w, h } = l
	const x = w / 2
	const y = h / 2
	const small = Math.min(w, h)
	const sides = Math.max(3, Math.round(l.sides))
	switch (l.shape) {
		case 'rect':
			return [roundRect(w, h, 0)]
		case 'ellipse':
			return [arc(0, 0, x, y, -Math.PI / 2, TAU - Math.PI / 2, 120)]
		case 'ring': {
			const k = clamp(l.inner, 0.05, 0.97)
			return [
				arc(0, 0, x, y, -Math.PI / 2, TAU - Math.PI / 2, 120),
				arc(0, 0, x * k, y * k, -Math.PI / 2, TAU - Math.PI / 2, 100),
			]
		}
		case 'frame': {
			const t = (clamp(1 - l.inner, 0.03, 0.9) * small) / 2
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
		case 'blob': {
			const random = seeded(l.seed)
			const phase = [random() * TAU, random() * TAU, random() * TAU]
			const amp = clamp(l.inner, 0, 1) * 0.28
			return [
				Array.from({ length: 140 }, (_, i) => {
					const a = (i / 140) * TAU
					const k =
						1 -
						amp +
						amp *
							(0.55 * Math.sin(2 * a + phase[0]) +
								0.3 * Math.sin(3 * a + phase[1]) +
								0.2 * Math.sin(5 * a + phase[2]))
					return [Math.cos(a) * x * k, Math.sin(a) * y * k] as Point
				}),
			]
		}
		case 'gear': {
			const depth = 0.08 + clamp(l.inner, 0, 1) * 0.16
			const teeth: Polygon = []
			const tooth = [
				[0, 1 - depth],
				[0.16, 1 - depth],
				[0.28, 1],
				[0.62, 1],
				[0.74, 1 - depth],
				[0.99, 1 - depth],
			]
			for (let i = 0; i < sides; i++) {
				const a = (i * TAU) / sides
				const step = TAU / sides
				for (const [f, k] of tooth)
					teeth.push([Math.cos(a + f * step) * x * k, Math.sin(a + f * step) * y * k])
			}
			return [teeth, arc(0, 0, x * 0.22, y * 0.22, 0, TAU, 40)]
		}
		case 'cross': {
			const t = (clamp(l.inner, 0.06, 0.7) * small) / 2
			const c = -y + h * 0.34
			return [
				[
					[-t, -y],
					[t, -y],
					[t, c - t],
					[x, c - t],
					[x, c + t],
					[t, c + t],
					[t, y],
					[-t, y],
					[-t, c + t],
					[-x, c + t],
					[-x, c - t],
					[-t, c - t],
				],
			]
		}
		case 'arch':
			return [
				[
					[-x, y],
					[-x, -y + h * 0.38],
					...bezier([-x, -y + h * 0.38], [-x, -y + h * 0.16], [-x * 0.5, -y + h * 0.03], [0, -y]),
					...bezier([0, -y], [x * 0.5, -y + h * 0.03], [x, -y + h * 0.16], [x, -y + h * 0.38]),
					[x, y],
				],
			]
		case 'shield':
			return [
				[
					...bezier([-x, -y], [-x * 0.3, -y * 0.82], [x * 0.3, -y * 0.82], [x, -y]),
					...bezier([x, -y], [x, y * 0.2], [x * 0.6, y * 0.7], [0, y]),
					...bezier([0, y], [-x * 0.6, y * 0.7], [-x, y * 0.2], [-x, -y]),
				],
			]
		case 'heart':
			return [
				Array.from({ length: 120 }, (_, i) => {
					const t = (i / 120) * TAU
					const hump =
						13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
					return [Math.pow(Math.sin(t), 3) * x, (-(hump + 2.5) / 14.8) * y] as Point
				}),
			]
		case 'drop':
			return [
				[
					...bezier([0, -y], [x * 0.35, -y * 0.35], [x, y * 0.05], [x, y * 0.4]),
					...arc(0, y * 0.4, x, y * 0.6, 0, Math.PI, 50),
					...bezier([-x, y * 0.4], [-x, y * 0.05], [-x * 0.35, -y * 0.35], [0, -y]),
				],
			]
		case 'crescent': {
			const k = clamp(l.inner, 0.1, 0.95)
			return [
				[
					...arc(0, 0, x, y, Math.PI / 2, Math.PI * 1.5, 60),
					...bezier(
						[0, -y],
						[-x * 2 * (1 - k), -y * 0.55],
						[-x * 2 * (1 - k), y * 0.55],
						[0, y],
						50,
					),
				],
			]
		}
		case 'bolt': {
			const corners: Polygon = [
				[0.14, -0.5],
				[-0.38, 0.08],
				[-0.06, 0.08],
				[-0.2, 0.5],
				[0.4, -0.12],
				[0.06, -0.12],
				[0.34, -0.5],
			]
			return [corners.map(([a, b]) => [a * w, b * h] as Point)]
		}
		case 'triangle':
			return [
				[
					[0, -y],
					[x, y],
					[-x, y],
				],
			]
		case 'ic_pp':
		case 'ic_play':
		case 'ic_prev':
		case 'ic_next':
		case 'ic_shuffle':
		case 'ic_repeat':
			// turned the same way so the round line ends do not punch holes in each other
			return iconPolygons(l.shape, playing).map((p) =>
				clockwise(p).map(([a, b]) => [a * w, b * h] as Point),
			)
		default:
			return [roundRect(w, h, l.corner)]
	}
}

/** pushes an outline around: thorns, hooks, waves, torn edges, drips */
function warpPolygon(pts: Polygon, l: CanvasLayer, w: number, h: number): Polygon {
	const length = (i: number) => {
		const p = pts[i]
		const q = pts[(i + 1) % pts.length]
		return Math.hypot(q[0] - p[0], q[1] - p[1])
	}
	let perimeter = 0
	for (let i = 0; i < pts.length; i++) perimeter += length(i)
	if (!perimeter) return pts
	// even points along the outline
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
	const depth = Math.min(w, h) * 0.34 * l.warpAmt
	const random = seeded(l.seed + 11)
	const noise = Array.from({ length: teeth * 3 }, () => random() - 0.5)
	return even.map((p, n) => {
		const a = even[(n - 3 + count) % count]
		const b = even[(n + 3) % count]
		const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
		const tx = (b[0] - a[0]) / m
		const ty = (b[1] - a[1]) / m
		// pointing out of the shape
		const nx = ty * direction
		const ny = -tx * direction
		const u = n / count
		const f = (u * teeth) % 1
		let d = 0
		let side = 0
		if (l.warp === 'spikes')
			d = Math.pow(Math.max(0, 1 - Math.abs(f - 0.5) / 0.32), 2.4) * depth * 1.5
		else if (l.warp === 'hooks') {
			const k = Math.pow(Math.max(0, 1 - Math.abs(f - 0.42) / 0.4), 2.6)
			d = k * depth * 1.5
			side = k * k * depth * 1.5 * (Math.floor(u * teeth) % 2 ? -1 : 1)
		} else if (l.warp === 'wave') d = Math.sin(u * teeth * TAU) * depth * 0.45
		else if (l.warp === 'scallop') d = Math.abs(Math.sin(u * teeth * Math.PI)) * depth * 0.55
		else if (l.warp === 'jagged') {
			const q = u * teeth * 3
			const j = Math.floor(q)
			const g = q - j
			d = (noise[j % noise.length] * (1 - g) + noise[(j + 1) % noise.length] * g) * depth * 0.9
		} else if (l.warp === 'notch') d = f < 0.34 ? -depth * 0.4 : 0
		const px = p[0] + nx * d + tx * side
		let py = p[1] + ny * d + ty * side
		if (l.warp === 'melt' && ny > 0.4)
			py += Math.pow(Math.max(0, Math.sin(p[0] * teeth * 0.045 + l.seed)), 7) * depth * 1.8 * ny
		return [px, py]
	})
}

/** a layer's filled outline; `playing` picks the face of the play / pause sign */
export function outlineOf(l: CanvasLayer, playing = true): Outline {
	let polys: Polygon[] = []
	let evenOdd = true
	if (l.type === 'draw') {
		const sx = l.w / CANVAS.width
		const sy = l.h / CANVAS.height
		evenOdd = false
		const maps = symmetries(l.sym)
		for (const stroke of l.strokes)
			for (const map of maps)
				for (let poly of ribbon(stroke.map(map), l.brush, l.tip)) {
					if (l.warp) poly = warpPolygon(poly, l, 60, 60)
					polys.push(clockwise(poly).map(([x, y]) => [x * sx, y * sy]))
				}
	} else {
		polys = shapePolygons(l, playing)
		const icon = l.shape.startsWith('ic_')
		if (icon) evenOdd = false
		// holes keep their plain edge
		if (l.warp) polys = polys.map((p, i) => (i === 0 || icon ? warpPolygon(p, l, l.w, l.h) : p))
	}
	let minX = 0
	let minY = 0
	let maxX = 0
	let maxY = 0
	let first = true
	for (const poly of polys)
		for (const [x, y] of poly) {
			if (first) {
				minX = maxX = x
				minY = maxY = y
				first = false
				continue
			}
			if (x < minX) minX = x
			if (x > maxX) maxX = x
			if (y < minY) minY = y
			if (y > maxY) maxY = y
		}
	const hx = Math.max(1, -minX, maxX)
	const hy = Math.max(1, -minY, maxY)
	return { polys, evenOdd, hx, hy, minX, minY, maxX, maxY }
}

/** where each copy of a repeated layer sits; also used on the UI thread while dragging */
export function copiesOf(l: Placement): Copy[] {
	'worklet'
	const one: Copy = { x: l.x, y: l.y, r: l.r, fx: l.flip ? -1 : 1, fy: 1 }
	const n = Math.max(1, Math.round(l.copies))
	const turn = Math.PI * 2
	if (l.repeat === 'mirror' || l.repeat === 'quad') {
		const across: Copy = { x: CANVAS.width - l.x, y: l.y, r: -l.r, fx: -one.fx, fy: 1 }
		if (l.repeat === 'mirror') return [one, across]
		return [
			one,
			across,
			{ x: l.x, y: CANVAS.height - l.y, r: -l.r, fx: one.fx, fy: -1 },
			{ x: CANVAS.width - l.x, y: CANVAS.height - l.y, r: l.r, fx: -one.fx, fy: -1 },
		]
	}
	const list: Copy[] = []
	if (l.repeat === 'radial' || l.repeat === 'circle') {
		for (let i = 0; i < n; i++) {
			const r = l.r + (l.turnCopies ? (i * 360) / n : 0)
			if (l.repeat === 'radial') {
				// around the middle of the screen
				const a = (i * turn) / n
				const dx = l.x - CANVAS.width / 2
				const dy = l.y - CANVAS.height / 2
				list.push({
					x: CANVAS.width / 2 + dx * Math.cos(a) - dy * Math.sin(a),
					y: CANVAS.height / 2 + dx * Math.sin(a) + dy * Math.cos(a),
					r,
					fx: one.fx,
					fy: 1,
				})
			} else {
				// around the layer's own centre
				const a = -Math.PI / 2 + (i * turn) / n
				list.push({
					x: l.x + Math.cos(a) * l.spread,
					y: l.y + Math.sin(a) * l.spread,
					r,
					fx: one.fx,
					fy: 1,
				})
			}
		}
		return list
	}
	if (l.repeat === 'line') {
		for (let i = 0; i < n; i++)
			list.push({
				x: l.x + (i - (n - 1) / 2) * l.stepX,
				y: l.y + (i - (n - 1) / 2) * l.stepY,
				r: l.r,
				fx: one.fx,
				fy: 1,
			})
		return list
	}
	return [one]
}

export const placementOf = (l: CanvasLayer): Placement => ({
	x: l.x,
	y: l.y,
	r: l.r,
	flip: l.flip,
	repeat: l.repeat,
	copies: l.copies,
	spread: l.spread,
	stepX: l.stepX,
	stepY: l.stepY,
	turnCopies: l.turnCopies,
})

/* ---------- how big words are ---------- */

export interface Extent {
	/** half size of the box around the letters */
	hx: number
	hy: number
}

/** sizes the renderer has measured, by everything that decides them */
const measured = new Map<string, Extent>()
const MAX_MEASURED = 600

const extentKey = (l: CanvasLayer) =>
	[
		l.bind || l.text,
		l.font,
		l.size,
		l.weight,
		l.spacing,
		l.upper,
		l.lower,
		l.wrap,
		l.vertical,
		l.arc,
		l.w,
	].join('\u0001')

export function rememberExtent(l: CanvasLayer, extent: Extent) {
	if (measured.size >= MAX_MEASURED) measured.clear()
	measured.set(extentKey(l), extent)
}

/** rough width of a letter, as a share of the font size */
const LETTER: Partial<Record<string, number>> = {
	VT323: 0.45,
	Orbitron: 0.78,
	Audiowide: 0.72,
	Rajdhani: 0.46,
	'Cormorant Garamond': 0.45,
	Cinzel: 0.68,
	UnifrakturCook: 0.44,
	'Pirata One': 0.4,
	DotGothic16: 0.62,
	'Reggae One': 0.68,
	'Noto Sans Runic': 0.55,
}

/** the box around a text layer's letters: as last painted, otherwise estimated */
export function textExtent(l: CanvasLayer): Extent {
	const known = measured.get(extentKey(l))
	if (known) return known
	if (l.arc) return { hx: l.w / 2 + l.size, hy: l.w / 2 + l.size }
	const content = l.bind
		? l.bind === 'time' || l.bind === 'left'
			? '-0:00'
			: 'Song title here'
		: l.text
	const letters = Array.from(content)
	if (l.vertical)
		return { hx: l.size, hy: (letters.length * (l.size * 1.06 + l.spacing)) / 2 + l.size * 0.3 }
	const width = letters.length * (l.size * (LETTER[l.font] ?? 0.56) + l.spacing)
	const lines = l.wrap
		? Math.max(1, Math.ceil(width / Math.max(1, l.w)))
		: content.split('\n').length
	return {
		hx: Math.min(l.w, Math.max(1, width)) / 2 + l.size * 0.35,
		hy: (lines * l.size * 1.12) / 2 + l.size * 0.3,
	}
}
