/**
 * Which part of a skin is under a point, in design units. Pure, JS thread.
 */
import { copiesOf, outlineOf, textExtent, type Copy, type Outline, type Point } from './geometry'
import { resolveLayer, type CanvasLayer, type CanvasSkin } from './types'

export interface Hit {
	/** position in skin.layers */
	index: number
	layer: CanvasLayer
	copy: Copy
	/** the point seen from the copy's centre, with its turn and flip undone */
	localX: number
	localY: number
	/** half size of the outline */
	hx: number
	hy: number
}

export interface Box {
	/** centre */
	x: number
	y: number
	/** full size */
	w: number
	h: number
	/** degrees */
	r: number
}

/** extra room around signs and small buttons */
const SLACK = 6
/** anything thinner than twice this counts as small */
const SMALL = 18
/** how close to a drawn line or a bare outline a finger must come while editing */
const DRAWING_REACH = 7
const SHAPE_REACH = 2

interface Shape {
	layer: CanvasLayer
	outline: Outline
}

const NO_OUTLINE: Outline = {
	polys: [],
	evenOdd: false,
	hx: 1,
	hy: 1,
	minX: 0,
	minY: 0,
	maxX: 0,
	maxY: 0,
}

// layers are never changed in place, so what is worked out for one stays true
const shapes = new WeakMap<Partial<CanvasLayer>, [Shape?, Shape?]>()

function shapeOf(partial: Partial<CanvasLayer>, playing: boolean): Shape {
	let known = shapes.get(partial)
	if (!known) shapes.set(partial, (known = []))
	const side = playing ? 1 : 0
	let shape = known[side]
	if (!shape) {
		const layer = resolveLayer(partial)
		known[side] = shape = {
			layer,
			// words are measured separately, as their box depends on the font
			outline: layer.type === 'text' ? NO_OUTLINE : outlineOf(layer, playing),
		}
	}
	return shape
}

/** the outline's box; for words, the box around the letters */
function extentOf({ layer, outline }: Shape) {
	if (layer.type !== 'text') return outline
	const { hx, hy } = textExtent(layer)
	return { hx, hy, minX: -hx, minY: -hy, maxX: hx, maxY: hy }
}

/** one box per copy of a layer */
export function layerBoxes(partial: Partial<CanvasLayer>): Box[] {
	const shape = shapeOf(partial, true)
	const { minX, minY, maxX, maxY } = extentOf(shape)
	// a drawing or a moon need not sit evenly around its own centre
	const midX = (minX + maxX) / 2
	const midY = (minY + maxY) / 2
	return copiesOf(shape.layer).map((c) => {
		const a = (c.r * Math.PI) / 180
		const x = midX * c.fx
		const y = midY * c.fy
		return {
			x: c.x + x * Math.cos(a) - y * Math.sin(a),
			y: c.y + x * Math.sin(a) + y * Math.cos(a),
			w: Math.max(1, maxX - minX),
			h: Math.max(1, maxY - minY),
			r: c.r,
		}
	})
}

/** true when the point is inside the filled outline */
function inside(outline: Outline, x: number, y: number): boolean {
	if (x < outline.minX || x > outline.maxX || y < outline.minY || y > outline.maxY) return false
	let winding = 0
	let crossings = 0
	for (const poly of outline.polys)
		for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
			const [ax, ay]: Point = poly[j]
			const [bx, by]: Point = poly[i]
			if (ay > y === by > y) continue
			if (x < ax + ((y - ay) / (by - ay)) * (bx - ax)) {
				crossings++
				winding += by > ay ? 1 : -1
			}
		}
	return outline.evenOdd ? crossings % 2 === 1 : winding !== 0
}

/** true when the point is within `reach` of the outline's edge */
function nearEdge(outline: Outline, x: number, y: number, reach: number): boolean {
	for (const poly of outline.polys)
		for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
			const [ax, ay] = poly[j]
			const [bx, by] = poly[i]
			const dx = bx - ax
			const dy = by - ay
			const length = dx * dx + dy * dy
			const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0
			if (Math.hypot(x - ax - dx * t, y - ay - dy * t) <= reach) return true
		}
	return false
}

function touches(shape: Shape, x: number, y: number, forAction: boolean): boolean {
	const { layer } = shape
	const { hx, hy, minX, minY, maxX, maxY } = extentOf(shape)
	const within = (slack: number) =>
		x >= minX - slack && x <= maxX + slack && y >= minY - slack && y <= maxY + slack
	const small =
		forAction &&
		((layer.type === 'shape' && layer.shape.startsWith('ic_')) || Math.min(hx, hy) < SMALL)
	if (small && within(SLACK)) return true
	if (layer.type === 'text') return within(0)
	// a progress ring is taken as the whole dial, not the square around it
	if (layer.type === 'meter' && layer.meter === 'ring')
		return Math.hypot(x, y) <= Math.min(layer.w, layer.h) / 2 + 4
	const { outline } = shape
	if (layer.type === 'meter') return inside(outline, x, y)
	// half of an outline's line lies outside the shape
	const line = layer.type === 'shape' ? layer.strokeW / 2 : 0
	const reach =
		layer.type === 'draw'
			? forAction
				? SLACK
				: DRAWING_REACH
			: line + (forAction ? 0 : SHAPE_REACH)
	if (!within(reach)) return false
	// an empty shape can only be picked by its line
	if (!forAction && layer.mat === 'none' && layer.type === 'shape')
		return nearEdge(outline, x, y, layer.strokeW / 2 + SLACK)
	if (inside(outline, x, y)) return true
	return reach > 0 && nearEdge(outline, x, y, reach)
}

/** the point seen from a copy's centre, with its turn and flip undone */
function localPoint(copy: Copy, x: number, y: number) {
	const a = (-copy.r * Math.PI) / 180
	const dx = x - copy.x
	const dy = y - copy.y
	return {
		x: (dx * Math.cos(a) - dy * Math.sin(a)) / copy.fx,
		y: (dx * Math.sin(a) + dy * Math.cos(a)) / copy.fy,
	}
}

/**
 * The topmost layer under (x, y). With actionsOnly, only buttons and sliders
 * count and small ones get some slack; otherwise locked layers are skipped.
 * `playing` picks which face of the play / pause sign is showing.
 */
export function hitTest(
	skin: CanvasSkin,
	x: number,
	y: number,
	options: { actionsOnly?: boolean; playing?: boolean } = {},
): Hit | null {
	const { actionsOnly = false, playing = true } = options
	for (let index = skin.layers.length - 1; index >= 0; index--) {
		const partial = skin.layers[index]
		if (partial.hide || (actionsOnly ? !partial.action : partial.lock)) continue
		const shape = shapeOf(partial, playing)
		const copies = copiesOf(shape.layer)
		// later copies are drawn over earlier ones
		for (let i = copies.length - 1; i >= 0; i--) {
			const copy = copies[i]
			const local = localPoint(copy, x, y)
			if (!touches(shape, local.x, local.y, actionsOnly)) continue
			const { hx, hy } = extentOf(shape)
			return { index, layer: shape.layer, copy, localX: local.x, localY: local.y, hx, hy }
		}
	}
	return null
}

/**
 * How far along a seek or volume part a hit is, 0 to 1: round the dial for
 * rings, left to right for everything else. Pass the finger's new place while it
 * slides, to measure against the part it first touched.
 */
export function controlValue(hit: Hit, x?: number, y?: number): number {
	const { layer } = hit
	const at =
		x === undefined || y === undefined
			? { x: hit.localX, y: hit.localY }
			: localPoint(hit.copy, x, y)
	const round =
		(layer.type === 'meter' && layer.meter === 'ring') ||
		(layer.type === 'shape' && layer.shape === 'ring')
	if (round) {
		// from twelve o'clock, the way the ring fills; a flipped copy fills the other way
		const turn = Math.atan2(at.y, at.x) + Math.PI / 2
		return (turn / (Math.PI * 2) + 1) % 1
	}
	const width = layer.type === 'shape' || layer.type === 'meter' ? layer.w : hit.hx * 2
	return Math.max(0, Math.min(1, at.x / Math.max(1, width) + 0.5))
}
